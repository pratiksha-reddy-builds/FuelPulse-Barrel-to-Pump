# Week 2 build log — Ask FuelPulse

One entry per meaningful change: what changed, why, and measured effect where there is one.
Failures and dead ends are recorded too. This is the source for the "iterations" and
"learnings" sections of the project document.

## 2026-12-18 — Scoping

- Read the Week 2 brief and the course's reference solution kit (Enterprise Q&A bot: router,
  retriever, per-chunk LLM grader, generator, hallucination checker).
- Decided to keep FuelPulse rather than start a new project: Week 1 shows *what* prices did;
  a RAG bot over EIA's written analysis can explain *why*, inside the same app.
- First idea, EIA's *This Week in Petroleum* as the market-analysis corpus, was dropped: EIA has
  discontinued it. *Today in Energy* articles replace it.
- Checked licensing: EIA content is public domain. Week 1 had already replaced FRED crude
  prices with EIA's own daily spot files, so every source is EIA.
- Rejected an EIA MCP server (community-built, unvetted, serves data not documents) and
  automated scraping (out of scope); chose a one-time fetch of a fixed URL list.

## 2026-12-19 — Corpus

- `fetch_docs.py`: 27 EIA pages → markdown with source front matter. 27/27 fetched.
- Issue: EIA's CDN returned "Access Denied" for a bare browser user agent; a descriptive,
  honest user agent was accepted.
- Issue: first pass left link text ("Top", "Click to enlarge") and a duplicate divider row from a
  nested HTML table; added a cleanup pass and re-fetched.
- Chart images and their data-source captions dropped: the captions often credit third-party
  data (e.g. AAA), while the article text is EIA's own.

## 2026-12-19 — Design

- Moved away from the kit's design after mapping the questions FuelPulse users ask: explain,
  what happened (needs numbers), and both. The kit handles only the first.
- Changes: question understanding with date/region/fuel extraction instead of a namespace
  router; hybrid BM25 + dense retrieval; a local cross-encoder instead of one LLM grading call
  per chunk; fixed data lookups so numbers come from code; claim-level verification plus a
  code check on numbers. About 3 LLM calls per question instead of ~7.
- Models through OpenRouter (course credits) for both chat and embeddings; Pinecone for vectors.
  Tracing services skipped in favour of a deeper evaluation suite.
- Wrote `AGENTS.md` and the build prompt (`docs/prompts/week2_build_prompt.md`); checked the prompt
  against the brief and deliverables and added the framework document, freshness policy,
  chunk-size reasoning and a chunk-size comparison run.

## 2026-12-19 — Steps 0 and 1

- `docs/week2_rag_framework.md`: one-liner, every framework field, decisions beyond the template,
  targets.
- Wrote 4 FuelPulse methodology documents from the code (data sources, price breakdown, regions,
  limitations). Corpus: 31 documents, about 18,000 words (concepts 8 / 4,161 words, markets 16 /
  7,746, methodology 7 / 6,070).
- Checked figures carried over from the README against the data: the Gulf Coast distribution
  bucket is negative in 5 months, all in 2026 (worst September, −27.7¢/gal).

## 2026-12-19 — Corpus issue found while preparing examples

- 19 Today in Energy files end with boilerplate ("Principal contributor", "Tags: …"), and some
  Energy Explained pages contain leftover infographic text ("Download image", chart labels split
  across lines). Both would pollute chunks. To fix in Step 2 cleaning, before chunking.

## 2026-12-19 — Step 2: ingestion

- `rag/config.py` holds every tunable; `rag/clean.py` cleans at ingest time (saved docs stay as
  published); `rag/ingest.py` loads, chunks, tags, embeds and upserts.
- Cleaning: removed the Today in Energy footer on 19 documents but kept its tags as metadata;
  replaced the two "What do we pay per gallon" infographic leftovers with one sentence each
  keeping the unambiguous figures (average price 2016–2025 and 2025). The infographic's
  percentage shares were dropped: in the page text their order does not match their labels, so
  they cannot be attributed to a component without guessing. Also removed "Did you know" and
  link-list fragments, turned bold-only lines into subheadings, retitled the pump-components page,
  and dated one undated page from its "Last updated" line.
