"""FuelPulse API. Run: uvicorn main:app --reload --port 8000"""

from datetime import date
from typing import Literal

from fastapi import FastAPI, HTTPException, Query
from pydantic import BaseModel, Field

from core import data_loader, metrics

app = FastAPI(title="FuelPulse API", version="0.1.0")

Region = Literal["NUS", "R1X", "R30", "R50"]
Grade = Literal["regular", "premium", "diesel"]
FuelType = Literal["gas", "diesel"]
Crude = Literal["wti", "brent"]


@app.get("/api/coverage")
def coverage():
    return data_loader.get_coverage()


@app.get("/api/padds")
def padds():
    return data_loader.get_padd_snapshot()


@app.get("/api/kpis")
def kpis(region: Region = "R1X"):
    return data_loader.get_kpis(region)


@app.get("/api/regions")
def regions(grade: Grade = "regular"):
    return data_loader.get_region_snapshot(grade)


@app.get("/api/timeseries")
def timeseries(
    regions: list[Region] = Query(default=["R1X", "NUS"], max_length=4),
    grade: Grade = "regular",
    start_date: date | None = None,
    end_date: date | None = None,
    crude_lag_weeks: int = Query(default=0, ge=0, le=6),
    focus_region: Region | None = None,
):
    regions = list(dict.fromkeys(regions))
    rows = data_loader.get_timeseries(regions, grade, start_date, end_date)
    if not rows:
        raise HTTPException(404, "No data in range")

    crude = [r["wti_gal"] for r in rows]
    for row, lagged in zip(rows, metrics.shift_forward(crude, crude_lag_weeks)):
        row["wti_gal_lagged"] = lagged

    focus = focus_region or regions[0]
    retail = [r[focus] for r in rows] if focus in regions else []
    stats = {}
    if retail:
        stats = {
            "focus_region": focus,
            **metrics.lag_correlation(retail, crude, crude_lag_weeks),
            "best_lag_weeks": metrics.best_lag(retail, crude),
            "pass_through": metrics.pass_through(retail, crude, crude_lag_weeks),
        }
    return {"rows": rows, "stats": stats}


@app.get("/api/anatomy")
def anatomy(fuel_type: FuelType = "gas", crude: Crude = "wti", year: int | None = Query(default=None, ge=2000, le=2100)):
    return data_loader.get_anatomy(fuel_type, crude, year)


class TripLeg(BaseModel):
    region_code: Region
    miles: float = Field(gt=0, le=10_000)
    label: str = Field(default="", max_length=100)


class TripRequest(BaseModel):
    legs: list[TripLeg] = Field(min_length=1, max_length=20)
    mpg: float = Field(gt=0, le=150)
    fuel_grade: Grade = "regular"
    compare_date: date | None = None


@app.post("/api/trip-cost")
def trip_cost(req: TripRequest):
    legs = [leg.model_dump() for leg in req.legs]
    federal = metrics.FEDERAL_EXCISE["diesel" if req.fuel_grade == "diesel" else "gas"]

    def cost_on(week: date | None) -> dict:
        w = data_loader.get_week_prices(req.fuel_grade, week)
        if w is None:
            raise HTTPException(404, "No price data on or before compare_date")
        return {
            "week_date": w["week_date"],
            **metrics.trip_cost(legs, req.mpg, w["prices"], w["state_taxes"], federal),
            "fill_strategy": metrics.fill_strategy(legs, req.mpg, w["prices"]),
        }

    current = cost_on(None)
    compare = cost_on(req.compare_date) if req.compare_date else None
    total_miles = sum(leg["miles"] for leg in legs)
    history = [
        {
            "week_date": row["week_date"],
            "cost": sum(leg["miles"] / req.mpg * row[leg["region_code"]] for leg in legs),
            "avg_price": sum(leg["miles"] * row[leg["region_code"]] for leg in legs) / total_miles,
        }
        for row in data_loader.get_price_history(req.fuel_grade)
    ]
    return {"current": current, "compare": compare, "history": history}
