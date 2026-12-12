"""ETL: raw EIA files + state tax reference -> data/processed/fuel_pulse.parquet.

Grain: one row per (week_date, region_code). week_date is the Monday EIA retail survey date.
- Crude (WTI, Brent): EIA daily spot prices (RWTC, RBRTE), averaged over the 7 days before each survey Monday.
- Spot (wholesale) gasoline/diesel: EIA weekly averages for the week ending the Friday
  before each survey Monday, at the hub that supplies each region.
- Taxes: federal excise + population-weighted state per-gallon taxes (data/reference/).
"""

from pathlib import Path

import pandas as pd

BACKEND = Path(__file__).resolve().parents[1]
RAW = BACKEND / "data" / "raw"
REFERENCE = BACKEND / "data" / "reference"
OUT = BACKEND / "data" / "processed" / "fuel_pulse.parquet"
PADD_OUT = BACKEND / "data" / "processed" / "padd_prices.parquet"

START_DATE = "2021-01-01"
GALLONS_PER_BARREL = 42.0
FEDERAL_TAX = {"gas": 0.184, "diesel": 0.244}
# Approximate national average state taxes (API State Motor Fuel Taxes); see data/reference/README.md.
NATIONAL_STATE_TAX = {"gas": 0.33, "diesel": 0.36}

REGIONS = {
    "NUS": "U.S. Average",
    "R1X": "New England (PADD 1A)",
    "R30": "Gulf Coast (PADD 3)",
    "R50": "West Coast (PADD 5)",
}

# EIA retail series prefix -> output column
RETAIL_SERIES = {
    "EMM_EPMR_PTE": "regular_gas",
    "EMM_EPMP_PTE": "premium_gas",
    "EMD_EPD2D_PTE": "diesel_ulsd",
}

# Wholesale hub supplying each region: (gasoline spot series, diesel spot series).
# NUS uses the mean of the three hubs.
SPOT_HUBS = {
    "R1X": ("EER_EPMRU_PF4_Y35NY_DPG", "EER_EPD2DXL0_PF4_Y35NY_DPG"),  # New York Harbor conventional / ULSD
    "R30": ("EER_EPMRU_PF4_RGC_DPG", "EER_EPD2DXL0_PF4_RGC_DPG"),  # U.S. Gulf Coast conventional / ULSD
    "R50": ("EER_EPMRR_PF4_Y05LA_DPG", "EER_EPD2DC_PF4_Y05LA_DPG"),  # Los Angeles RBOB / CARB ULSD
}
SPOT_HUB_NAMES = {
    "R1X": "New York Harbor",
    "R30": "U.S. Gulf Coast",
    "R50": "Los Angeles",
    "NUS": "3-hub average",
}


# Every PADD sub-district, for the national overview map (retail only; no spot/tax build-out).
ALL_PADDS = {
    "R1X": "New England (PADD 1A)",
    "R1Y": "Central Atlantic (PADD 1B)",
    "R1Z": "Lower Atlantic (PADD 1C)",
    "R20": "Midwest (PADD 2)",
    "R30": "Gulf Coast (PADD 3)",
    "R40": "Rocky Mountain (PADD 4)",
    "R50": "West Coast (PADD 5)",
    "NUS": "U.S. Average",
}


def read_eia_weekly(filename: str) -> pd.Series:
    df = pd.read_excel(RAW / filename, sheet_name="Data 1", header=2)
    df.columns = ["date", "value"]
    df["date"] = pd.to_datetime(df["date"]).dt.normalize()
    return df.dropna().set_index("date")["value"].sort_index()


def read_eia_daily_prior_week(filename: str, week_dates: pd.DatetimeIndex) -> pd.Series:
    daily = read_eia_weekly(filename).asfreq("D")  # same sheet layout as the weekly files; non-trading days -> NaN
    # Mean of the 7 calendar days before each date (trading days only; NaNs skipped).
    prior_week = daily.rolling(7, min_periods=1).mean().shift(1)
    return prior_week.reindex(week_dates)


def align_spot(spot: pd.Series, week_dates: pd.DatetimeIndex) -> pd.Series:
    """Latest spot week ending strictly before each survey Monday."""
    left = pd.DataFrame({"week_date": week_dates})
    right = spot.rename("value").rename_axis("spot_date").reset_index()
    merged = pd.merge_asof(left, right, left_on="week_date", right_on="spot_date", allow_exact_matches=False)
    return merged.set_index("week_date")["value"]


