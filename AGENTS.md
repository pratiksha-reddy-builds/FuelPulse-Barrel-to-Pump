# AGENTS.md — FuelPulse: Barrel to Pump

Guidance for AI coding agents (Claude Code, Cursor, Copilot) working in this repo.
Facts here are checked against the code; if they disagree, the code wins and this
file should be fixed.

## What this project is

A four-week AI capstone built on public U.S. Energy Information Administration (EIA) data:

| Week | Deliverable | Status |
|---|---|---|
| 1 | Interactive data app (React + FastAPI) | Done |
| 2 | "Ask FuelPulse" RAG bot over EIA documents, with citations | In progress |
| 3 | AI agent that uses `core/data_loader.py` and `core/metrics.py` as tools | Planned |
| 4 | Evaluation suite graded against the frozen data snapshot | Planned |

It is a personal project, separate from any employer's systems or data.

## Hard rules

- **No global or company resources.** Do not read API keys from the shell environment or
  global config, and do not use company MCP servers (Snowflake, dbt, Tableau, Atlassian,
  Microsoft 365) or company data. Ask the user before adding any key or external service.
- **Keys live only in `backend/.env`** (git-ignored). Never print, log or commit a key.
  Never commit `.env`, `.venv/`, `node_modules/` or build output.
- **EIA is the only data and document source.** All of it is public domain; credit
  "U.S. Energy Information Administration". Don't use the EIA logo.
- **No crawling.** Documents are fetched once from the fixed list in
  `backend/scripts/fetch_docs.py`. To add a document, add its URL there.
- **Don't invent numbers.** Any figure shown in the UI, docs or README must come from
  the data or a cited EIA document.

## Repo map

```
backend/
  main.py                FastAPI app; every endpoint validates its inputs
  core/data_loader.py    DuckDB queries over the Parquet files
  core/metrics.py        pure maths (correlations, pass-through, trip cost)
  scripts/prepare_data.py  ETL: data/raw/*.xls -> data/processed/*.parquet
  scripts/fetch_docs.py    one-time fetch of the EIA documents for the RAG bot
  data/raw/              EIA spreadsheet downloads
  data/reference/        approximate state fuel taxes (see its README)
  data/processed/        fuel_pulse.parquet, padd_prices.parquet
  data/docs/             RAG knowledge base: concepts/, markets/, methodology/ (markdown)
frontend/src/
  pages/                 Overview, Explorer, Pump Anatomy, Trip & Fleet Lab, Fuel 101
  components/            charts, maps, widgets; layout/ (Sidebar, Header); ui/ (Card, Button, Badge)
  api/client.ts          typed API client; types/fuel.ts mirrors API responses
  lib/glossary.ts        shared glossary used by Fuel 101 and <Term> tooltips
docs/                    screenshots, architecture diagram, project document
```

Week 2 code goes in `backend/rag/` (graph, nodes, prompts, ingestion) with
`backend/evaluate.py` at the top level, as in the course kit.

## Commands

Backend (from `backend/`):

```bash
python3 -m venv .venv && .venv/bin/pip install -r requirements.txt
.venv/bin/python scripts/prepare_data.py          # rebuild Parquet from data/raw
.venv/bin/uvicorn main:app --reload --port 8000   # API on :8000, docs at /docs
SSL_CERT_FILE=<ca-bundle> .venv/bin/python scripts/fetch_docs.py [--force]
.venv/bin/python -m rag.ingest --dry-run [--config chunks-200] [--show 3]   # no keys needed
.venv/bin/python -m rag.ingest [--config <name>] [--rebuild]               # needs backend/.env
.venv/bin/python -m rag.ask "question" [--trace] [--config <name>]         # needs backend/.env
ASK_MOCK=1 .venv/bin/uvicorn main:app --reload --port 8000                # chat panel demo, no keys
.venv/bin/python -m eval.run --config default [--no-judge] [--ids c1 d2]   # evaluation; needs backend/.env
.venv/bin/python -m pytest tests -q                                        # no network
```

Frontend (from `frontend/`):

```bash
npm install
npm run dev        # http://localhost:5173, proxies /api to :8000
npx tsc --noEmit   # type-check
npm run build      # production build; must pass before committing UI changes
```

Behind a TLS-inspecting proxy, point `SSL_CERT_FILE` / `PIP_CERT` / `NODE_EXTRA_CA_CERTS`
at the proxy's CA bundle. The `rag` package verifies TLS through the OS trust store
(`truststore`), so it needs no bundle variable.

## Conventions

- **Python:** type hints, small pure functions, docstrings in the style of `core/`.
  Data access goes through `data_loader.py`; maths goes in `metrics.py`.
- **TypeScript:** strict mode. Keep `types/fuel.ts` in sync with API response shapes.
- **UI design system:** light theme only. `bg-slate-50` page, white cards with
  `border-slate-200/80`, indigo-600 as the single accent colour, `tabular-nums` on every
  number. Build from `components/ui/` and match neighbouring pages before inventing a pattern.
- **Writing in the UI:** plain English for readers outside the fuel industry; explain
  jargon with `<Term k="...">` (definitions live in `lib/glossary.ts`).
- **Git:** branch `feature/<desc>` or `fix/<desc>` from the latest `main`; conventional
  commits (`feat(rag): ...`, `fix(ui): ...`); one concern per commit.

## Checking your work

- Frontend: `npx tsc --noEmit` and `npm run build` pass; look at the page in a browser.
- Backend: the API starts and the affected endpoint returns sensible data.
- Week 2 bot: graph logic (routing, retry caps) is unit-tested with fake LLMs so tests
  run without keys; answer quality is measured with `evaluate.py` and the 15-question set.

## Known limitations

- Frozen data snapshot: January 2021 to December 7, 2026.
- State taxes are approximate 2025 rates held constant over time, excluding sales taxes.
- The full cost breakdown (Pump Anatomy, Trip & Fleet Lab) covers New England, Gulf Coast,
  West Coast and the U.S. average; the other PADD regions have retail prices only.
