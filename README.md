# FuelPulse: Barrel to Pump

Interactive analytics on U.S. retail fuel prices using public EIA data. Track weekly pump prices by region, see how much of a gallon is crude, refining, distribution and taxes, and estimate trip fuel costs. Built with React, Vite, Tailwind and FastAPI.

![FuelPulse Overview page](docs/screenshots/overview.png)

## What it does

FuelPulse follows the price of a gallon from the barrel of crude oil to the pump. Each page answers one question:

| Page | Question it answers |
|---|---|
| **Overview** | What happened to fuel prices this week, and where is fuel cheapest? |
| **Market Explorer** | How do regions compare, and how quickly do pump prices follow crude? |
| **Pump Anatomy** | Where does each dollar of a gallon go: crude, refining, distribution or taxes? |
| **Trip & Fleet Lab** | What will a route cost in fuel, today and at past prices? |
| **Fuel 101** | What do terms like PADD, rack price and crack spread mean? |

Every number is calculated from real EIA data covering January 2021 to December 2026.

## Screenshots

| Market Explorer | Pump Anatomy |
|---|---|
| ![Market Explorer](docs/screenshots/explorer.png) | ![Pump Anatomy](docs/screenshots/anatomy.png) |
| **Trip & Fleet Lab** | **Fuel 101** |
| ![Trip & Fleet Lab](docs/screenshots/trip.png) | ![Fuel 101](docs/screenshots/learn.png) |

**Ask FuelPulse (Week 2)**: the chat panel opens beside any page, answers with a citation on every sentence, and shows how it answered.

![Ask FuelPulse panel open on the Overview page with suggested questions](docs/screenshots/ask-open.png)

| A cited answer | How it answered |
|---|---|
| <img src="docs/screenshots/ask-answer.png" alt="Answer to why diesel went above $6 in 2022, with citation chips 1, 3, 2 and 5 linking to EIA articles" width="380"> | <img src="docs/screenshots/ask-trace.png" alt="Sources list of four EIA articles and the How I answered trace: understanding 1.9 s, searching 1.4 s, ranking 0.8 s, price lookup 0.2 s, writing 2.5 s, checking 1.3 s, 8.0 s in total" width="380"> |

## A few things the data shows

- **New England pays about 51¢ a gallon more than the Gulf Coast**, and 69% of that gap is distribution and marketing, not refining.
- **"Rockets and feathers" is only partly true.** Over the last three years, New England pump prices followed falling crude more closely than rising crude at a two-week lag. The classic pattern shows up only over six years, at four to six weeks.
- **Pump and crude price levels move together (r = 0.92), but weekly changes much less (r = 0.64).**
- **Gulf Coast station margins went negative in five months**, when wholesale prices rose faster than pump prices.

## Architecture

![Architecture](docs/architecture.png)

- **ETL:** `backend/scripts/prepare_data.py` reads 28 EIA spreadsheet files with pandas, lines every series up on EIA's Monday survey week, adds state and federal taxes, and writes two Parquet files.
- **Backend:** `core/data_loader.py` queries the Parquet files with DuckDB, and `core/metrics.py` holds the maths. FastAPI exposes seven endpoints, and every input is validated.
- **Frontend:** React 18 and TypeScript with Tailwind CSS, Recharts and d3-geo maps. In development, Vite forwards `/api` to FastAPI.
- **No live API calls.** The data is a frozen snapshot, so pages load fast and results are repeatable.

The maths and query layers don't depend on the UI, so the Week 3 AI agent can call them as tools.

## Run locally

Requirements: Python 3.11+ and Node.js 18+. No API keys or database server are needed.

Backend:

```bash
cd backend
python3 -m venv .venv
.venv/bin/pip install -r requirements.txt
.venv/bin/python scripts/prepare_data.py   # optional: rebuilds data/processed/*.parquet from data/raw
.venv/bin/uvicorn main:app --reload --port 8000
```

Frontend, in a second terminal:

```bash
cd frontend
npm install
npm run dev   # http://localhost:5173, proxies /api to port 8000
```

API docs are at http://localhost:8000/docs while the backend runs.

### Ask FuelPulse (Week 2)

