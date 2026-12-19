---
title: "How FuelPulse splits a gallon into crude, refining, distribution and taxes"
namespace: methodology
source_url: https://github.com/pratiksha-reddy-builds/FuelPulse-Barrel-to-Pump/blob/main/backend/data/docs/methodology/fuelpulse-price-breakdown.md
publisher: FuelPulse
published: December 19, 2026
retrieved: 2026-12-19
license: FuelPulse project documentation, based on public-domain EIA data
---

# How FuelPulse splits a gallon into crude, refining, distribution and taxes

The Pump Anatomy page splits the retail price of a gallon into four buckets, month by month and region by region. The split follows the same idea as EIA's pump price components (crude oil, refining, distribution and marketing, taxes), but is calculated from the weekly prices FuelPulse holds.

## The four buckets

All values are in dollars per gallon and are monthly averages of the weekly data.

- **Crude oil** = the crude benchmark price per barrel divided by 42. The user can choose WTI or Brent as the benchmark.
- **Refining** = the wholesale spot price of the fuel at the region's hub minus the crude cost. This is a proxy for refining margin (the crack spread), not refiners' reported margins.
- **Taxes** = federal excise tax plus the region's approximate state tax.
- **Distribution and marketing** = the retail price minus the spot price minus taxes. It covers pipeline and terminal costs, trucking from the terminal rack to the station, and the station's own margin.

The four buckets add up exactly to the retail price, because distribution is calculated as whatever is left over.

## Why distribution can be negative

Distribution and marketing is a residual: it absorbs any error in the other three buckets, and it reflects timing. When wholesale prices rise sharply, retail prices often lag behind for a few weeks, so for a short time the station sells for less than its replacement cost plus taxes. In FuelPulse's data (regular gasoline, WTI benchmark) the Gulf Coast distribution bucket went negative in five months of 2026: May, July, August, September and October. The worst was September 2026, at about −28 cents per gallon. The app flags negative buckets in amber rather than hiding them.

## Which regions have the full breakdown

The four-bucket split needs a matching wholesale hub, so it covers New England (New York Harbor), the Gulf Coast (U.S. Gulf Coast), the West Coast (Los Angeles) and the U.S. average (mean of the three hubs). The Central Atlantic, Lower Atlantic, Midwest and Rocky Mountain regions have retail prices only.

## Choosing WTI or Brent

New England and the West Coast buy much of their crude at prices linked to Brent and Alaska North Slope crude rather than WTI. Pump Anatomy lets the user switch the crude benchmark to Brent, which changes the crude and refining buckets but not the retail price or taxes.

## Findings from the breakdown

- New England pays about 51 cents a gallon more than the Gulf Coast for regular gasoline, and 69% of that gap is distribution and marketing, not refining.
- Taxes are fixed cents per gallon, so their share of the price shrinks when crude prices spike and grows when crude falls.
