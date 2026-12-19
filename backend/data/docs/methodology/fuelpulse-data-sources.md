---
title: "FuelPulse data sources and weekly alignment"
namespace: methodology
source_url: https://github.com/pratiksha-reddy-builds/FuelPulse-Barrel-to-Pump/blob/main/backend/data/docs/methodology/fuelpulse-data-sources.md
publisher: FuelPulse
published: December 19, 2026
retrieved: 2026-12-19
license: FuelPulse project documentation, based on public-domain EIA data
---

# FuelPulse data sources and weekly alignment

FuelPulse is built entirely from public data published by the U.S. Energy Information Administration (EIA). The data is a frozen snapshot covering the weeks from January 4, 2021 to December 7, 2026. It is not a live feed: refreshing it means downloading newer EIA files and rerunning the ETL script `backend/scripts/prepare_data.py`.

## Retail pump prices

Retail prices come from EIA's weekly Gasoline and Diesel Fuel Update, which surveys stations every Monday. FuelPulse uses three products:

- Regular gasoline, for all seven PADD regions and the U.S. average.
- Diesel (on-highway ultra-low sulfur diesel, ULSD), for all seven PADD regions and the U.S. average.
- Premium gasoline, for New England, the Gulf Coast, the West Coast and the U.S. average.

## Wholesale spot prices

Wholesale (spot) prices are EIA's weekly averages at three trading hubs. Each tracked region is paired with the hub that supplies it:

| Region | Hub | Gasoline series | Diesel series |
| --- | --- | --- | --- |
| New England (PADD 1A) | New York Harbor | Conventional regular gasoline | ULSD |
| Gulf Coast (PADD 3) | U.S. Gulf Coast | Conventional regular gasoline | ULSD |
| West Coast (PADD 5) | Los Angeles | RBOB regular gasoline | CARB ULSD |
| U.S. average | Mean of the three hubs | | |

## Crude oil

Crude oil prices are EIA's daily spot prices for WTI (West Texas Intermediate, Cushing, Oklahoma) and Brent. Crude trades in dollars per barrel; FuelPulse divides by 42 gallons per barrel to compare crude with pump prices per gallon. An earlier version used FRED for crude prices; FuelPulse now takes them directly from EIA so that every number has a single public-domain source.

## Taxes

Taxes combine the federal excise tax (18.4 cents per gallon on gasoline, 24.4 cents per gallon on diesel) with an approximate state tax for each region. State taxes are approximate 2025 per-gallon rates for each state, weighted by 2020 Census population within the region. For the U.S. average FuelPulse uses a national average state tax of 33 cents per gallon for gasoline and 36 cents per gallon for diesel.

## How the weeks are lined up

Every series is aligned to the Monday of EIA's retail survey week, so one row means one survey Monday for one region:

- Retail prices are taken as published for that Monday.
- Crude oil uses the average of the 7 calendar days before the survey Monday (trading days only), because pump prices react to crude with a delay.
- Spot prices use the latest weekly spot value for the week ending before the survey Monday.

The processed data has 1,240 weekly rows for the four tracked regions (New England, Gulf Coast, West Coast and U.S. average) and 2,480 rows of regular and diesel prices for all seven PADD regions plus the U.S. average.
