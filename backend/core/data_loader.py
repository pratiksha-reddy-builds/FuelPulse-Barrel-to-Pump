"""DuckDB query layer over fuel_pulse.parquet. Reused as agent tools in Week 3."""

from datetime import date
from pathlib import Path

import duckdb

from core.metrics import FEDERAL_EXCISE

PARQUET = Path(__file__).resolve().parents[1] / "data" / "processed" / "fuel_pulse.parquet"
PADD_PARQUET = PARQUET.with_name("padd_prices.parquet")

GRADES = {"regular": "regular_gas", "premium": "premium_gas", "diesel": "diesel_ulsd"}
REGION_CODES = ("NUS", "R1X", "R30", "R50")


def _query(sql: str, params: list | None = None) -> list[dict]:
    with duckdb.connect() as con:
        sql = sql.replace("{src}", f"read_parquet('{PARQUET}')").replace("{padds}", f"read_parquet('{PADD_PARQUET}')")
        cur = con.execute(sql, params or [])
        cols = [d[0] for d in cur.description]
        return [dict(zip(cols, row)) for row in cur.fetchall()]


def get_coverage() -> dict:
    return _query("SELECT MIN(week_date) AS start_date, MAX(week_date) AS end_date, COUNT(*) AS rows FROM {src}")[0]


def get_kpis(region: str) -> dict:
    """Latest week for `region` with week-over-week deltas, its last 26 weeks, and U.S. comparison."""
    rows = _query(
        """
        SELECT week_date, regular_gas, premium_gas, diesel_ulsd, wti_crude_bbl, wti_crude_gal, retail_crude_spread
        FROM {src} WHERE region_code = ? ORDER BY week_date DESC LIMIT 26
        """,
        [region],
    )
    us = _query(
        "SELECT regular_gas, diesel_ulsd FROM {src} WHERE region_code = 'NUS' ORDER BY week_date DESC LIMIT 1"
    )[0]
    latest, prev = rows[0], rows[1]
    return {
        "region_code": region,
        "week_date": latest["week_date"],
        "latest": latest,
        "previous": prev,
        "vs_us": {
            "regular_gas": latest["regular_gas"] - us["regular_gas"],
            "diesel_ulsd": latest["diesel_ulsd"] - us["diesel_ulsd"],
        },
        "history": list(reversed(rows)),
    }


def get_region_snapshot(grade: str) -> list[dict]:
    """Latest price per region for `grade`, with week-over-week and year-over-year change."""
    col = GRADES[grade]
    return _query(
        f"""
        WITH ranked AS (
            SELECT region_code, region_name, week_date, {col} AS price,
                   LAG({col}, 1) OVER w AS prev_week,
                   LAG({col}, 52) OVER w AS prev_year,
                   ROW_NUMBER() OVER (PARTITION BY region_code ORDER BY week_date DESC) AS rn
            FROM {{src}}
            WINDOW w AS (PARTITION BY region_code ORDER BY week_date)
        )
        SELECT region_code, region_name, week_date, price,
               price - prev_week AS wow, price - prev_year AS yoy
        FROM ranked WHERE rn = 1 ORDER BY price
        """
    )


def get_timeseries(regions: list[str], grade: str, start: date | None, end: date | None) -> list[dict]:
    """Wide weekly series: one row per week, one price column per region, plus WTI."""
    col = GRADES[grade]
    regions = [r for r in regions if r in REGION_CODES]
    pivots = ", ".join(f"MAX(CASE WHEN region_code = '{r}' THEN {col} END) AS \"{r}\"" for r in regions)
    return _query(
        f"""
        SELECT week_date, {pivots}, MAX(wti_crude_gal) AS wti_gal, MAX(wti_crude_bbl) AS wti_bbl
        FROM {{src}}
        WHERE week_date BETWEEN COALESCE(?, DATE '1900-01-01') AND COALESCE(?, DATE '2999-12-31')
        GROUP BY week_date ORDER BY week_date
        """,
        [start, end],
    )


FUEL_COLUMNS = {
    "gas": {"retail": "regular_gas", "spot": "spot_gas_gal", "state_tax": "state_tax_gas", "federal": FEDERAL_EXCISE["gas"]},
    "diesel": {"retail": "diesel_ulsd", "spot": "spot_diesel_gal", "state_tax": "state_tax_diesel", "federal": FEDERAL_EXCISE["diesel"]},
}
CRUDE_COLUMNS = {"wti": "wti_crude_gal", "brent": "brent_crude_gal"}


