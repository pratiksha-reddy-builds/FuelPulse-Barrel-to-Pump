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
