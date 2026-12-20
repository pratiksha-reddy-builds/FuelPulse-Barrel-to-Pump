# Ask FuelPulse — Week 2 RAG framework

Track 2 (LangChain + LangGraph). This document records the decision made at each layer of the
RAG stack and why. Results are filled in after evaluation (see the last section).

## One-liner

> Ask FuelPulse helps **people exploring FuelPulse (students, analysts and fleet managers new to
> the fuel industry)** answer **"why did fuel prices do that?" and "how does fuel pricing work?"
> questions** from **31 EIA explainers, market analyses and methodology pages (2021–2026)** in
> **a chat panel inside the FuelPulse web app** with **≥ 95% faithfulness and ≥ 90% answer
> relevance, in under 8 seconds**.

## Framework

| Field | Decision |
|---|---|
| **Use case** | Someone looking at a FuelPulse chart asks why prices moved or what a term means, in a chat panel available on every page of the web app. Answers cite EIA documents and, for "what happened" questions, FuelPulse's own weekly price data. |
| **Corpus** | 31 English markdown documents, about 18,000 words: 8 EIA *Energy Explained* and explainer pages (concepts), 16 EIA *Today in Energy* market analyses from 2021–2026 (markets), 3 EIA survey methodology pages and 4 FuelPulse methodology pages (methodology). EIA owns the source of truth for 27 of them (public domain); FuelPulse owns its 4. |
| **Ingestion + cleaning** | `backend/scripts/fetch_docs.py` downloads a fixed list of 27 EIA URLs once (no crawling) and keeps only the article body. It strips navigation, scripts, chart images and their third-party data captions, decodes HTML entities, removes leftover link text ("Top", "Click to enlarge") and repairs nested tables. Each file keeps its title, source URL, publish date, retrieval date and licence in front matter. |
| **Ingestion + freshness** | A frozen snapshot: documents retrieved 2026-12-19, price data to 2026-12-07. Refresh is manual: add URLs to `fetch_docs.py`, re-run the fetch and the ingest. Chunk IDs are deterministic (`<file>#<n>`), so re-ingesting replaces chunks instead of duplicating them. There is no live freshness SLA, so every answer states its "as of" date and questions about later dates are refused. |
| **Chunking + embedding** | Split on the documents' own markdown headings first, then into chunks of about 350 tokens with 15% overlap, each prefixed with "document title — section". Embedded with `openai/text-embedding-3-small` (1536 dimensions) through OpenRouter. |

### Why this chunking and embedding

EIA articles are short (300–700 words) and organised under clear headings, so splitting on
headings first keeps each explanation whole; semantic chunking would add cost without finding
better boundaries than the authors' own. About 350 tokens is roughly one section: focused
enough that a match is specific, large enough to carry a complete explanation with its numbers.
It sits well within what `text-embedding-3-small` represents well, and the title prefix keeps a
chunk understandable on its own (a chunk that says "prices rose 40 cents" needs to say which
event). The evaluation tests this choice against ~200- and ~600-token chunks.

## Decisions beyond the template

| Layer | Decision | Why |
|---|---|---|
| Question understanding | One LLM call extracts intent (explain, data, both, out of scope), regions, fuels and dates, and writes 1–3 search queries | Lets retrieval filter by date and region, and catches out-of-scope questions before retrieval |
| Retrieval | Hybrid: dense search in Pinecone plus BM25 keyword search, merged with reciprocal rank fusion, boosted by the extracted date, region and fuel | Fuel jargon (RVP, CARB, ULSD, "Colonial") needs exact matching; "June 2022" needs the right period, not just similar wording |
| Reranking | Pinecone's hosted reranker (`bge-reranker-v2-m3`) scores the top 20 and keeps 5 | Better precision in about 0.5–0.8 s on the Pinecone key we already have; its 0–1 score drives the refusal threshold. (A local cross-encoder was tried first and dropped: see the build log.) |
| Refusal (designed first) | Below the relevance threshold, or for forecasts, company prices and dates after the snapshot, the bot answers "I couldn't find this in the EIA documents FuelPulse uses" and suggests related questions | A bot that admits it can't find something is safer than one that guesses |
| Data lookup | "What happened" questions call fixed functions in `core/data_loader.py`; numbers come from code, never from the LLM | Combines Week 1's data with Week 2's documents; removes the most common hallucination, invented numbers |
| Generation | Every sentence cites [n] (document) or [D1] (data); no number unless it appears in a source; states the "as of" date | Makes faithfulness checkable sentence by sentence |
| Verification | An LLM checks each claim against its cited passage, and code checks every number appears in the sources; one rewrite, then a "low confidence" label instead of a silent pass | Enforces the faithfulness target rather than just measuring it |
| Latency budget | Understand ~1 s, retrieve + rerank ~1 s, generate ~3 s (streamed, first words after ~2 s), verify ~1.5 s | Keeps p95 under 8 s; each added layer has to fit the budget |

## Stack

LangChain (loaders, splitters, retrievers) · LangGraph (state graph) · OpenRouter (chat and
embeddings) · Pinecone serverless (vector store) · `rank-bm25` (keyword search) ·
Pinecone Inference rerank (`bge-reranker-v2-m3`) · FastAPI (streaming endpoint) · React (chat panel).

## Targets and results

| Metric | Target | Result |
|---|---|---|
| Faithfulness | ≥ 95% | pending |
| Answer relevance | ≥ 90% | pending |
| Refusal accuracy | 100% | pending |
| Number accuracy (data questions) | 100% | pending |
| Hit rate@5 (expected source retrieved) | ≥ 90% | pending |
| Latency p95 | < 8 s | pending |
