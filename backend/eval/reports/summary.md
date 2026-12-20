# Ask FuelPulse — evaluation summary

Golden set: 35 questions. ✓ = meets target (faithfulness ≥ 95%, relevance ≥ 90%, refusals 100%, numbers 100%, hit@5 ≥ 90%; p95 latency target < 8 s).

| Run | Hit@5 | MRR | Ctx prec. | Faithful. | Relevance | Correct (1-5) | Citations | Refusals | Numbers | p50 s | p95 s | LLM calls |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| baseline | 77% | 0.74 | – | – | – | – | – | 89% | 36% | 4.16 | 5.29 | 1.7 |
| default | 96% ✓ | 0.89 | 66% | 95% | 93% ✓ | 4.28 | 87% | 97% | 85% | 6.46 | 13.92 | 3.2 |
| default_v2_full | 96% ✓ | 0.89 | 67% | 96% ✓ | 90% ✓ | 4.10 | 91% | 97% | 65% | 6.98 | 17.40 | 3.5 |

Low-confidence answers, false refusals and missed refusals per run:

- **baseline**: 0 low-confidence, 4 false refusals, 0 missed refusals, 73,582 LLM tokens, 0 rerank units
- **default**: 6 low-confidence, 1 false refusals, 0 missed refusals, 162,025 LLM tokens, 29 rerank units
- **default_v2_full**: 9 low-confidence, 1 false refusals, 0 missed refusals, 178,728 LLM tokens, 29 rerank units
