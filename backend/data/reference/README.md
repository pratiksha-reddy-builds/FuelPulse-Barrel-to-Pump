# Reference data

`state_fuel_taxes.csv` — **approximate** state per-gallon motor fuel taxes and fees
(USD, circa 2025) for the states in the three tracked PADD regions. Excludes
percentage-based sales taxes and local/county taxes. Applied as a constant across
2021–2026 (real rates step up most years), so pre-tax figures for earlier years are
slightly understated. Verify against the API "State Motor Fuel Taxes" report or each
state's revenue department before relying on exact values.

Regional rates are population-weighted (2020 Census). The U.S. (NUS) rate is the
$0.36 diesel) from the same API report, set in `scripts/prepare_data.py`.
Federal excise ($0.184 gasoline / $0.244 diesel) is added in the ETL.
