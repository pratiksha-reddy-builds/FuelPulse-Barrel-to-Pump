# FuelPulse: Barrel to Pump

Interactive analytics on US retail fuel prices using public EIA data. Track weekly pump prices by region, see how much of a gallon is crude, taxes, refining and margin, and estimate trip fuel costs. Built with React, Vite, Tailwind and FastAPI.

## Pages

- **Overview**: this week's national prices, a 12-month trend and a map of all PADD regions.
- **Market Explorer**: regional prices against the U.S. average, and how pump prices lag crude.
- **Pump Anatomy**: each gallon split into crude, refining, distribution and taxes, by region and month.
- **Trip & Fleet Lab**: fuel cost for a route at this week's prices.
- **Fuel 101**: a short guide to how fuel pricing works.

## Run locally

Backend (Python 3.11+):

```bash
cd backend
python -m venv .venv
.venv/bin/pip install -r requirements.txt
.venv/bin/python scripts/prepare_data.py   # rebuilds data/processed/*.parquet from data/raw
.venv/bin/uvicorn main:app --reload --port 8000
```

Frontend (Node 18+), in a second terminal:

```bash
cd frontend
npm install
npm run dev   # http://localhost:5173, proxies /api to port 8000
```

## Data sources

All price data comes from the U.S. Energy Information Administration (EIA) and is a frozen snapshot covering Jan 2021 to Dec 2026.

| Data | EIA source | Files in `backend/data/raw/` |
|---|---|---|
| Retail gasoline and diesel, all PADD regions | [Gasoline and Diesel Fuel Update](https://www.eia.gov/petroleum/gasdiesel/), weekly | `EMM_*`, `EMD_*` |
| Wholesale spot gasoline and diesel (NY Harbor, Gulf Coast, Los Angeles) | [Spot prices](https://www.eia.gov/dnav/pet/pet_pri_spt_s1_w.htm), weekly | `EER_*` |
| WTI and Brent crude | [Spot prices](https://www.eia.gov/dnav/pet/pet_pri_spt_s1_d.htm), daily | `RWTCd.xls`, `RBRTEd.xls` |

State fuel taxes are approximate 2025 per-gallon rates compiled by hand; see [`backend/data/reference/README.md`](backend/data/reference/README.md).

### Attribution

Source: U.S. Energy Information Administration (Dec 2026).

EIA data is in the public domain. EIA's [Copyrights and Reuse](https://www.eia.gov/about/copyrights_reuse.php) policy states that "U.S. government publications are in the public domain and are not subject to copyright protection" and asks users to include an acknowledgment with the publication date. FuelPulse is an independent project and is not affiliated with or endorsed by EIA. It does not use the EIA logo, which is a registered trademark.
