"""Public API and CLI for Ask FuelPulse.

    python -m rag.ask "Why did diesel prices spike in 2022?" [--trace] [--config hybrid]
"""

import argparse
import re
import time
from dataclasses import asdict, dataclass, field
from functools import lru_cache

from rag.config import CONFIGS, DEFAULT, RagConfig
from rag.graph import build_graph
from rag.state import Deps

_CITATION = re.compile(r"\[(D?\d+)\]")


@dataclass
class Citation:
    id: str  # "1".."5" for documents, "D1".. for data
    kind: str  # "document" | "data"
    text: str  # the passage or data block shown on hover
    title: str = ""
    section: str = ""
    url: str = ""
    published: str | None = None
    chunk_id: str = ""


@dataclass
class AskResult:
    question: str
    answer: str
    citations: list[Citation] = field(default_factory=list)
    refused: bool = False
    low_confidence: bool = False
    retrieved: list[dict] = field(default_factory=list)  # reranked passages: id, source, rerank score
    data: list[dict] = field(default_factory=list)  # data blocks given to the generator
    suggestions: list[str] = field(default_factory=list)
    understanding: dict = field(default_factory=dict)
    trace: list[dict] = field(default_factory=list)
    claim_notes: list[str] = field(default_factory=list)  # advisory flags from the LLM claim check
    latency_ms: int = 0
    config: str = "default"

    def to_dict(self) -> dict:
        return asdict(self)


@lru_cache(maxsize=8)
def default_deps(config: RagConfig = DEFAULT) -> Deps:
    from rag import data_tools, llm

    return Deps(
        config=config,
        llm=llm.chat_model(config.llm_model_override),
        data_lookup=data_tools.lookup,
        coverage=data_tools.coverage(),
        embedder=llm.embeddings(config),
        index=llm.pinecone_index(),
        rerank_client=llm.pinecone_client() if config.use_rerank else None,
    )


@lru_cache(maxsize=8)
def _graph_for(deps: Deps):
    return build_graph(deps)


def collect_citations(answer: str, passages: list[dict], data: list[dict]) -> list[Citation]:
    out, seen = [], set()
    for ref in _CITATION.findall(answer):
        if ref in seen:
            continue
        seen.add(ref)
        if ref.startswith("D"):
            block = next((b for b in data if b["id"] == ref), None)
            if block:
                out.append(Citation(id=ref, kind="data", text=block["text"], title="FuelPulse weekly price data"))
        elif 1 <= int(ref) <= len(passages):
            p = passages[int(ref) - 1]
            out.append(Citation(id=ref, kind="document", text=p["text"].split("\n\n", 1)[-1], title=p["title"],
                                section=p["section"], url=p["url"], published=p.get("published"), chunk_id=p["id"]))
    return out


def ask(question: str, config: RagConfig | str | None = None, deps: Deps | None = None) -> AskResult:
    result = None
    for kind, payload in ask_stream(question, config, deps):
        if kind == "answer":
            result = payload
    return result


def ask_stream(question: str, config: RagConfig | str | None = None, deps: Deps | None = None):
    """Yields ("step", trace entry) as each graph node finishes, ("draft", answer text) as soon as an answer
    is written (before verification), then ("answer", AskResult)."""
    config = CONFIGS[config] if isinstance(config, str) else (config or DEFAULT)
    deps = deps or default_deps(config)
    t0 = time.perf_counter()
    state, sent = {}, 0
    for state in _graph_for(deps).stream({"question": question.strip(), "trace": []}, stream_mode="values"):
        trace = state.get("trace") or []
        for entry in trace[sent:]:
            yield "step", entry
            if entry["step"] in ("generate", "regenerate") and deps.config.verify:
                yield "draft", {"answer": state.get("answer", "")}
        sent = len(trace)
    yield "answer", _result(question, state, config, t0)


def _result(question: str, state: dict, config: RagConfig, t0: float) -> AskResult:
    return AskResult(
        question=question,
        answer=state["answer"],
        citations=[] if state.get("refused") else collect_citations(state["answer"], state.get("passages") or [],
                                                                    state.get("data") or []),
        refused=bool(state.get("refused")),
        retrieved=[{"id": p["id"], "source": p["source"], "rerank": p.get("rerank")}
                   for p in state.get("reranked") or state.get("passages") or []],
        data=state.get("data") or [],
        low_confidence=bool(state.get("low_confidence")),
        suggestions=state.get("suggestions") or [],
        understanding=state.get("understanding") or {},
        trace=state.get("trace") or [],
        claim_notes=state.get("claim_notes") or [],
        latency_ms=round((time.perf_counter() - t0) * 1000),
        config=config.name,
    )


def main() -> None:
    ap = argparse.ArgumentParser(description="Ask FuelPulse a question.")
    ap.add_argument("question")
    ap.add_argument("--config", default="default", choices=sorted(CONFIGS))
    ap.add_argument("--trace", action="store_true", help="print each step with timings")
    args = ap.parse_args()

    r = ask(args.question, args.config)
    label = "REFUSED" if r.refused else ("LOW CONFIDENCE" if r.low_confidence else "ANSWER")
    print(f"\n{label} ({r.latency_ms / 1000:.1f}s)\n\n{r.answer}\n")
    for c in r.citations:
        where = f"{c.title} — {c.section}" + (f" ({c.published})" if c.published else "") if c.kind == "document" else c.title
        print(f"[{c.id}] {where}\n     {c.text[:160].replace(chr(10), ' ')}…")
    for s in r.suggestions:
        print(f"  try: {s}")
    if args.trace:
        print("\nTrace:")
        for step in r.trace:
            print(f"  {step['step']:<15} {step['ms']:>6} ms  {step['summary']}")
            for p in step.get("problems") or []:
                print(f"  {'':<15} {'':>9}  - {p}")


if __name__ == "__main__":
    main()