- Chunking: split on headings, merge sections under 80 tokens into the next, then ~350 tokens with
  15% overlap, each chunk prefixed "title — section". Result: 109 chunks (concepts 29, markets 41,
  methodology 39), median 215 tokens, max 366, none over 512; 23,982 tokens to embed.
- Metadata per chunk: source, title, URL, namespace, publisher, date and year, PADD regions and
  fuels (keyword-tagged per chunk), EIA tags, section, chunk text. 50 chunks have no region
  (national or general text) — the region boost simply doesn't apply to them.
- One Pinecone namespace per chunk size (`docs-350`, `docs-200`, `docs-600`) so the chunk-size
  comparison runs share one index; chunks also written to `data/index/chunks_<size>.jsonl` for BM25.
  Re-ingesting replaces chunks by ID and deletes IDs a shorter document no longer has.
- Issue: Python 3.13 rejects the corporate proxy's root certificate when it is loaded from a PEM
  bundle ("Basic Constraints of CA cert not marked critical"), which broke the tokenizer download,
  OpenRouter and Pinecone. Fixed with `truststore`, which verifies through the macOS trust store —
  full verification, no bundle variables.
- LangChain's embeddings client sends token IDs rather than text by default; set it to send plain
  text (`check_embedding_ctx_length=False`), the input OpenRouter's embeddings API is built for. To
  confirm on the first real run.
- 12 pytest tests (no network): cleaning, size limits, prefixes, deterministic IDs, tags, metadata.

## 2026-12-19 — Step 2: first real ingestion

- Created Pinecone index `fuelpulse-docs` (1536 dims, cosine, serverless aws/us-east-1) and
  upserted 109 chunks to namespace `docs-350`; index stats confirm 109 vectors. OpenRouter accepted
  plain-text embedding input.
- Dense-only smoke test, top 3:
  - "Why did diesel prices go above $6 in 2022?" → the exact 2022 article (tie-52459) ranked 2nd
    (0.664), behind a general explainer on diesel vs gasoline (0.687).
  - "Why does New England pay more for gas than the Gulf Coast?" → EIA's regional-differences page
    (0.649) and FuelPulse's price-breakdown page (0.641).
- Learning: dense similarity alone ranks a general explainer above the specific dated event,
  and scores sit in a narrow band (0.60–0.69), so a raw similarity score is a poor refusal
  threshold. Both support Step 3's plan: BM25 for exact terms like "$6", a date boost from the
  understood question, and a cross-encoder score for the refusal threshold.

## 2026-12-19 — Step 3: the question-answering graph

- Built the LangGraph flow (`rag/graph.py`, `rag/nodes/`): understand → retrieve → rerank → data
  lookup → generate → verify, with three refusal routes (out of scope, nothing relevant, no data),
  one rewrite on a failed check, then a low-confidence label. Public API `rag.ask()`; CLI
  `python -m rag.ask "…" --trace`. Data lookups are fixed queries; one new function,
  `get_padd_timeseries`, added to `core/data_loader.py` for regions outside the main dataset.
- Retrieval: all query embeddings in one call and Pinecone searches in parallel cut retrieve from
  1.8 s to ~0.9 s. With BM25 and the date/fuel boost, the 2022 "$6 diesel" article ranks first
  (dense search alone ranked it second).
- **Dead end — local reranker.** The planned cross-encoder needed PyTorch (`.venv` grew to 1.4 GB).
  On this Mac PyTorch first tried the GPU (unsupported on this macOS), then on CPU returned NaN
  scores for every pair. Switched to Pinecone's hosted rerank API on the existing key:
  `bge-reranker-v2-m3` scored the right passage 0.983 vs 0.032 for the next and 0.000 for
  unrelated text, about 0.5–0.8 s per call. PyTorch removed (`.venv` back to 460 MB).
  `pinecone-rerank-v0` also works and is a Step 4 comparison; Cohere's model is not on the plan.
