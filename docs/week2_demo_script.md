# Week 2 demo video: Ask FuelPulse (≤ 5 minutes)

The brief asks for: a walkthrough, what you built, how you used AI coding tools, and a live demo.
Target 4:30 so there's slack. Times are cumulative. Narration is a guide; say it your own way.

## Before you record

- **Backend.** For the live demo use real answers (about half a cent each):
  `cd backend && .venv/bin/uvicorn main:app --reload --port 8000`.
  For a no-risk recording use demo mode instead (`ASK_MOCK=1` in front): it replays the 5
  suggested-question answers exactly, so stick to those questions.
- **Frontend.** `cd frontend && npm run dev`, open http://localhost:5173 on the **Overview** page.
- **Tabs ready:** the app, `backend/eval/reports/summary.md` (or the evaluation table in the project
  document), and `docs/week2_build_log.md`.
- Ask each live question once before recording, so the first-call startup (~1 s) is out of the way.
- Browser zoom 110–125% so text is readable; close other tabs and notifications.

---

## 0:00 – 0:30 · The problem

**Show:** FuelPulse Overview page, then **Market Explorer** with grade **diesel**, New England selected,
and the date range set to 2022 (set this up before recording).

> "This is FuelPulse, the fuel-price dashboard I built in Week 1 on public EIA data. It shows *what*
> prices did: here diesel in New England jumped above six dollars in 2022. But if you're new to the
> industry, the chart can't tell you *why*. That's what I built this week: Ask FuelPulse, a RAG
> assistant that answers from EIA's own analysis, inside the app."

## 0:30 – 1:20 · What I built

**Show:** the project document, section 4.2 table (or the Field Guide's "The two flows").

> "It reads 31 documents: EIA explainers, sixteen EIA market analyses from 2021 to 2026, and
> methodology pages, about eighteen thousand words. I chunk them on their own headings, embed them
> through OpenRouter and store them in Pinecone.
> Each question runs through a LangGraph flow: understand the question, hybrid search (meaning plus
> keywords), a Pinecone reranker that keeps the best five, a lookup into FuelPulse's weekly price data
> for exact numbers, then the answer, which is checked in code: every sentence needs a citation and
> every number must appear in a source. About three LLM calls per question."

## 1:20 – 3:00 · Live demo

**Click "Ask FuelPulse"** in the header. Point at the suggested questions.

1. **Click "Why did diesel prices go above $6 in 2022?"**
   > "You can watch each step as it happens: understanding, searching, ranking, looking up prices,
   > writing, then checking every sentence against its source."

   When the answer lands, **click a [1] citation** to open the passage, then a **[D] citation**.
   > "Every sentence is cited. Blue ones are EIA documents, and this links to the original article.
   > Green ones are FuelPulse's own weekly data, so the numbers come from code, not the model's memory."

2. **Click "Which region had the most expensive diesel in the week of December 7, 2026?"**
   > "A pure data question: the West Coast at $6.258, straight from the weekly data."

3. **Type "What will gas prices be next summer?"**
   > "And the part I designed first: it says when it can't answer. No forecasts, no station prices,
   > nothing after the data ends. It suggests questions it *can* answer instead of guessing."

4. **Open "How I answered"** on one answer.
   > "Every answer shows its working: each step, how long it took, and what the checks found."

## 3:00 – 4:00 · Evaluation and what I learned

**Show:** the evaluation table.

> "I evaluated it on 35 questions I wrote, with known sources and answers, including questions it must
> refuse and trick questions with false premises. A different model, Claude Haiku, grades every answer.
> Compared with a simple RAG baseline, finding the right document went from 77 to 96 percent and number
> accuracy from 36 to 85. Faithfulness is 94.6 percent and relevance 93, against targets of 95 and 90."

**Show:** the build log or the iterations table.

> "The evaluation also found real problems. The question router was refusing a quarter of answerable
> questions: it didn't know today's date, so it thought 2026 was the future. Fixing that took false
> refusals from nine to one. And my own safety check was raising false alarms that forced slow
> rewrites, so I made the model's opinion advisory and kept only the exact checks.
> What I didn't hit: the slowest answers still take about 14 seconds against an 8-second target."

## 4:00 – 4:40 · How I used AI coding tools

**Show:** `AGENTS.md`, then `docs/prompts/week2_build_prompt.md`.

> "I built this with Claude Code. I wrote a build prompt with six steps and 'done when' criteria, and
> an AGENTS.md with project rules: keys only in a local file, EIA as the only source, never invent
> numbers. I made the decisions: OpenRouter and Pinecone, evaluation over tracing, what to cut.
> Claude Code wrote and ran the code, and stopped at each checkpoint to report what worked and what
> broke before spending credits. When a local reranker failed on my laptop, we switched to Pinecone's
> hosted one."

## 4:40 – 4:55 · Close

**Show:** the app with the panel open.

> "So FuelPulse now explains the why, with sources for every sentence, and says so when it doesn't
> know. Next week, an agent that uses this as one of its tools. Thanks."

---

## If something goes wrong while recording

- **Slow or failed answer:** restart the backend with `ASK_MOCK=1` and re-record the demo section with
  the suggested questions.
- **A low-confidence label appears:** leave it in. It's the safety check working; say so in one line.
- **Running long:** trim the "What I built" section first; keep the live demo and the evaluation.
