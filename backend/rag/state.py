"""Graph state and the dependencies nodes call (real clients in production, fakes in tests)."""

import operator
import time
from dataclasses import dataclass
from datetime import date
from typing import Annotated, Any, Callable, TypedDict

from rag.config import RagConfig


class AskState(TypedDict, total=False):
    question: str
    understanding: dict
    candidates: list[dict]  # fused hybrid results (up to 20)
    reranked: list[dict]  # reranked top N, before the relevance threshold (for retrieval metrics)
    passages: list[dict]  # passages given to the generator, numbered [1]..[N] in the prompt
    data: list[dict]  # data blocks [D1]..
    answer: str
    problems: list[str]  # code-check failures (citations, numbers): trigger one rewrite
    claim_notes: list[str]  # LLM claim-check flags: advisory, shown in the trace
    retries: int
    low_confidence: bool
    refused: bool
    refusal_reason: str
    suggestions: list[str]
    trace: Annotated[list[dict], operator.add]


@dataclass(eq=False)  # hashed by identity, so compiled graphs can be cached per Deps
class Deps:
    config: RagConfig
    llm: Any  # LangChain chat model: .invoke(messages) -> message with .content
    data_lookup: Callable[[dict], list[dict]]
    coverage: tuple[date, date]
    embedder: Any = None  # None → no dense search
    index: Any = None  # Pinecone index
    rerank_client: Any = None  # Pinecone client (inference.rerank); None → no reranking


class Timer:
    """Times a node and formats its trace entry."""

    def __init__(self, step: str):
        self.step, self.t0 = step, time.perf_counter()

    def entry(self, summary: str, **detail) -> list[dict]:
        return [{"step": self.step, "summary": summary, "ms": round((time.perf_counter() - self.t0) * 1000), **detail}]
