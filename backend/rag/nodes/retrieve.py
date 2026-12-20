from rag.retrieval import hybrid_search, rerank
from rag.state import AskState, Deps, Timer


def retrieve(state: AskState, deps: Deps) -> dict:
    t = Timer("retrieve")
    u = state["understanding"]
    candidates = hybrid_search(u["queries"], u, deps.config, deps.embedder, deps.index)
    methods = "dense + BM25" if deps.embedder is not None and deps.config.use_bm25 else (
        "dense" if deps.embedder is not None else "BM25")
    return {"candidates": candidates,
            "trace": t.entry(f"{len(candidates)} candidates from {len(u['queries'])} queries ({methods}, RRF)")}


def rerank_node(state: AskState, deps: Deps) -> dict:
    t = Timer("rerank")
    passages = rerank(state["question"], state["candidates"], deps.config, deps.rerank_client)
    best = passages[0]["rerank"] if passages and passages[0]["rerank"] is not None else None
    summary = f"kept {len(passages)}" + (f"; best score {best:.2f} (threshold {deps.config.relevance_threshold})"
                                         if best is not None else "; reranking off")
    return {"reranked": passages, "passages": passages, "trace": t.entry(summary, top=[p["id"] for p in passages])}


def data_lookup(state: AskState, deps: Deps) -> dict:
    t = Timer("data_lookup")
    if not deps.config.use_data:
        return {"data": [], "trace": t.entry("skipped (data lookup off)")}
    if state["understanding"]["intent"] not in ("data", "both"):
        return {"data": [], "trace": t.entry("skipped (explain question)")}
    blocks = deps.data_lookup(state["understanding"])
    return {"data": blocks, "trace": t.entry(f"{len(blocks)} data blocks")}


def relevant_passages(state: AskState, deps: Deps) -> list[dict]:
    """Passages that clear the relevance threshold (all of them when reranking is off)."""
    return [p for p in state.get("passages") or []
            if p.get("rerank") is None or p["rerank"] >= deps.config.relevance_threshold]