def regional_state_taxes() -> pd.DataFrame:
    taxes = pd.read_csv(REFERENCE / "state_fuel_taxes.csv")
    weighted = taxes.groupby("region_code").apply(
        lambda g: pd.Series(
            {
                "state_tax_gas": (g["gas_tax_gal"] * g["population_2020"]).sum() / g["population_2020"].sum(),
                "state_tax_diesel": (g["diesel_tax_gal"] * g["population_2020"]).sum() / g["population_2020"].sum(),
            }
        ),
        include_groups=False,
    )
    weighted.loc["NUS"] = [NATIONAL_STATE_TAX["gas"], NATIONAL_STATE_TAX["diesel"]]
    return weighted


def build_padd_table() -> None:
    frames = []
    for code, name in ALL_PADDS.items():
        padd = pd.DataFrame(
            {
                "regular_gas": read_eia_weekly(f"EMM_EPMR_PTE_{code}_DPGw.xls"),
                "diesel_ulsd": read_eia_weekly(f"EMD_EPD2D_PTE_{code}_DPGw.xls"),
            }
        ).rename_axis("week_date")
        padd["region_code"] = code
        padd["region_name"] = name
        frames.append(padd)
    df = pd.concat(frames).reset_index()
    df = df[df["week_date"] >= START_DATE].dropna()
    df["week_date"] = df["week_date"].dt.date
    df.sort_values(["region_code", "week_date"]).to_parquet(PADD_OUT, index=False)
    print(f"Wrote {len(df):,} rows to {PADD_OUT}")


def main() -> None:
    frames = []
    for code, name in REGIONS.items():
        region = pd.DataFrame({col: read_eia_weekly(f"{s}_{code}_DPGw.xls") for s, col in RETAIL_SERIES.items()})
        region = region.rename_axis("week_date")
        region["region_code"] = code
        region["region_name"] = name
        frames.append(region)
    df = pd.concat(frames).reset_index()
    df = df[df["week_date"] >= START_DATE]
    weeks = pd.DatetimeIndex(sorted(df["week_date"].unique()))

    # Crude benchmarks
    crude = pd.DataFrame(
        {
            "wti_crude_bbl": read_eia_daily_prior_week("RWTCd.xls", weeks),
            "brent_crude_bbl": read_eia_daily_prior_week("RBRTEd.xls", weeks),
        }
    )
    df = df.merge(crude, left_on="week_date", right_index=True, how="left")

    # Wholesale spot per region
    spot_rows = []
    for code, (gas_series, diesel_series) in SPOT_HUBS.items():
        spot_rows.append(
            pd.DataFrame(
                {
                    "region_code": code,
                    "spot_gas_gal": align_spot(read_eia_weekly(f"{gas_series}w.xls"), weeks),
                    "spot_diesel_gal": align_spot(read_eia_weekly(f"{diesel_series}w.xls"), weeks),
                }
            )
        )
    spot = pd.concat(spot_rows).rename_axis("week_date").reset_index()
    nus = spot.groupby("week_date")[["spot_gas_gal", "spot_diesel_gal"]].mean().reset_index().assign(region_code="NUS")
    spot = pd.concat([spot, nus])
    spot["spot_hub"] = spot["region_code"].map(SPOT_HUB_NAMES)
    df = df.merge(spot, on=["week_date", "region_code"], how="left")

    # Taxes
    df = df.merge(regional_state_taxes(), left_on="region_code", right_index=True, how="left")
    df["est_tax_gal"] = FEDERAL_TAX["gas"] + df["state_tax_gas"]
    df["est_tax_diesel"] = FEDERAL_TAX["diesel"] + df["state_tax_diesel"]

    # Derived
    df["wti_crude_gal"] = df["wti_crude_bbl"] / GALLONS_PER_BARREL
    df["brent_crude_gal"] = df["brent_crude_bbl"] / GALLONS_PER_BARREL
    df["pre_tax_gas"] = df["regular_gas"] - df["est_tax_gal"]
    df["pre_tax_diesel"] = df["diesel_ulsd"] - df["est_tax_diesel"]
    df["refining_spread"] = df["pre_tax_gas"] - df["wti_crude_gal"]
    # Retail minus crude: refining + distribution + retail margin + taxes combined.
    df["retail_crude_spread"] = df["regular_gas"] - df["wti_crude_gal"]
    df["week_date"] = df["week_date"].dt.date

    df = df.sort_values(["region_code", "week_date"]).round(4)
    nulls = df.isna().sum()
    if nulls.any():
        raise ValueError(f"Nulls after ETL:\n{nulls[nulls > 0]}")

    OUT.parent.mkdir(parents=True, exist_ok=True)
    df.to_parquet(OUT, index=False)
    print(f"Wrote {len(df):,} rows x {df.shape[1]} cols ({df['week_date'].min()} -> {df['week_date'].max()}) to {OUT}")


if __name__ == "__main__":
    main()
    build_padd_table()
