import json
import re

from rag.nodes.generate import format_data, format_documents
from rag.prompts import VERIFY
from rag.state import AskState, Deps, Timer

_CITATION = re.compile(r"\[(D?\d+)\]")
_NUMBER = re.compile(r"(?<![\w.])\d[\d,]*(?:\.\d+)?")


def _numbers(text: str) -> list[str]:
    return [n.replace(",", "") for n in _NUMBER.findall(_CITATION.sub(" ", text))]


def unsupported_numbers(answer: str, sources: str, question: str) -> list[str]:
    """Numbers in the answer that appear in no source, allowing rounding (6.431 → 6.43 or 6.4)."""
    body = _AS_OF.sub("", answer)
    known = [float(n) for n in _numbers(sources + "\n" + question)]
    missing = []
    for n in _numbers(body):
        value, decimals = float(n), len(n.split(".")[1]) if "." in n else 0
        if not any(abs(round(k, decimals) - value) < 1e-9 or abs(k - value) < 1e-9 for k in known):
            missing.append(n)
    return missing


_AS_OF = re.compile(r"\bAs of:.*$", re.S)  # the closing "As of" line (always last; may share a line)
_GAP = re.compile(r"The sources (don't|do not)\b", re.I)
_SENTENCE_END = re.compile(r"(?<=[.!?])\s+(?=[A-Z])")


def uncited_sentences(answer: str) -> list[str]:
    """Sentences with no [n] or [Dn] marker. Exempt: the 'As of' line and the 'The sources don't…' sentence."""
    body = " ".join(line.strip() for line in _AS_OF.sub("", answer).splitlines() if line.strip())
    sentences = [s.strip() for s in _SENTENCE_END.split(body) if s.strip()]
    return [s for s in sentences if not _CITATION.search(s) and not _GAP.match(s)]


def citation_problems(answer: str, n_passages: int, data_ids: set[str]) -> list[str]:
    cited = set(_CITATION.findall(answer))
    valid = {str(i) for i in range(1, n_passages + 1)} | data_ids
    problems = [f"cites [{c}], which is not one of the sources" for c in sorted(cited - valid)]
    if not cited:
        problems.append("the answer cites no sources")
    problems += [f"sentence has no citation: \"{s[:80]}\"" for s in uncited_sentences(answer)]
    return problems


def llm_claim_check(answer: str, sources: str, deps: Deps) -> tuple[int, list[dict], str | None]:
    """(claims checked, unsupported claims, error). Only unsupported claims are returned, to keep output short."""
    raw = deps.llm.invoke([("user", VERIFY.format(sources=sources, answer=answer))],
                          response_format={"type": "json_object"}).content
    try:
        out = json.loads(raw.strip().removeprefix("```json").removesuffix("```"))
        unsupported = [c for c in out.get("unsupported") or [] if isinstance(c, dict)]
        return int(out.get("claims_checked") or 0), unsupported, None
    except (ValueError, TypeError, AttributeError):
        return 0, [], "verifier output was unreadable"


def verify(state: AskState, deps: Deps) -> dict:
    t = Timer("verify")
    if not deps.config.verify:
        return {"problems": [], "trace": t.entry("skipped (verification off)")}
    passages, data = state.get("passages") or [], state.get("data") or []
    sources = format_documents(passages) + "\n\n" + format_data(data)
    answer = state["answer"]

    problems = citation_problems(answer, len(passages), {b["id"] for b in data})
    problems += [f"the number {n} does not appear in any source" for n in unsupported_numbers(answer, sources, state["question"])]
    # The LLM claim check is advisory: in evaluation, 8 of 9 low-confidence answers were judged fully faithful
    # by a stronger model, so blocking on this check cost rewrites for little gain. Only the exact code
    # checks (citations, numbers) trigger a rewrite.
    checked, unsupported, error = llm_claim_check(answer, sources, deps)
    notes = [f"unsupported claim: \"{c.get('claim', '')}\" (adds: {c.get('added') or c.get('reason') or 'not in cited source'})" for c in unsupported]
    if error:
        notes.append(error)

    summary = f"{max(checked - len(unsupported), 0)}/{checked} claims supported (advisory); {len(problems)} code problem(s)"
    return {"problems": problems, "claim_notes": notes, "trace": t.entry(summary, problems=problems, notes=notes)}


def mark_low_confidence(state: AskState, deps: Deps) -> dict:
    t = Timer("low_confidence")
    return {"low_confidence": True, "trace": t.entry("still failing after one rewrite; returned with a low-confidence label")}
