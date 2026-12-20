"""'What happened' lookups: fixed queries over FuelPulse's weekly data. Numbers come from code, not the LLM."""

from datetime import date, timedelta

from core import data_loader

REGION_NAMES = {
    "NUS": "U.S. average", "R1X": "New England", "R1Y": "Central Atlantic", "R1Z": "Lower Atlantic",
    "R20": "Midwest", "R30": "Gulf Coast", "R40": "Rocky Mountain", "R50": "West Coast",
}
BREAKDOWN_REGIONS = ("NUS", "R1X", "R30", "R50")
GRADE_FOR_FUEL = {"gasoline": "regular", "diesel": "diesel"}
GRADE_LABEL = {"regular": "regular gasoline", "diesel": "on-highway diesel"}
DEFAULT_WEEKS = 12


def coverage() -> tuple[date, date]:
    c = data_loader.get_coverage()
    return c["start_date"], c["end_date"]


def _range(understanding: dict, first: date, last: date) -> tuple[date, date]:
    lo = date.fromisoformat(understanding["date_from"]) if understanding.get("date_from") else None
    hi = date.fromisoformat(understanding["date_to"]) if understanding.get("date_to") else None
    hi = min(hi or last, last)
    lo = max(lo or hi - timedelta(weeks=DEFAULT_WEEKS), first)
    return lo, hi


def _usd(x: float) -> str:
    return f"${x:.3f}"


def price_block(region: str, grade: str, rows: list[dict]) -> str:
    start, end = rows[0], rows[-1]
    if len(rows) == 1:
        return (f"{REGION_NAMES[region]}, {GRADE_LABEL[grade]}, weekly retail price: "
                f"{_usd(end['price'])}/gal in the week of {end['week_date']:%B %-d, %Y}.")
    hi = max(rows, key=lambda r: r["price"])
    lo = min(rows, key=lambda r: r["price"])
    change = end["price"] - start["price"]
    pct = change / start["price"] * 100
    return (
        f"{REGION_NAMES[region]}, {GRADE_LABEL[grade]}, weekly retail price ({len(rows)} weeks): "
        f"{_usd(start['price'])}/gal in the week of {start['week_date']:%B %-d, %Y}; "
        f"{_usd(end['price'])}/gal in the week of {end['week_date']:%B %-d, %Y} "
        f"(change {'+' if change >= 0 else '-'}{_usd(abs(change))}, {pct:+.1f}%). "
        f"High {_usd(hi['price'])} (week of {hi['week_date']:%B %-d, %Y}); "
        f"low {_usd(lo['price'])} (week of {lo['week_date']:%B %-d, %Y})."
    )


def breakdown_block(region: str, fuel: str, lo: date, hi: date) -> str | None:
    fuel_type = "gas" if fuel == "gasoline" else "diesel"
    rows = [
        r for year in range(lo.year, hi.year + 1)
        for r in data_loader.get_anatomy(fuel_type, "wti", year)
        if r["region_code"] == region and lo.replace(day=1) <= r["month"] <= hi
    ]
    if not rows:
        return None
    avg = {k: sum(float(r[k]) for r in rows) / len(rows) for k in ("retail", "crude", "refining", "distribution", "taxes")}
    parts = "; ".join(f"{k} {_usd(avg[k])} ({avg[k] / avg['retail'] * 100:.0f}%)" for k in ("crude", "refining", "distribution", "taxes"))
    return (
        f"{REGION_NAMES[region]}, {GRADE_LABEL[GRADE_FOR_FUEL[fuel]]}, FuelPulse price breakdown, average of "
        f"{len(rows)} months {rows[0]['month']:%B %Y}–{rows[-1]['month']:%B %Y} (WTI crude benchmark): retail "
        f"{_usd(avg['retail'])}/gal = {parts}."
    )


def all_regions_block(grade: str, lo: date, hi: date) -> str | None:
    """Every region's price for the last week in range, highest first: answers 'which region…' questions."""
    rows = data_loader.get_padd_timeseries(list(REGION_NAMES), grade, max(lo, hi - timedelta(days=13)), hi)
    if not rows:
        return None
    week = max(r["week_date"] for r in rows)
    latest = sorted((r for r in rows if r["week_date"] == week), key=lambda r: r["price"], reverse=True)
    ranked = "; ".join(f"{REGION_NAMES[r['region_code']]} {_usd(r['price'])}" for r in latest)
    return f"All regions, {GRADE_LABEL[grade]}, weekly retail price in the week of {week:%B %-d, %Y}, highest to lowest: {ranked}."


def lookup(understanding: dict) -> list[dict]:
    """Data blocks [{id: 'D1', text}] for the question's regions, fuels and dates (max 6)."""
    first, last = coverage()
    lo, hi = _range(understanding, first, last)
    if lo > hi:
        return []
    named = [r for r in (understanding.get("regions") or []) if r in REGION_NAMES][:3]
    regions = named or ["NUS"]
    fuels = [f for f in (understanding.get("fuels") or []) if f in GRADE_FOR_FUEL] or ["gasoline"]
    texts = []
    for fuel in fuels[:2]:
        grade = GRADE_FOR_FUEL[fuel]
        rows = data_loader.get_padd_timeseries(regions, grade, lo, hi)
        for region in regions:
            series = [r for r in rows if r["region_code"] == region]
            if series:
                texts.append(price_block(region, grade, series))
        if not named:
            block = all_regions_block(grade, lo, hi)
            if block:
                texts.append(block)
        if understanding.get("wants_breakdown"):
            for region in [r for r in regions if r in BREAKDOWN_REGIONS]:
                block = breakdown_block(region, fuel, lo, hi)
                if block:
                    texts.append(block)
    return [{"id": f"D{i}", "text": t} for i, t in enumerate(texts[:6], start=1)]