Click **Ask FuelPulse** in the header on any page to open the chat panel. Answers stream step by step,
cite every sentence ([1] documents, [D1] FuelPulse's weekly data), and refuse questions the sources
can't answer.

**Demo mode, no keys:** start the backend with `ASK_MOCK=1` and the panel replays five recorded answers.

```bash
cd backend && ASK_MOCK=1 .venv/bin/uvicorn main:app --reload --port 8000
```

**Live mode** needs an OpenRouter key and a Pinecone key. Copy `backend/.env.example` to
`backend/.env` and fill it in; keys are read only from that file.

> **Run it locally only.** `/api/ask` has no login or rate limit, and every live question spends
> OpenRouter and Pinecone credits. uvicorn listens on 127.0.0.1 by default; don't expose it
> publicly (e.g. `--host 0.0.0.0` or a deployment) without adding authentication and rate limiting.

```bash
cd backend
.venv/bin/python -m rag.ingest --dry-run --show 3   # clean + chunk the 31 docs, no keys needed
.venv/bin/python -m rag.ingest                      # embed and load into Pinecone
.venv/bin/python -m rag.ask "Why did diesel prices spike in 2022?" --trace
.venv/bin/python -m pytest tests -q
```

## Project structure

```
backend/
  data/raw/          EIA spreadsheet downloads (.xls)
  data/reference/    approximate state fuel taxes
  data/processed/    Parquet files built by the ETL
  data/docs/         31 EIA and FuelPulse documents for Ask FuelPulse (markdown)
  data/index/        chunks written by rag.ingest (keyword-search index)
  scripts/           prepare_data.py (ETL), fetch_docs.py (one-time EIA document fetch)
  rag/               Ask FuelPulse: ingestion, hybrid retrieval, LangGraph flow (graph.py, nodes/), prompts
  tests/             pytest suite
  core/              data_loader.py (DuckDB queries), metrics.py (maths)
  main.py            FastAPI app
frontend/src/
  pages/             Overview, Explorer, Pump Anatomy, Trip & Fleet Lab, Fuel 101
  components/        charts, maps, widgets, layout
  api/client.ts      typed API client
docs/                screenshots and architecture diagram
```

## Data sources

All price data comes from the U.S. Energy Information Administration (EIA).

| Data | EIA source | Files in `backend/data/raw/` |
|---|---|---|
| Retail gasoline and diesel: regular and diesel for all 7 PADD regions, premium for 4 | [Gasoline and Diesel Fuel Update](https://www.eia.gov/petroleum/gasdiesel/), weekly | `EMM_*`, `EMD_*` |
| Wholesale spot gasoline and diesel (NY Harbor, Gulf Coast, Los Angeles) | [Spot prices](https://www.eia.gov/dnav/pet/pet_pri_spt_s1_w.htm), weekly | `EER_*` |
| WTI and Brent crude | [Spot prices](https://www.eia.gov/dnav/pet/pet_pri_spt_s1_d.htm), daily | `RWTCd.xls`, `RBRTEd.xls` |

State fuel taxes are approximate 2025 per-gallon rates compiled by hand; see [`backend/data/reference/README.md`](backend/data/reference/README.md).

### Attribution

Source: U.S. Energy Information Administration (Dec 2026).

EIA data is in the public domain. EIA's [Copyrights and Reuse](https://www.eia.gov/about/copyrights_reuse.php) policy states that "U.S. government publications are in the public domain and are not subject to copyright protection" and asks users to include an acknowledgment with the publication date. FuelPulse is an independent project and is not affiliated with or endorsed by EIA. It does not use the EIA logo, which is a registered trademark.

### Software credits

React, Vite, TypeScript, Tailwind CSS, Recharts, d3-geo, topojson-client, us-atlas, Lucide, Framer Motion, axios, FastAPI, Uvicorn, Pydantic, DuckDB, pandas, PyArrow and xlrd. Fonts: Inter and JetBrains Mono.

## Limitations

- The data is a snapshot to December 7, 2026. Refreshing it means downloading newer EIA files and rerunning the ETL.
- State taxes are approximate 2025 rates held constant across all years.
- The full cost breakdown covers four regions. The other three PADD regions have retail prices only.

## Roadmap

A four-week AI capstone. Weeks 1 and 2 are built.

| Week | Milestone |
|---|---|
| 1 | Interactive data app ✓ |
| 2 | Ask FuelPulse: RAG analyst over EIA's written reports, with citations ✓ (see `docs/FuelPulse_Week2_Project_Document.docx`) |
| 3 | AI agent: uses `data_loader.py` and `metrics.py` as tools |
| 4 | Evaluation suite: a golden question set graded against the frozen snapshot |
