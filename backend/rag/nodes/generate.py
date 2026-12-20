import re

from rag.nodes.retrieve import relevant_passages
from rag.prompts import GENERATE_SYSTEM, GENERATE_USER, INTENT_RULES, REGENERATE_FEEDBACK
from rag.state import AskState, Deps, Timer

REFUSAL = "I couldn't find this in the EIA documents and price data FuelPulse uses."
REFUSAL_REASONS = {
    "out_of_scope": "Ask FuelPulse covers how U.S. fuel prices work and what regional weekly prices did from "
                    "{start} to {end}. It doesn't forecast prices or cover specific stations, cities or companies.",
    "not_found": "None of the documents matched the question closely enough to answer it reliably.",
    "no_data": "FuelPulse's weekly price data doesn't cover that period or region.",
}
SUGGESTIONS = {
    "diesel": ["Why did diesel prices rise above $6 in 2022?", "What goes into the price of diesel?"],
    "gasoline": ["Why does California pay more for gasoline?", "Why do gasoline prices change with the seasons?"],
    None: ["Why does New England pay more for fuel than the Gulf Coast?", "What makes up the price of a gallon of gasoline?"],
}


def format_documents(passages: list[dict]) -> str:
    out = []
    for i, p in enumerate(passages, start=1):
        body = p["text"].split("\n\n", 1)[-1]
        out.append(f"[{i}] {p['title']} — {p['section']} ({p.get('published') or 'undated'}; {p['publisher']})\n{body}")
    return "\n\n".join(out) or "(none)"


def format_data(blocks: list[dict]) -> str:
    return "\n".join(f"[{b['id']}] {b['text']}" for b in blocks) or "(none)"


def generate(state: AskState, deps: Deps) -> dict:
    t = Timer("generate" if not state.get("problems") else "regenerate")
    passages = relevant_passages(state, deps)
    feedback = ""
    if state.get("problems"):
        feedback = REGENERATE_FEEDBACK.format(problems="\n".join(f"- {p}" for p in state["problems"]),
                                              answer=state["answer"])
    messages = [
        ("system", GENERATE_SYSTEM.format(data_end=f"{deps.coverage[1]:%B %-d, %Y}",
                                          intent_rule=INTENT_RULES.get(state["understanding"]["intent"], ""))),
        ("user", GENERATE_USER.format(question=state["question"], documents=format_documents(passages),
                                      data=format_data(state.get("data") or []), feedback=feedback)),
    ]
    answer = deps.llm.invoke(messages).content.strip()
    answer = re.sub(r"\s*\bAs of:", "\n\nAs of:", answer, count=1)  # keep the "As of" line on its own line
    return {"answer": answer, "passages": passages,
            "retries": state.get("retries", 0) + (1 if state.get("problems") else 0),
            "trace": t.entry(f"{len(answer.split())} words from {len(passages)} passages, {len(state.get('data') or [])} data blocks")}


def refuse(state: AskState, deps: Deps) -> dict:
    t = Timer("refuse")
    u = state.get("understanding") or {}
    reason = state.get("refusal_reason") or "not_found"
    fuel = (u.get("fuels") or [None])[0]
    start, end = deps.coverage
    detail = REFUSAL_REASONS[reason].format(start=f"{start:%B %Y}", end=f"{end:%B %-d, %Y}")
    return {"answer": f"{REFUSAL} {detail}", "refused": True, "suggestions": SUGGESTIONS.get(fuel, SUGGESTIONS[None]),
            "trace": t.entry(f"refused: {reason}")}
