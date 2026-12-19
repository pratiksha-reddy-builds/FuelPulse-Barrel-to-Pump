"""Hybrid retrieval (Pinecone dense + BM25 keyword, fused with RRF) and Pinecone-hosted reranking."""

import json
import re
from concurrent.futures import ThreadPoolExecutor
from functools import lru_cache

from rank_bm25 import BM25Okapi

from rag.config import RagConfig

_STOPWORDS = set(
    "a an and are as at be by did do does for from had has have how in is it its of on or that the this to "
    "was were what when where which who why will with than then they their there these those so".split()
)
_TOKEN = re.compile(r"\$?\d+(?:\.\d+)?|[a-z][a-z0-9-]*")


def tokenize(text: str) -> list[str]:
    return [t.lstrip("$") for t in _TOKEN.findall(text.lower()) if t not in _STOPWORDS]


@lru_cache(maxsize=4)
def load_chunks(config: RagConfig) -> tuple[list[dict], BM25Okapi]:
    chunks = [json.loads(line) for line in config.chunks_file.read_text(encoding="utf-8").splitlines()]
    return chunks, BM25Okapi([tokenize(c["text"]) for c in chunks])


def bm25_search(query: str, config: RagConfig) -> list[str]:
    chunks, bm25 = load_chunks(config)
    scores = bm25.get_scores(tokenize(query))
    ranked = sorted(range(len(chunks)), key=lambda i: scores[i], reverse=True)
    return [chunks[i]["id"] for i in ranked[: config.retrieve_k] if scores[i] > 0]


def dense_search(queries: list[str], config: RagConfig, embedder, index) -> list[list[str]]:
    """All queries embedded in one call, then searched in parallel."""
    vectors = embedder.embed_documents(queries)

    def one(vector):
        res = index.query(vector=vector, top_k=config.retrieve_k, namespace=config.pinecone_namespace,
                          include_metadata=False)
        return [m.id for m in res.matches]

    with ThreadPoolExecutor(max_workers=len(vectors)) as pool:
        return list(pool.map(one, vectors))


def metadata_matches(chunk: dict, understanding: dict) -> list[str]:
    """Which of the question's regions / fuels / dates this chunk matches (used as a soft boost)."""
    hits = []
    if set(understanding.get("regions") or []) & set(chunk.get("regions") or []):
        hits.append("region")
    if set(understanding.get("fuels") or []) & set(chunk.get("fuels") or []):
        hits.append("fuel")
    year = chunk.get("year")
    lo, hi = understanding.get("date_from"), understanding.get("date_to")
    if year and (lo or hi) and int((lo or "0000")[:4]) <= year <= int((hi or "9999")[:4]):
        hits.append("date")
    return hits


def hybrid_search(queries: list[str], understanding: dict, config: RagConfig, embedder=None, index=None) -> list[dict]:
    """Each query runs dense and BM25 search; all ranked lists are fused with RRF, then boosted."""
    chunks, _ = load_chunks(config)
    by_id = {c["id"]: c for c in chunks}
    rankings = []
    if embedder is not None and index is not None:
        rankings += [("dense", ids) for ids in dense_search(queries, config, embedder, index)]
    if config.use_bm25:
        rankings += [("bm25", bm25_search(q, config)) for q in queries]

    fused: dict[str, dict] = {}
    for method, ids in rankings:
        for rank, cid in enumerate(ids, start=1):
            entry = fused.setdefault(cid, {"rrf": 0.0, "ranks": {}})
            entry["rrf"] += 1.0 / (config.rrf_k + rank)
            entry["ranks"].setdefault(method, rank)  # best rank per method, for the trace

    results = []
    for cid, entry in fused.items():
        chunk = by_id.get(cid)
        if chunk is None:  # in Pinecone but not in the local chunk file: index out of date
            continue
        hits = metadata_matches(chunk, understanding)
        results.append({**chunk, "rrf": entry["rrf"], "ranks": entry["ranks"], "boosts": hits,
                        "score": entry["rrf"] + config.metadata_boost * len(hits)})
    results.sort(key=lambda r: r["score"], reverse=True)
    return results[: config.retrieve_k]


def rerank(question: str, candidates: list[dict], config: RagConfig, client=None) -> list[dict]:
    """Score (question, passage) pairs with Pinecone's hosted reranker; keep the top N."""
    if not candidates:
        return []
    if not config.use_rerank or client is None:
        return [{**c, "rerank": None} for c in candidates[: config.rerank_top_n]]
    res = client.inference.rerank(
        model=config.rerank_model, query=question, documents=[c["text"] for c in candidates],
        top_n=config.rerank_top_n, return_documents=False,
    )
    return [{**candidates[d.index], "rerank": float(d.score)} for d in res.data]
