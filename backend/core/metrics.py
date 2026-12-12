"""Pure fuel-economics math. No I/O — reused as agent tools in Week 3."""

import math
from collections.abc import Sequence

GALLONS_PER_BARREL = 42.0


def pearson(xs: Sequence[float], ys: Sequence[float]) -> float | None:
    pairs = [(x, y) for x, y in zip(xs, ys) if x is not None and y is not None]
    if len(pairs) < 3:
        return None
    n = len(pairs)
    mx = sum(p[0] for p in pairs) / n
    my = sum(p[1] for p in pairs) / n
    cov = sum((x - mx) * (y - my) for x, y in pairs)
    vx = sum((x - mx) ** 2 for x, _ in pairs)
    vy = sum((y - my) ** 2 for _, y in pairs)
    if vx == 0 or vy == 0:
        return None
    return cov / math.sqrt(vx * vy)


def shift_forward(values: Sequence[float | None], weeks: int) -> list[float | None]:
    """Shift a weekly series forward so value[t - weeks] lines up with retail[t]."""
    if weeks <= 0:
        return list(values)
    return [None] * weeks + list(values[:-weeks])


def weekly_changes(values: Sequence[float | None]) -> list[float | None]:
    out: list[float | None] = [None]
    for prev, cur in zip(values, values[1:]):
        out.append(None if prev is None or cur is None else cur - prev)
    return out


def lag_correlation(retail: Sequence[float], crude: Sequence[float], lag_weeks: int) -> dict:
    """Correlation of retail vs. lagged crude, on levels and on week-over-week changes.

    Levels correlate highly at any lag because both series trend; changes show
    how much of crude's weekly move actually reaches the pump after `lag_weeks`.
    """
    shifted = shift_forward(crude, lag_weeks)
    return {
        "levels_r": pearson(retail, shifted),
        "changes_r": pearson(weekly_changes(retail), weekly_changes(shifted)),
    }


def best_lag(retail: Sequence[float], crude: Sequence[float], max_lag: int = 6) -> int:
    scores = {lag: lag_correlation(retail, crude, lag)["changes_r"] or -1 for lag in range(max_lag + 1)}
    return max(scores, key=scores.get)


def pass_through(retail: Sequence[float], crude_gal: Sequence[float], lag_weeks: int) -> dict:
    """Rockets & feathers: cents of retail move per cent of crude move, split by crude direction.

    Compares each crude weekly change with the cumulative retail change over the
    following `lag_weeks` (min 1) weeks.
    """
    horizon = max(lag_weeks, 1)
    up, down = [], []
    for t in range(1, len(crude_gal) - horizon):
        d_crude = crude_gal[t] - crude_gal[t - 1]
        d_retail = retail[t - 1 + horizon] - retail[t - 1]
        if abs(d_crude) < 0.01:  # ignore sub-cent noise
            continue
        (up if d_crude > 0 else down).append(d_retail / d_crude)

    def median(xs: list[float]) -> float | None:
        if not xs:
            return None
        s = sorted(xs)
        mid = len(s) // 2
        return s[mid] if len(s) % 2 else (s[mid - 1] + s[mid]) / 2

    return {"up_ratio": median(up), "down_ratio": median(down), "up_weeks": len(up), "down_weeks": len(down)}


FEDERAL_EXCISE = {"gas": 0.184, "diesel": 0.244}


def trip_cost(legs: Sequence[dict], mpg: float, prices: dict[str, float], state_taxes: dict[str, float], federal_tax: float) -> dict:
    """Fuel cost of a route split into legs [{region_code, miles}], each fuelled at its region's price.

    Each gallon's price is split into base fuel (pre-tax), federal excise and state tax.
    """
    if mpg <= 0:
        raise ValueError("mpg must be positive")
    out_legs = []
    for leg in legs:
        region = leg["region_code"]
        gallons = leg["miles"] / mpg
        price = prices[region]
        federal = gallons * federal_tax
        state = gallons * state_taxes[region]
        cost = gallons * price
        out_legs.append(
            {
                **leg,
                "gallons": gallons,
                "price": price,
                "cost": cost,
                "federal_tax": federal,
                "state_tax": state,
                "base_fuel": cost - federal - state,
            }
        )
    totals = {k: sum(leg[k] for leg in out_legs) for k in ("miles", "gallons", "cost", "federal_tax", "state_tax", "base_fuel")}
    totals["avg_price"] = totals["cost"] / totals["gallons"] if totals["gallons"] else 0.0
    totals["cost_per_mile"] = totals["cost"] / totals["miles"] if totals["miles"] else 0.0
    return {"legs": out_legs, "totals": totals}


def fill_strategy(legs: Sequence[dict], mpg: float, prices: dict[str, float]) -> dict | None:
    """Savings if all fuel were bought in the cheapest region along the route (ignores tank range)."""
    route_regions = {leg["region_code"] for leg in legs}
    if len(route_regions) < 2:
        return None
    cheapest = min(route_regions, key=lambda r: prices[r])
    gallons = sum(leg["miles"] for leg in legs) / mpg
    actual = sum(leg["miles"] / mpg * prices[leg["region_code"]] for leg in legs)
    return {"cheapest_region": cheapest, "cheapest_price": prices[cheapest], "savings": actual - gallons * prices[cheapest]}
