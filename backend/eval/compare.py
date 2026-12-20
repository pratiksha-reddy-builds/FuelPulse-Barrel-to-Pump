"""Ablation table across eval/reports/*.json; writes eval/reports/summary.md.

    python -m eval.compare
"""

import json
from pathlib import Path

REPORTS = Path(__file__).parent / "reports"
ORDER = ["baseline", "hybrid", "hybrid-rerank", "default", "chunks-200", "chunks-600",
         "model-gemini-2.5-flash-lite", "model-gpt-4.1-mini", "model-llama-3.3-70b"]
TARGETS = {"faithfulness": 0.95, "answer_relevance": 0.90, "refusal_accuracy": 1.0, "number_accuracy": 1.0,
           "hit@5": 0.90}
COLUMNS = [("hit@5", "Hit@5"), ("mrr", "MRR"), ("context_precision", "Ctx prec."), ("faithfulness", "Faithful."),
           ("answer_relevance", "Relevance"), ("correctness", "Correct (1-5)"), ("citation_accuracy", "Citations"),
           ("refusal_accuracy", "Refusals"), ("number_accuracy", "Numbers"), ("latency_p50_s", "p50 s"),
           ("latency_p95_s", "p95 s"), ("llm_calls_mean", "LLM calls")]


def fmt(key, v):
    if v is None:
        return "–"
    if key in ("latency_p50_s", "latency_p95_s", "llm_calls_mean", "correctness"):
        return f"{v:.2f}" if key != "llm_calls_mean" else f"{v:.1f}"
    if key == "mrr":
        return f"{v:.2f}"
    mark = " ✓" if key in TARGETS and v >= TARGETS[key] else ""
    return f"{v:.0%}{mark}"


def main() -> None:
    reports = {p.stem: json.loads(p.read_text()) for p in REPORTS.glob("*.json") if "_smoke" not in p.stem}
    names = [n for n in ORDER if n in reports] + sorted(n for n in reports if n not in ORDER)
    lines = ["# Ask FuelPulse — evaluation summary", "",
             f"Golden set: {next(iter(reports.values()))['summary']['questions'] if reports else 0} questions. "
             "✓ = meets target (faithfulness ≥ 95%, relevance ≥ 90%, refusals 100%, numbers 100%, hit@5 ≥ 90%; "
             "p95 latency target < 8 s).", "",
             "| Run | " + " | ".join(label for _, label in COLUMNS) + " |",
             "|---|" + "---|" * len(COLUMNS)]
    for n in names:
        s = reports[n]["summary"]
        lines.append(f"| {n} | " + " | ".join(fmt(k, s.get(k)) for k, _ in COLUMNS) + " |")
    lines += ["", "Low-confidence answers, false refusals and missed refusals per run:", ""]
    for n in names:
        s = reports[n]["summary"]
        lines.append(f"- **{n}**: {s['low_confidence']} low-confidence, {s['false_refusals']} false refusals, "
                     f"{s['missed_refusals']} missed refusals, {s['tokens_total']:,} LLM tokens, {s['rerank_units']} rerank units")
    out = "\n".join(lines) + "\n"
    (REPORTS / "summary.md").write_text(out)
    print(out)


if __name__ == "__main__":
    main()