- **Rerank scores make a usable refusal threshold**: 0–1 and well separated (0.97–0.99 for good
  matches), unlike dense similarity (0.60–0.69 for everything). Threshold starts at 0.15; Step 4
  calibrates it.
- **Verification findings (iterations):**
  1. First answers left the opening summary sentence uncited, and the LLM verifier passed it. Added
     a code check for uncited sentences; it caught it, but the rewrite repeated it (low
     confidence). Fixed by stating "every sentence, including the first" and adding a format example.
  2. Verifier returned every claim; switched to returning only unsupported claims: verify fell
     from ~4.5 s to ~1 s.
  3. Answers added causes and rankings the sources don't state ("primarily due to", "the Gulf Coast
     uses WTI"): real catches. Added a rule against adding causes, comparisons or rankings.
  4. Our own rules conflicted: "say what the sources don't cover" produced sentences with no
     citation, which then failed. Allowed one closing "The sources don't…" sentence, exempt from
     the citation check and the verifier.
  5. A data question ("West Coast, last three months") got padded with general background. Added
     an intent rule: data questions answer from the data and add a document explanation only if it
     is about the same period and region.
  6. gpt-4o-mini sometimes listed a claim as unsupported while its reason said it was supported;
     the verifier must now name what the claim adds.
  7. Bug in my check: the model put "As of" on the same line as the answer, so "19" (December 19)
     counted as an invented number. Checks now strip the "As of" text wherever it is, and answers
     always put it on its own line.
- Live check after the fixes (4 questions): diesel above $6 in 2022 — answered, 6/6 claims
  supported, 8.4 s; New England vs Gulf Coast — answered, 5/5, 7.0 s; gas prices next summer —
  refused at the understand step, 1.6 s; West Coast last three months — answered from data,
  5/5, "the sources don't explain the change", 6.9 s. A first-time pass takes 6–8.5 s; each rewrite
  adds 3–4 s.
- To check in Step 4: "the Gulf Coast … keeps its prices lower" paraphrases the source's "pre-tax
  prices" — passed by the verifier, worth a look by the stronger judge model.
- 13 new offline graph tests with a fake LLM and fake reranker (25 tests in total): routing,
  every refusal route, rewrite-then-pass, low confidence, number and citation checks.

## 2026-12-19/20 — Step 4: evaluation

- Golden set: 35 questions (7 concept, 6 market, 4 methodology, 4 data, 5 hybrid, 5 out of scope,
  2 ambiguous, 2 false-premise traps), each with expected sources, a reference answer checked against
  the document text, and expected numbers computed from the Parquet data (`eval/build_golden.py`).
- Metrics in code (hit@5, MRR, context recall, refusals, numbers, latency, tokens) plus one judge call
  per answered question (faithfulness, citation accuracy, relevance, correctness, context precision).
  Judge: `anthropic/claude-haiku-5.5`, a different provider from the generator; the planned
  `claude-3.5-haiku` no longer exists on OpenRouter. The judge counts simple arithmetic and date spans
  worked out from the sources as supported (it was marking "about six months" between two given dates
  as unsupported).
