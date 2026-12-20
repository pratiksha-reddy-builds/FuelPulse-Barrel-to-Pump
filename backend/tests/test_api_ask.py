"""The /api/ask endpoint in mock mode: no network, no keys."""

import json

from fastapi.testclient import TestClient

import main


def events(body: str) -> list[tuple[str, dict]]:
    out = []
    for block in body.strip().split("\n\n"):
        lines = dict(line.split(": ", 1) for line in block.splitlines())
        out.append((lines["event"], json.loads(lines["data"])))
    return out


def test_mock_stream_sends_steps_then_answer(monkeypatch):
    monkeypatch.setenv("ASK_MOCK", "1")
    monkeypatch.setattr(main.time, "sleep", lambda s: None)
    r = TestClient(main.app).post("/api/ask", json={"question": "Why did diesel go above $6 in 2022?"})
    assert r.status_code == 200 and r.headers["content-type"].startswith("text/event-stream")
    ev = events(r.text)
    kinds = [k for k, _ in ev]
    assert kinds[-1] == "answer" and set(kinds[:-1]) == {"step", "draft"}
    assert kinds.index("draft") < len(kinds) - 1  # the draft arrives before the verified answer
    answer = ev[-1][1]
    assert answer["mock"] and answer["citations"] and "[1]" in answer["answer"]


def test_mock_refusal_question(monkeypatch):
    monkeypatch.setenv("ASK_MOCK", "1")
    monkeypatch.setattr(main.time, "sleep", lambda s: None)
    ev = events(TestClient(main.app).post("/api/ask", json={"question": "What will gas prices be next summer?"}).text)
    assert ev[-1][1]["refused"] and ev[-1][1]["suggestions"]


def test_rejects_empty_question():
    assert TestClient(main.app).post("/api/ask", json={"question": ""}).status_code == 422
