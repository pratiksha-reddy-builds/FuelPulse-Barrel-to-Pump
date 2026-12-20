"""Graph routing tests with a fake LLM, BM25-only retrieval over the real chunks, and fake data. No network."""

import json
from dataclasses import replace
from datetime import date
from types import SimpleNamespace

from rag.ask import ask
from rag.config import DEFAULT
from rag.nodes.understand import parse_understanding
from rag.nodes.verify import uncited_sentences, unsupported_numbers
from rag.state import Deps

COVERAGE = (date(2021, 1, 4), date(2026, 12, 7))
AS_OF = "As of: documents retrieved December 19, 2026; price data through December 7, 2026."
GOOD = f"Diesel rose because distillate inventories were low [1].\n\n{AS_OF}"
UNCITED = f"Diesel rose because inventories were low.\n\n{AS_OF}"
VERIFIED = json.dumps({"claims_checked": 1, "unsupported": []})


def understanding(intent="explain", **kw):
    base = {"intent": intent, "regions": [], "fuels": ["diesel"], "date_from": None, "date_to": None,
            "wants_breakdown": False, "queries": ["diesel prices distillate inventories"], "reason": "test"}
    return json.dumps({**base, **kw})


class FakeLLM:
    """Replies by call type (understand / generate / verify), in order; records every call."""

    def __init__(self, understand, generate=(), verify=()):
        self.replies = {"understand": [understand], "generate": list(generate), "verify": list(verify)}
        self.calls = []

    def invoke(self, messages, **kwargs):
        text = messages[-1][1]
        kind = "understand" if "You route questions" in text else "verify" if "Check an answer" in text else "generate"
        self.calls.append(kind)
        return SimpleNamespace(content=self.replies[kind].pop(0))


class FakeReranker:
    def __init__(self, score):
        self.inference = SimpleNamespace(rerank=lambda model, query, documents, top_n, return_documents: SimpleNamespace(
            data=[SimpleNamespace(index=i, score=score) for i in range(min(top_n, len(documents)))]))


def deps(llm, data=(), rerank_score=None, **config):
    return Deps(config=replace(DEFAULT, **config), llm=llm, data_lookup=lambda u: list(data), coverage=COVERAGE,
                rerank_client=FakeReranker(rerank_score) if rerank_score is not None else None)


def test_out_of_scope_refuses_without_retrieval():
    llm = FakeLLM(understanding("out_of_scope"))
    r = ask("What will gas cost next summer?", deps=deps(llm))
    assert r.refused and "forecast" in r.answer and r.suggestions
    assert llm.calls == ["understand"]
    assert [s["step"] for s in r.trace] == ["understand", "refuse"]


def test_dates_after_snapshot_are_out_of_scope_even_if_llm_says_data():
    llm = FakeLLM(understanding("data", date_from="2027-03-01"))
    r = ask("Diesel prices in March 2027?", deps=deps(llm))
    assert r.refused and r.understanding["intent"] == "out_of_scope"


def test_low_rerank_score_refuses_not_found():
    llm = FakeLLM(understanding("explain"))
    r = ask("Why is diesel expensive?", deps=deps(llm, rerank_score=0.01))
    assert r.refused and "None of the documents matched" in r.answer
    assert "generate" not in llm.calls


def test_data_question_without_data_refuses():
    llm = FakeLLM(understanding("data"))
    r = ask("Diesel price in the Rockies?", deps=deps(llm, data=[]))
    assert r.refused and "doesn't cover that period" in r.answer


def test_answer_passes_verification_first_time():
    llm = FakeLLM(understanding("explain"), generate=[GOOD], verify=[VERIFIED])
    r = ask("Why did diesel rise?", deps=deps(llm, rerank_score=0.9))
    assert not r.refused and not r.low_confidence
    assert llm.calls == ["understand", "generate", "verify"]
    assert [c.id for c in r.citations] == ["1"] and r.citations[0].kind == "document"


