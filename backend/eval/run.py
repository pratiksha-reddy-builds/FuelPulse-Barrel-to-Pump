"""Run the golden set through one configuration and grade it.

    python -m eval.run --config default            # full system
    python -m eval.run --config baseline --limit 5 # quick check
Writes eval/reports/<config>.json (per-question rows + summary).
"""

import argparse
import json
import time
from concurrent.futures import ThreadPoolExecutor
from dataclasses import replace
from pathlib import Path

from eval.judge import judge
from eval.metrics import aggregate, number_accuracy, retrieval_metrics
from rag.ask import ask, default_deps
from rag.config import CONFIGS, DEFAULT
from rag.nodes.generate import format_data, format_documents
from rag.retrieval import load_chunks

HERE = Path(__file__).parent
REPORTS = HERE / "reports"


class CountingLLM:
    """Wraps a chat model to count calls and tokens."""

    def __init__(self, llm):
        self.llm, self.calls, self.tokens = llm, 0, 0

    def invoke(self, *args, **kwargs):
        out = self.llm.invoke(*args, **kwargs)
        self.calls += 1
        usage = getattr(out, "usage_metadata", None) or {}
        self.tokens += usage.get("input_tokens", 0) + usage.get("output_tokens", 0)
        return out


def load_golden(ids: list[str] | None = None, limit: int | None = None) -> list[dict]:
    rows = [json.loads(line) for line in (HERE / "golden.jsonl").read_text().splitlines() if line.strip()]
    if ids:
        rows = [r for r in rows if r["id"] in ids]
    return rows[:limit] if limit else rows


def given_passages(result, config, chunks_by_id) -> list[dict]:
    """Passages the generator saw: reranked ones above the threshold (all of them if reranking is off)."""
    keep = [r for r in result.retrieved if r["rerank"] is None or r["rerank"] >= config.relevance_threshold]
    return [chunks_by_id[r["id"]] for r in keep if r["id"] in chunks_by_id]


def run(config_name: str, ids=None, limit=None, judge_model: str | None = None, use_judge: bool = True,
        judge_workers: int = 5) -> dict:
    """Questions are answered one at a time (so latency is measured cleanly); grading runs in parallel."""
    from rag.llm import chat_model

    config = CONFIGS[config_name]
    base = default_deps(config)
    judge_llm = chat_model(judge_model or config.judge_model) if use_judge else None
    chunks_by_id = {c["id"]: c for c in load_chunks(config)[0]}
    rows, pending = [], []
    pool = ThreadPoolExecutor(max_workers=judge_workers)
    for g in load_golden(ids, limit):
        counter = CountingLLM(base.llm)
        t0 = time.perf_counter()
        try:
            r = ask(g["question"], config, deps=replace(base, llm=counter))
        except Exception as e:  # a crash is a result too; record it and move on
            rows.append({"id": g["id"], "type": g["type"], "question": g["question"], "error": repr(e)[:300],
                         "refused": False, "must_refuse": g["must_refuse"], "low_confidence": False,
                         "latency_ms": round((time.perf_counter() - t0) * 1000), "llm_calls": counter.calls,
                         "tokens": counter.tokens, "rerank_units": 0})
            print(f"  {g['id']:<4} ERROR {e!r:.120}")
            continue
        row = {
            "id": g["id"], "type": g["type"], "question": g["question"], "answer": r.answer,
            "refused": r.refused, "must_refuse": g["must_refuse"], "low_confidence": r.low_confidence,
            "retrieved": [x["source"] for x in r.retrieved], "rerank_scores": [x["rerank"] for x in r.retrieved],
            "intent": r.understanding.get("intent"), "latency_ms": r.latency_ms, "llm_calls": counter.calls,
            "tokens": counter.tokens, "rerank_units": int(any(s["step"] == "rerank" for s in r.trace) and config.use_rerank),
            "number_accuracy": None if r.refused else number_accuracy(r.answer, g["expected_numbers"]),
            **retrieval_metrics([x["source"] for x in r.retrieved], g["expected_sources"]),
        }
        if use_judge and not r.refused:
            passages = given_passages(r, config, chunks_by_id)
            sources = format_documents(passages) + "\n\n" + format_data(r.data)
            pending.append((row, pool.submit(judge, judge_llm, g["question"], g["reference_answer"], sources,
                                             r.answer, len(passages))))
        rows.append(row)
        status = "REFUSED" if r.refused else ("LOWCONF" if r.low_confidence else "answer ")
        print(f"  {g['id']:<4} {status} {r.latency_ms / 1000:5.1f}s  hit={row.get('hit@5', '-')}  num={row.get('number_accuracy')}")

    for row, future in pending:
        try:
            j = future.result()
        except Exception as e:
            print(f"  {row['id']:<4} judge ERROR {e!r:.120}")
            continue
        if "error" in j:
            print(f"  {row['id']:<4} judge unreadable")
            continue
        row["judge"] = j
        print(f"  {row['id']:<4} judged  faith={j['supported']}/{j['claims']}  rel={j['relevance']}  corr={j['correctness']}")
    pool.shutdown()
    report = {"config": config_name, "settings": {k: v for k, v in vars(config).items()},
              "judge_model": (judge_model or config.judge_model) if use_judge else None, "summary": aggregate(rows), "rows": rows}
    REPORTS.mkdir(exist_ok=True)
    (REPORTS / f"{config_name}.json").write_text(json.dumps(report, indent=2, default=str))
    return report


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--config", default="default", choices=sorted(CONFIGS))
    ap.add_argument("--ids", nargs="*", help="only these golden ids")
    ap.add_argument("--limit", type=int)
    ap.add_argument("--judge-model", default=None, help=f"default {DEFAULT.judge_model}")
    ap.add_argument("--no-judge", action="store_true", help="code metrics only (no LLM grading)")
    args = ap.parse_args()
    report = run(args.config, args.ids, args.limit, args.judge_model, use_judge=not args.no_judge)
    print(json.dumps(report["summary"], indent=2))


if __name__ == "__main__":
    main()
