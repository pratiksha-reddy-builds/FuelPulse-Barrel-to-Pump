"""The Ask FuelPulse LangGraph:

understand → retrieve → rerank → data_lookup ─┬─ nothing usable → refuse → END
                                              └─ generate → verify ─┬─ pass → END
                                                    ▲               ├─ fail, retries left → generate (with problems)
                                                    └───────────────┘
                                                                    └─ fail, no retries → low_confidence → END
Out-of-scope questions go from understand straight to refuse.
"""

from functools import partial

from langgraph.graph import END, START, StateGraph

from rag.nodes.generate import generate, refuse
from rag.nodes.retrieve import data_lookup, relevant_passages, rerank_node, retrieve
from rag.nodes.understand import understand
from rag.nodes.verify import mark_low_confidence, verify
from rag.state import AskState, Deps


def route_after_understand(state: AskState) -> str:
    return "refuse" if state["understanding"]["intent"] == "out_of_scope" else "retrieve"


def route_after_lookup(state: AskState, deps: Deps) -> str:
    """Answer when there is something to answer from; otherwise refuse (the 'I don't know' path)."""
    intent = state["understanding"]["intent"]
    has_docs, has_data = bool(relevant_passages(state, deps)), bool(state.get("data"))
    if intent == "data":
        return "generate" if has_data else "refuse_no_data"
    if has_docs or (intent == "both" and has_data):
        return "generate"
    return "refuse_not_found"


def route_after_verify(state: AskState, deps: Deps) -> str:
    if not state.get("problems"):
        return "done"
    return "regenerate" if state.get("retries", 0) < deps.config.max_regenerations else "low_confidence"


def build_graph(deps: Deps):
    g = StateGraph(AskState)
    g.add_node("understand", partial(understand, deps=deps))
    g.add_node("retrieve", partial(retrieve, deps=deps))
    g.add_node("rerank", partial(rerank_node, deps=deps))
    g.add_node("data_lookup", partial(data_lookup, deps=deps))
    g.add_node("generate", partial(generate, deps=deps))
    g.add_node("verify", partial(verify, deps=deps))
    g.add_node("low_confidence", partial(mark_low_confidence, deps=deps))
    g.add_node("refuse", partial(refuse, deps=deps))
    g.add_node("refuse_not_found", lambda s: {"refusal_reason": "not_found"})
    g.add_node("refuse_no_data", lambda s: {"refusal_reason": "no_data"})
    g.add_node("refuse_out_of_scope", lambda s: {"refusal_reason": "out_of_scope"})

    g.add_edge(START, "understand")
    g.add_conditional_edges("understand", route_after_understand,
                            {"refuse": "refuse_out_of_scope", "retrieve": "retrieve"})
    g.add_edge("retrieve", "rerank")
    g.add_edge("rerank", "data_lookup")
    g.add_conditional_edges("data_lookup", partial(route_after_lookup, deps=deps),
                            {"generate": "generate", "refuse_no_data": "refuse_no_data",
                             "refuse_not_found": "refuse_not_found"})
    for r in ("refuse_not_found", "refuse_no_data", "refuse_out_of_scope"):
        g.add_edge(r, "refuse")
    g.add_edge("generate", "verify")
    g.add_conditional_edges("verify", partial(route_after_verify, deps=deps),
                            {"done": END, "regenerate": "generate", "low_confidence": "low_confidence"})
    g.add_edge("low_confidence", END)
    g.add_edge("refuse", END)
    return g.compile()