def get_anatomy(fuel_type: str, crude: str, year: int | None = None) -> list[dict]:
    """Monthly 4-bucket split of the retail price per region.

    crude = benchmark $/gal; refining = wholesale spot - crude;
    distribution = retail - taxes - spot (freight, terminal, retail margin); taxes = federal + state.
    """
    f, c = FUEL_COLUMNS[fuel_type], CRUDE_COLUMNS[crude]
    return _query(
        f"""
        WITH monthly AS (
            SELECT DATE_TRUNC('month', week_date)::DATE AS month, region_code, ANY_VALUE(spot_hub) AS spot_hub,
                   AVG({f['retail']}) AS retail, AVG({f['spot']}) AS spot, AVG({c}) AS crude,
                   ANY_VALUE({f['state_tax']}) AS state_tax, COUNT(*) AS weeks
            FROM {{src}}
            WHERE ? IS NULL OR YEAR(week_date) = ?
            GROUP BY ALL
        )
        SELECT month, region_code, spot_hub, weeks, retail, spot,
               crude,
               spot - crude AS refining,
               retail - spot - ({f['federal']} + state_tax) AS distribution,
               {f['federal']} AS federal_tax, state_tax,
               {f['federal']} + state_tax AS taxes
        FROM monthly ORDER BY month, region_code
        """,
        [year, year],
    )


def get_week_prices(grade: str, on_or_before: date | None = None) -> dict | None:
    """Prices and state taxes per region for the latest week on or before `on_or_before`."""
    col = GRADES[grade]
    tax = "state_tax_diesel" if grade == "diesel" else "state_tax_gas"
    rows = _query(
        f"""
        SELECT week_date, region_code, {col} AS price, {tax} AS state_tax FROM {{src}}
        WHERE week_date = (SELECT MAX(week_date) FROM {{src}} WHERE week_date <= COALESCE(?, DATE '2999-12-31'))
        """,
        [on_or_before],
    )
    if not rows:
        return None
    return {
        "week_date": rows[0]["week_date"],
        "prices": {r["region_code"]: r["price"] for r in rows},
        "state_taxes": {r["region_code"]: r["state_tax"] for r in rows},
    }


def get_price_history(grade: str) -> list[dict]:
    """Every week's price per region for `grade`, wide."""
    col = GRADES[grade]
    pivots = ", ".join(f"MAX(CASE WHEN region_code = '{r}' THEN {col} END) AS \"{r}\"" for r in REGION_CODES)
    return _query(f"SELECT week_date, {pivots} FROM {{src}} GROUP BY week_date ORDER BY week_date")


def get_padd_snapshot() -> list[dict]:
    """Latest regular and diesel price for every PADD sub-district, with week-over-week and year-over-year change."""
    return _query(
        """
        WITH ranked AS (
            SELECT region_code, region_name, week_date, regular_gas, diesel_ulsd,
                   regular_gas - LAG(regular_gas, 1) OVER w AS regular_wow,
                   regular_gas - LAG(regular_gas, 52) OVER w AS regular_yoy,
                   diesel_ulsd - LAG(diesel_ulsd, 1) OVER w AS diesel_wow,
                   ROW_NUMBER() OVER (PARTITION BY region_code ORDER BY week_date DESC) AS rn
            FROM {padds}
            WINDOW w AS (PARTITION BY region_code ORDER BY week_date)
        )
        SELECT * EXCLUDE (rn) FROM ranked WHERE rn = 1 ORDER BY region_code
        """
    )


def get_padd_timeseries(regions: list[str], grade: str, start: date | None, end: date | None) -> list[dict]:
    """Weekly regular or diesel price for any PADD regions (incl. NUS) in a date range, long format."""
    col = {"regular": "regular_gas", "diesel": "diesel_ulsd"}[grade]
    return _query(
        f"""
        SELECT week_date, region_code, region_name, {col} AS price FROM {{padds}}
        WHERE region_code IN (SELECT UNNEST(?::VARCHAR[]))
          AND week_date BETWEEN COALESCE(?, DATE '1900-01-01') AND COALESCE(?, DATE '2999-12-31')
          AND {col} IS NOT NULL
        ORDER BY region_code, week_date
        """,
        [list(regions), start, end],
    )
