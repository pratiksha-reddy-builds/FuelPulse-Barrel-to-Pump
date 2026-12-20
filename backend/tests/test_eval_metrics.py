"""Offline tests for evaluation metrics and the golden set."""

import json
from pathlib import Path

from eval.metrics import aggregate, number_accuracy, percentile, retrieval_metrics
from rag.config import DOCS_DIR

GOLDEN = Path(__file__).parents[1] / "eval" / "golden.jsonl"


def test_retrieval_metrics():
    m = retrieval_metrics(["a.md", "b.md", "c.md"], ["b.md", "z.md"])
    assert m == {"hit@5": 1.0, "mrr": 0.5, "context_recall": 0.5}
    assert retrieval_metrics(["a.md"], ["z.md"])["mrr"] == 0.0
    assert retrieval_metrics(["a.md"], []) == {}


def test_number_accuracy_rounding():
    assert number_accuracy("It reached $6.43 [D1].", [6.431]) == 1.0
    assert number_accuracy("It reached $6.431 [D1].", [6.431]) == 1.0
    assert number_accuracy("It reached about $6 [D1].", [6.431]) == 0.0  # too coarse to check
    assert number_accuracy("From $3.28 to $5.01 [D1].", [3.281, 5.006]) == 1.0
    assert number_accuracy("No numbers.", []) is None


def test_percentile():
    assert percentile([1, 2, 3, 4], 0.5) == 2.5 and percentile([5], 0.95) == 5


def test_aggregate_counts_false_refusal_as_irrelevant():
    rows = [
        {"refused": False, "must_refuse": False, "low_confidence": False, "latency_ms": 5000, "llm_calls": 3,
         "tokens": 100, "rerank_units": 1, "hit@5": 1.0, "number_accuracy": None,
         "judge": {"claims": 4, "supported": 4, "citations": 4, "citations_correct": 3, "relevance": 5,
                   "correctness": 4, "context_precision": 0.8}},
        {"refused": True, "must_refuse": False, "low_confidence": False, "latency_ms": 2000, "llm_calls": 1,
         "tokens": 50, "rerank_units": 1, "hit@5": 0.0, "number_accuracy": None},
        {"refused": True, "must_refuse": True, "low_confidence": False, "latency_ms": 1000, "llm_calls": 1,
         "tokens": 50, "rerank_units": 0, "number_accuracy": None},
    ]
    s = aggregate(rows)
    assert s["faithfulness"] == 1.0 and s["citation_accuracy"] == 0.75
    assert s["answer_relevance"] == 0.5  # the false refusal counts as relevance 1
    assert s["refusal_accuracy"] == round(2 / 3, 3) and s["false_refusals"] == 1


def test_golden_set_is_well_formed():
    rows = [json.loads(line) for line in GOLDEN.read_text().splitlines()]
    assert len(rows) >= 30 and len({r["id"] for r in rows}) == len(rows)
    for r in rows:
        assert all((DOCS_DIR / s).exists() for s in r["expected_sources"]), r["id"]
        assert r["must_refuse"] == (r["type"] == "out_of_scope"), r["id"]
        if r["type"] in ("data", "hybrid"):
            assert r["expected_numbers"], r["id"]
