---
title: "FuelPulse limitations and simplifications"
namespace: methodology
source_url: https://github.com/pratiksha-reddy-builds/FuelPulse-Barrel-to-Pump/blob/main/backend/data/docs/methodology/fuelpulse-limitations.md
publisher: FuelPulse
published: December 19, 2026
retrieved: 2026-12-19
license: FuelPulse project documentation, based on public-domain EIA data
---

# FuelPulse limitations and simplifications

FuelPulse makes several simplifications. They are worth knowing before drawing conclusions from its numbers or from Ask FuelPulse's answers.

## Data coverage

- The price data is a frozen snapshot from January 4, 2021 to December 7, 2026. FuelPulse cannot answer questions about prices after December 7, 2026, and it does not forecast prices.
- The documents behind Ask FuelPulse were retrieved on December 19, 2026, and cover EIA explainers, EIA market analyses from 2021 to 2026, and EIA's survey methodology.
- FuelPulse covers U.S. regional averages only. It has no data for individual stations, cities, states or companies, and no prices for any specific retailer or distributor.

## Price breakdown

- Refining margin is the wholesale spot price minus crude, a proxy rather than refiners' reported margins.
- Distribution and marketing is what's left after crude, refining and taxes, so it absorbs any error in the other three buckets and can go negative.
- The full breakdown covers New England, the Gulf Coast, the West Coast and the U.S. average only.
- New England and the West Coast price crude off Brent and Alaska North Slope more than WTI; WTI-based figures can overstate their refining margin.

## Taxes

- State taxes are approximate 2025 rates, held constant across 2021 to 2026. Real rates step up in most years, so pre-tax figures for earlier years are slightly understated.
- State taxes exclude percentage-based sales taxes and local or county taxes.
- Regional state taxes are weighted by 2020 Census population.

## Analysis

- Correlations between pump and crude prices are calculated on FuelPulse's weekly data. Pump and crude price levels move together closely (r = 0.92), but weekly changes much less so (r = 0.64), so correlation on price levels overstates how tightly weekly pump prices follow crude.
- The "rockets and feathers" pattern (prices rising fast and falling slowly) is only partly supported: over the last three years New England prices followed falling crude more closely than rising crude at a two-week lag, and the classic pattern appears only over six years at four to six weeks.
- Trip costs assume a constant fuel economy (miles per gallon) for the whole trip and fuel every leg at its region's average weekly price.