- Smoke test (5 questions) v0 → v1 after three general prompt rules (the "sources don't…" sentence only
  when something is actually missing; stay close to the source's wording; correct false premises first):
  faithfulness 74% → 88%, low-confidence answers 2 → 0, p95 14.3 s → 11.9 s.
- **The full set caught a router bug the smoke test could not.** The first full baseline refused 9
  answerable questions; 8 were refused by the understand step itself: it called Colonial Pipeline,
  hurricanes, federal tax and fuel shipping "unrelated", and treated December 7, 2026 (the last data
  week) and Hurricane Milton (2024) as "the future". Causes: the prompt didn't say what the documents
  cover or what today's date is. Fix: list the topics the library covers, give the snapshot date, let
  code (not the model) judge dates, refuse only when the question itself asks for a forecast, a single
  station or company, or something unrelated. Router check: 5/13 → 12/13 correct. The last miss, m6
  ("how much gasoline does the East Coast get from the Gulf Coast?"), reads as a volume-data request;
  left as a known failure rather than tuning the prompt to one question.
- Evaluation time: the judge took ~25 s per answer when run one by one, so 9 configurations would have
  taken ~2.5 hours. Cut scope to two runs (baseline with code metrics only, and the full system judged
  5 answers at a time); the chunk-size and model comparisons are future work (indexes already loaded).
- **Full run v2** (35 questions): hit@5 96%, faithfulness 96%, relevance 90%, refusals 97% (only m6),
  numbers 65%, p50 7.0 s, **p95 17.4 s**, 9 low-confidence answers. The judge found 8 of those 9
  answers fully faithful: verification was raising false alarms, each costing a 4–10 s rewrite and a
  needless warning. (Correction, written after the v3 run: a rewrite could be triggered by the code
  checks or by the gpt-4o-mini claim check; v3, with code checks only, still had 6, so the LLM check
  accounted for about 3 of the 9.) d3 ("which region had the most expensive diesel?") put the
  U.S. average under the West Coast's name, because the data lookup only fetched named regions.
- Two fixes: (1) only the exact code checks (citations, numbers) trigger a rewrite; the LLM claim check
  becomes an advisory note in the trace. (2) Questions naming no region also get every region's price
  for the latest week, ranked.
- **Full run v3 (final):**

  | | Baseline | v2 | **v3 (final)** | Target |
  |---|---|---|---|---|
  | Hit@5 | 77% | 96% | **96%** | ≥ 90% ✓ |
  | MRR | 0.74 | 0.89 | **0.89** | |
  | Faithfulness | – | 96.1% | **94.6%** (122/129) | ≥ 95% (just under) |
  | Relevance | – | 90% | **93%** | ≥ 90% ✓ |
  | Correctness (1–5) | – | 4.10 | **4.28** | |
  | Refusal accuracy | 89% | 97% | **97%** | 100% (m6) |
  | Number accuracy | 36% | 65% | **85%** | 100% |
  | Latency p50 / p95 | 4.2 / 5.3 s | 7.0 / 17.4 s | **6.5 / 13.9 s** | p95 < 8 s ✗ |
  | Low-confidence answers | – | 9 | **6** | |

- Trade-off made explicit: with the LLM check advisory, faithfulness slipped 1.5 points. The new
  unsupported claims are added causes in otherwise-correct data answers (d2 "during a period of rising
  crude oil prices", d3 "due to limited refinery capacity and high state taxes"). Relevance, correctness
  and numbers rose, and p95 fell by 3.5 s.
- Still open: p95 13.9 s is over the 8 s target. The remaining 6 low-confidence answers fail a code
  check twice (e.g. a number the model computed that is not in any source), and each rewrite costs
  4–10 s. Streaming in Step 5 shows the first words after ~3 s, which is what the user feels, but the
  target as written is not met.

## 2026-12-20 — Step 5: chat panel

- `POST /api/ask` streams server-sent events: `step` as each graph node finishes, `draft` (the answer
  text before verification, about 2 s earlier than the verified answer), then `answer` or `error`.
  `rag.ask_stream()` drives it from LangGraph's `stream(..., stream_mode="values")`. The RAG code is
  imported lazily, so the Week 1 dashboard still starts with no keys.
- Demo mode (`ASK_MOCK=1`) replays five answers recorded live (4 answered, 1 refused) for the demo
  video and for anyone without keys.
- Frontend: an "Ask FuelPulse" header button opens a slide-in panel: suggested questions, live steps,
  the draft marked "checking sources…", clickable [n]/[Dn] citations showing the passage with title,
  section, date and link, a sources list, refusal and low-confidence styles, and a "How I answered"
  trace with timings and the advisory claim-check notes.
- Live stream check: first step at 2.9 s, draft at ~6.4 s, verified answer at 8.8 s.
- Checks: 34 backend tests (3 for the endpoint in demo mode), `tsc` and `npm run build` pass; viewed
  in the browser by the user in demo mode.
