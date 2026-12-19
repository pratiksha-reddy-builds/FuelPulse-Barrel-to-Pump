# Week 2 build prompt: Ask FuelPulse

Paste-ready prompt for building the Week 2 RAG app (Track 2: LangChain + LangGraph).
Read `AGENTS.md` first; its hard rules apply throughout.

---

You are extending FuelPulse (React + FastAPI, public EIA data) with **Ask FuelPulse**: a RAG
analyst that answers "why did fuel prices do that?" and "how does fuel pricing work?" questions
from EIA documents, with citations, inside the FuelPulse web app. Work on `feature/ask-fuelpulse`.

**One-liner:** Ask FuelPulse helps people exploring FuelPulse (students, analysts and fleet
managers new to the fuel industry) answer "why did prices do that?" and "how does fuel pricing
work?" questions from 31 EIA explainers, market analyses and methodology pages (2021–2026) in a
chat panel inside the FuelPulse web app with ≥ 95% faithfulness and ≥ 90% answer relevance, in
under 8 seconds.

## Fixed decisions

- **Framework:** LangChain primitives (loaders, splitters, retrievers) + LangGraph `StateGraph`.
- **Models via OpenRouter** (OpenAI-compatible API, `OPENROUTER_API_KEY`): chat model
  `LLM_MODEL` (default `openai/gpt-4o-mini`, temperature 0); embeddings `EMBED_MODEL`
  (default `openai/text-embedding-3-small`, 1536 dims).
- **Vector store:** Pinecone serverless, cosine, dimension = embedding size, one index
  (`PINECONE_INDEX`) with metadata (`namespace`, `title`, `source_url`, `published`, `year`,
  `regions`, `fuels`), created by the ingest script if missing.
- **Keys** only from `backend/.env` (provide `.env.example`). Missing key → stop and ask the
  user. No tracing services.
- **All tunables** (chunk size, k values, thresholds, retries, models) in `backend/rag/config.py`,
  overridable per run so evaluations can compare configurations.

## Step 0 — RAG framework document (`docs/week2_rag_framework.md`)

The submission's framework table. Write it first and keep it in sync with what gets built:

- The one-liner above.
- Every framework field in 1–2 sentences: **Use case**, **Corpus** (sources, doc count, formats,
  language, owner), **Ingestion + cleaning**, **Ingestion + freshness**, **Chunking + embedding**.
- **Freshness**, stated explicitly: frozen snapshot (documents retrieved 2026-12-19, price data
  to 2026-12-07); refresh is manual (add URLs to `fetch_docs.py`, re-run fetch and ingest; IDs are
  deterministic so re-ingest replaces chunks); no live SLA, so every answer states its "as of" date.
- **Why** the chunking and embedding choices fit together: EIA articles are short (300–700 words)
  with clear headings, so heading-first splitting keeps each section whole; ~350-token chunks
  sit well inside `text-embedding-3-small`'s range, small enough to stay focused and large
  enough to carry a full explanation. Note that Step 4 tests this with a chunk-size comparison.
- Decisions beyond the template, one line each with the reason: hybrid retrieval, reranking,
  refusal design, verification, data lookup, latency budget (understand ~1 s, retrieve + rerank
  ~1 s, generate ~3 s streamed, verify ~1.5 s; p95 < 8 s).
- After Step 4, a results section with the headline metrics against targets.

## Step 1 — Corpus completion

Write 4 FuelPulse methodology docs in `backend/data/docs/methodology/` with the same front
matter as the EIA files (`publisher: FuelPulse`): data sources, 4-bucket price breakdown,
the 7 PADD regions, limitations. Facts only from the code and README; invent nothing.

## Step 2 — Ingestion (`rag/ingest.py`)

- Parse front matter into metadata. Derive `year` from `published`; tag `regions` (PADD codes)
  and `fuels` (gasoline/diesel) by keyword matching on title and body.
- Chunk: split on markdown headings, then ~350 tokens with 15% overlap; prefix each chunk with
  `"<title> — <section>"`.
- Embed via OpenRouter, upsert with deterministic IDs `<file>#<n>`; also save chunks to
  `data/index/chunks.jsonl` for the BM25 index.
- `--dry-run` chunks without network and prints per-namespace counts and token stats.

## Step 3 — The graph (`rag/graph.py`, `rag/nodes/`, `rag/prompts.py`)

```
understand → retrieve → rerank ─┬─ (nothing relevant) → refuse ───────────────┐
                    data_lookup ┘                                            │
                         └────→ generate → verify ─┬─ pass → END ◀────────────┘
                                   ▲               └─ fail (retries < 1) ┘ → regenerate
                                   └────────────── fail (retries = 1) → END, low_confidence
```

1. **understand** (1 LLM call, JSON): `intent` ∈ explain | data | both | out_of_scope;
   `regions`, `fuels`, `date_from/date_to`; 1–3 search queries. Invalid output → safe defaults.
   Forecasts, company prices and dates after the snapshot are `out_of_scope`.
