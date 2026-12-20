"""LLM judge, on a different model from the generator to avoid self-grading. One call per answered question."""

import json
import re

JUDGE_PROMPT = """You are grading an answer from a question-answering assistant about U.S. fuel prices.
Be strict and literal. Use only the sources below; ignore your own knowledge.

Question: {question}

Reference answer (written by a person; use it only for "correctness"):
{reference}

Sources given to the assistant (documents [1]..[n] and data [D1]..):
{sources}

Assistant's answer:
{answer}

Grade:
1. Split the answer into factual claims (skip the closing "As of" line). For each claim: is it
   supported by the sources above ("supported")? For each citation it carries, does that cited
   source support it ("citation_correct": true only if every citation on the claim supports it)?
   Simple arithmetic or date spans worked out exactly from the sources (a difference, a percentage,
   "about six months" between two dates given) count as supported.
2. "relevance" 1-5: does the answer address the question that was asked? (5 = fully, directly;
   1 = off-topic or does not answer). A correct "the sources don't say" for an unanswerable part is fine.
3. "correctness" 1-5: agreement with the reference answer's key facts. If the question has a false
   premise, 5 requires correcting it.
4. "passages_relevant": for each document source [1]..[n] in order, true if it is relevant to the question.

Return JSON only:
{{"claims": [{{"claim": "...", "supported": true, "citation_correct": true}}],
  "relevance": 5, "relevance_reason": "...", "correctness": 5, "correctness_reason": "...",
  "passages_relevant": [true, false]}}"""


def _parse(raw: str) -> dict:
    m = re.search(r"\{.*\}", raw, re.S)
    return json.loads(m.group(0) if m else raw)


def judge(llm, question: str, reference: str, sources: str, answer: str, n_passages: int) -> dict:
    raw = llm.invoke([("user", JUDGE_PROMPT.format(question=question, reference=reference, sources=sources,
                                                    answer=answer))]).content
    try:
        out = _parse(raw)
    except (ValueError, json.JSONDecodeError):
        return {"error": "unreadable judge output", "raw": raw[:500]}
    claims = [c for c in out.get("claims") or [] if isinstance(c, dict)]
    flags = [bool(x) for x in (out.get("passages_relevant") or [])][:n_passages]
    return {
        "claims": len(claims),
        "supported": sum(bool(c.get("supported")) for c in claims),
        "citations": len(claims),
        "citations_correct": sum(bool(c.get("citation_correct")) for c in claims),
        "unsupported_claims": [c.get("claim", "") for c in claims if not c.get("supported")],
        "relevance": int(out.get("relevance") or 1),
        "relevance_reason": out.get("relevance_reason", ""),
        "correctness": int(out.get("correctness") or 1),
        "correctness_reason": out.get("correctness_reason", ""),
        "context_precision": (sum(flags) / len(flags)) if flags else None,
    }
