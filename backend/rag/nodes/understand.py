import json
from datetime import date

from rag.prompts import UNDERSTAND

SNAPSHOT_DATE = "December 19, 2026"  # when the documents were retrieved; the app's "today"
from rag.state import AskState, Deps, Timer

INTENTS = {"explain", "data", "both", "out_of_scope"}
REGIONS = {"NUS", "R1X", "R1Y", "R1Z", "R20", "R30", "R40", "R50"}
FUELS = {"gasoline", "diesel"}


def _iso(value) -> str | None:
    try:
        return date.fromisoformat(str(value)[:10]).isoformat() if value else None
    except ValueError:
        return None


def parse_understanding(raw: str, question: str, data_end: date) -> dict:
    """Validate the LLM's JSON; anything malformed falls back to safe defaults (explain, search the question)."""
    try:
        u = json.loads(raw.strip().removeprefix("```json").removesuffix("```"))
        if not isinstance(u, dict):
            raise ValueError
    except (ValueError, json.JSONDecodeError):
        u = {"reason": "unreadable router output; defaulted to explain"}
    out = {
        "intent": u.get("intent") if u.get("intent") in INTENTS else "explain",
        "regions": [r for r in u.get("regions") or [] if r in REGIONS],
        "fuels": [f for f in u.get("fuels") or [] if f in FUELS],
        "date_from": _iso(u.get("date_from")),
        "date_to": _iso(u.get("date_to")),
        "wants_breakdown": bool(u.get("wants_breakdown")),
        "queries": [q for q in u.get("queries") or [] if isinstance(q, str) and q.strip()][:3] or [question],
        "reason": str(u.get("reason") or ""),
    }
    # Guard in code as well as in the prompt: nothing after the snapshot can be answered.
    if out["date_from"] and date.fromisoformat(out["date_from"]) > data_end:
        out["intent"], out["reason"] = "out_of_scope", f"asks about dates after the data ends ({data_end})"
    return out


def understand(state: AskState, deps: Deps) -> dict:
    t = Timer("understand")
    start, end = deps.coverage
    prompt = UNDERSTAND.format(question=state["question"], data_start=start, data_end=end, today=SNAPSHOT_DATE)
    raw = deps.llm.invoke([("user", prompt)], response_format={"type": "json_object"}).content
    u = parse_understanding(raw, state["question"], end)
    summary = f"intent={u['intent']}; regions={u['regions'] or '-'}; fuels={u['fuels'] or '-'}; " \
              f"dates={u['date_from'] or '-'}..{u['date_to'] or '-'}"
    return {"understanding": u, "retries": 0, "trace": t.entry(summary, queries=u["queries"], reason=u["reason"])}