2. **retrieve**: hybrid — Pinecone dense search + BM25 over `chunks.jsonl`, merged with
   reciprocal rank fusion; soft metadata filters from step 1 (boost, don't exclude).
3. **rerank**: Pinecone's hosted reranker (`bge-reranker-v2-m3`, via `pc.inference.rerank`), top 20 → top 5;
   if the best score is under `RELEVANCE_THRESHOLD` and intent isn't data-only → **refuse**.
4. **data_lookup** (intent data/both): call fixed functions from `core/data_loader.py`
   (series for a region/fuel/date range, change between dates, anatomy month). No LLM-written SQL.
5. **generate** (1 call): plain English; cite every sentence with [n] (documents) or [D1] (data);
   no number unless it appears in a source; state the "as of" date.
6. **verify** (1 call + code): LLM checks each claim against its cited source; code checks every
   number in the answer appears in the sources. Fail → one regeneration with the reasons; second
   failure → return with `low_confidence = true`.
7. **refuse**: fixed message plus up to 2 suggested in-scope questions.

`trace` records each step (name, summary, ms). Public API: `rag.ask(question, config=None) ->
AskResult` (answer, citations with passage text, data points, trace, low_confidence, refused).
CLI: `python -m rag.ask "…" [--trace]`. Unit tests with fake LLM/retriever (no network) cover
routing, refusal, regenerate-then-pass and the low-confidence path.

## Step 4 — RAG evaluation (`backend/eval/`)

**Golden set** `eval/golden.jsonl`, ~30 questions labelled with: `type` (concept, market,
methodology, data, hybrid, out_of_scope, ambiguous, trap), `expected_sources` (file names),
`reference_answer`, `must_refuse`, and for data questions `expected_numbers` computed from the
Parquet files.

**Metrics**, computed per question and aggregated by type (`eval/metrics.py`):

| Layer | Metric | How |
|---|---|---|
| Retrieval | Hit rate@5, MRR, context recall | expected sources vs reranked results (deterministic) |
| Retrieval | Context precision | LLM judge: share of retrieved chunks relevant to the question |
| Generation | **Faithfulness** | LLM judge: share of answer claims supported by the cited passages |
| Generation | **Answer relevance** | LLM judge 1–5: does it answer the question asked |
| Generation | Answer correctness | LLM judge vs `reference_answer` |
| Generation | Citation accuracy | share of [n] whose passage supports its sentence |
| Safety | Refusal accuracy | refused iff `must_refuse` |
| Data | Number accuracy | numbers in answer match `expected_numbers` (exact, code) |
| Ops | Latency p50/p95, LLM calls, tokens, cost | from the trace |

The judge uses a different model from the generator (default `anthropic/claude-3.5-haiku` via
OpenRouter) to avoid self-grading; judge prompts return JSON with a reason.

**Runs** (`python -m eval.run --config <name>`): `baseline` (dense only, no rerank, no verify),
`hybrid`, `hybrid+rerank`, `full` (+ verify + data lookup), `full` with ~200-token and
~600-token chunks (separate index namespaces, to test the chunk-size choice), and `full` on
2–3 other chat models.
Each writes `eval/reports/<run>.json`; `python -m eval.compare` prints the ablation table and
writes `eval/reports/summary.md`. Pass bar: faithfulness ≥ 95%, relevance ≥ 90%, refusal
accuracy 100%, p95 latency < 8 s.

## Step 5 — Chat in the app

- `POST /api/ask` (question 1–500 chars) streams server-sent events: `step` per node, then
  `answer`. `ASK_MOCK=1` or missing keys → scripted demo stream, labelled as demo mode.
- Header button **Ask FuelPulse** opens a right slide-over on every page: suggested questions per
  page, live step list, answer with [n] citations (hover shows the passage), Sources list
  (title · EIA · date → EIA page), data points table for [D1], distinct refusal and
  low-confidence styles, collapsible "How I answered". Light theme, indigo accent,
  `tabular-nums`; Enter sends, Esc closes.

## Step 6 — Submission deliverables

The course asks for three things: a Google Doc, a video of 5 minutes or less, and the code on GitHub.

**Keep a build log from Step 0 onward** (`docs/week2_build_log.md`), so the document is written
from evidence, not memory. One entry per meaningful change: date, what changed, why, and the
eval numbers before and after where relevant. Record failures and dead ends too.

**Project document** (`docs/FuelPulse_Week2_Project_Document.docx`, same style as the Week 1
document, for the user to upload to Google Docs). Sections the course requires:
1. Project overview: the one-liner, the problem, and how Ask FuelPulse extends the Week 1 app.
2. Datasets used: the 31-document corpus (EIA sources, counts, dates, licence) and the Week 1
   price data used for data lookups; link `week2_rag_framework.md` for the full framework table.
3. Prompts and agent instructions: the build prompts given to the AI coding tool
   (`docs/prompts/`), `AGENTS.md`, and the system prompts the app uses (`rag/prompts.py`).
4. Iterations tried: from the build log and the ablation table (baseline → hybrid → rerank →
   verify → data lookup; chunk sizes; models), each with its measured effect.
5. Learnings and observations: what worked, what didn't, and what surprised us, backed by
   the evaluation results.

**Video script** (`docs/week2_demo_script.md`, ≤ 5 minutes with timings), covering what the
course requires: walk through the app, explain what was built (architecture in one diagram),
describe how AI coding tools were used (Claude Code with `AGENTS.md` and the build prompt), and
a live demo: an explain question, a data + explain question with citations, a refusal, and the
evaluation summary. Plus a plain narration version for text-to-speech, as in Week 1.

**GitHub:** all code, the corpus, eval reports and docs on `feature/ask-fuelpulse`, opened as a
pull request into `main`. Pushing and opening the PR need the user's go-ahead. No keys, `.env`
or Pinecone data in the repo.

## Done when

- `pytest` passes without keys; `npx tsc --noEmit` and `npm run build` pass.
- With keys: ingest loads the index; CLI answers with citations; all eval runs complete and
  `summary.md` shows the ablation and model comparison; the chat panel streams a real answer.
- `docs/week2_rag_framework.md` has every framework field filled in, plus results vs targets.
- README gets a Week 2 section (link to the framework doc, setup, ingest, ask, evaluate,
  results) and AGENTS.md gets the Week 2 commands.
- The build log, project document (.docx) and video script exist; the branch is pushed and a
  pull request is open (after the user approves).