def test_regenerates_once_then_passes():
    llm = FakeLLM(understanding("explain"), generate=[UNCITED, GOOD], verify=[VERIFIED, VERIFIED])
    r = ask("Why did diesel rise?", deps=deps(llm, rerank_score=0.9))
    assert not r.low_confidence and r.answer == GOOD
    assert [s["step"] for s in r.trace][-3:] == ["verify", "regenerate", "verify"]


def test_fails_twice_then_low_confidence():
    llm = FakeLLM(understanding("explain"), generate=[UNCITED, UNCITED], verify=[VERIFIED, VERIFIED])
    r = ask("Why did diesel rise?", deps=deps(llm, rerank_score=0.9))
    assert r.low_confidence and not r.refused
    assert llm.calls.count("generate") == 2  # one rewrite only


def test_llm_flagged_claim_is_advisory_only():
    flagged = json.dumps({"claims_checked": 1, "unsupported": [{"claim": "x", "added": "a cause"}]})
    llm = FakeLLM(understanding("explain"), generate=[GOOD], verify=[flagged])
    r = ask("Why did diesel rise?", deps=deps(llm, rerank_score=0.9))
    assert not r.low_confidence and llm.calls.count("generate") == 1  # no rewrite on an LLM-only flag
    assert r.claim_notes and "a cause" in r.claim_notes[0]


def test_data_question_cites_data_block():
    block = {"id": "D1", "text": "New England, on-highway diesel: $5.283/gal in the week of April 4, 2022; $6.030/gal later."}
    answer = f"New England diesel rose from $5.28 to $6.03 a gallon [D1]. The sources don't explain the change.\n\n{AS_OF}"
    llm = FakeLLM(understanding("data", regions=["R1X"]), generate=[answer], verify=[VERIFIED])
    r = ask("How much did New England diesel change in spring 2022?", deps=deps(llm, data=[block], rerank_score=0.01))
    assert not r.refused and not r.low_confidence
    assert [c.id for c in r.citations] == ["D1"]


def test_verification_off_skips_llm_check():
    llm = FakeLLM(understanding("explain"), generate=[UNCITED])
    r = ask("Why did diesel rise?", deps=deps(llm, rerank_score=0.9, verify=False))
    assert not r.low_confidence and "verify" not in llm.calls


def test_malformed_understanding_falls_back_to_explain():
    u = parse_understanding("not json at all", "Why is diesel expensive?", COVERAGE[1])
    assert u["intent"] == "explain" and u["queries"] == ["Why is diesel expensive?"]
    u = parse_understanding(json.dumps({"intent": "weird", "regions": ["XX", "R1X"], "fuels": ["jet"]}), "q", COVERAGE[1])
    assert u["intent"] == "explain" and u["regions"] == ["R1X"] and u["fuels"] == []


def test_number_check_allows_rounding_but_not_new_numbers():
    sources = "[D1] price $6.431/gal, up 14.1% from $5.283"
    assert unsupported_numbers("It hit $6.43 [D1], up 14% [D1].", sources, "q") == []
    assert unsupported_numbers("It hit $6.50 [D1].", sources, "q") == ["6.50"]
    assert unsupported_numbers(f"It hit $6.43 [D1]. {AS_OF}", sources, "q") == []  # "As of" dates are exempt


def test_citation_check_exemptions():
    text = f"Prices rose [1]. Then they fell. The sources don't say why. {AS_OF}"
    assert uncited_sentences(text) == ["Then they fell."]


def test_all_regions_block_ranks_regions():
    from rag.data_tools import lookup
    blocks = lookup({"regions": [], "fuels": ["diesel"], "date_from": "2026-12-07", "date_to": "2026-12-07"})
    ranked = next(b["text"] for b in blocks if b["text"].startswith("All regions"))
    assert "December 7, 2026" in ranked and ranked.index("West Coast $6.258") < ranked.index("Gulf Coast $4.943")
