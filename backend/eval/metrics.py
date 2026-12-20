"""Evaluation metrics. Deterministic ones are computed in code; judged ones come from eval.judge.

Definitions (also used in the report):
- hit@5: any expected source is among the reranked passages.
- MRR: 1 / rank of the first passage from an expected source (0 if none).
- context recall: share of expected sources found among the reranked passages.
- context precision: share of reranked passages the judge marks relevant.
- faithfulness: supported claims / all claims, pooled over answered questions.
- answer relevance: share of in-scope questions scoring 4-5 of 5 (a wrong refusal scores 1).
- correctness: mean judge score 1-5 against the reference answer.
- citation accuracy: share of citations whose cited source supports the sentence.
- refusal accuracy: refused exactly when the golden set says it must.
- number accuracy: share of expected numbers that appear in the answer (to the precision written).
"""

import re
from statistics import mean, median

_NUMBER = re.compile(r"(?<![\w.])\d[\d,]*(?:\.\d+)?")
_CITATION = re.compile(r"\[(D?\d+)\]")


def retrieval_metrics(retrieved_sources: list[str], expected: list[str]) -> dict:
    if not expected:
        return {}
    first = next((i for i, s in enumerate(retrieved_sources, start=1) if s in expected), None)
    found = {s for s in retrieved_sources if s in expected}
    return {"hit@5": float(first is not None and first <= 5), "mrr": 1.0 / first if first else 0.0,
            "context_recall": len(found) / len(set(expected))}


def number_accuracy(answer: str, expected: list[float]) -> float | None:
    """An expected number counts if the answer states it to any precision that rounds correctly."""
    if not expected:
        return None
    stated = [n.replace(",", "") for n in _NUMBER.findall(_CITATION.sub(" ", answer))]
    def found(x: float) -> bool:
        for n in stated:
            decimals = len(n.split(".")[1]) if "." in n else 0
            if decimals >= 2 and abs(round(x, decimals) - float(n)) < 1e-9:
                return True
        return False
    return sum(found(x) for x in expected) / len(expected)


def percentile(values: list[float], p: float) -> float:
    s = sorted(values)
    k = (len(s) - 1) * p
    lo, hi = int(k), min(int(k) + 1, len(s) - 1)
    return s[lo] + (s[hi] - s[lo]) * (k - lo)


def aggregate(rows: list[dict]) -> dict:
    """Summary over per-question rows produced by eval.run."""
    answered = [r for r in rows if not r["refused"]]
    in_scope = [r for r in rows if not r["must_refuse"]]
    claims = sum(r["judge"]["claims"] for r in answered if r.get("judge"))
    supported = sum(r["judge"]["supported"] for r in answered if r.get("judge"))
    cites = sum(r["judge"]["citations"] for r in answered if r.get("judge"))
    cites_ok = sum(r["judge"]["citations_correct"] for r in answered if r.get("judge"))
    def avg(key, pool):
        vals = [r[key] for r in pool if r.get(key) is not None]
        return round(mean(vals), 3) if vals else None
    def judged(key, pool):
        vals = [r["judge"][key] for r in pool if r.get("judge") and r["judge"].get(key) is not None]
        return round(mean(vals), 3) if vals else None
    judged_any = any(r.get("judge") for r in rows)  # runs with --no-judge report judge metrics as None
    relevance = [r["judge"]["relevance"] if r.get("judge") else 1 for r in in_scope] if judged_any else []
    latencies = [r["latency_ms"] / 1000 for r in rows]
    return {
        "questions": len(rows),
        "hit@5": avg("hit@5", rows), "mrr": avg("mrr", rows), "context_recall": avg("context_recall", rows),
        "context_precision": judged("context_precision", answered),
        "faithfulness": round(supported / claims, 3) if claims else None,
        "answer_relevance": round(sum(s >= 4 for s in relevance) / len(relevance), 3) if relevance else None,
        "correctness": judged("correctness", answered),
        "citation_accuracy": round(cites_ok / cites, 3) if cites else None,
        "refusal_accuracy": round(mean(r["refused"] == r["must_refuse"] for r in rows), 3),
        "false_refusals": sum(r["refused"] and not r["must_refuse"] for r in rows),
        "missed_refusals": sum(r["must_refuse"] and not r["refused"] for r in rows),
        "number_accuracy": avg("number_accuracy", rows),
        "low_confidence": sum(r["low_confidence"] for r in rows),
        "latency_p50_s": round(median(latencies), 2), "latency_p95_s": round(percentile(latencies, 0.95), 2),
        "llm_calls_mean": round(mean(r["llm_calls"] for r in rows), 2),
        "tokens_total": sum(r["tokens"] for r in rows),
        "rerank_units": sum(r["rerank_units"] for r in rows),
    }
