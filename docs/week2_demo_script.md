# Week 2 demo video: Ask FuelPulse (≤ 5 minutes)

The brief asks for: a walkthrough, what you built, how you used AI coding tools, and a live demo.
The video alternates between the **presentation deck** (slides 1–5 and 7–11) and the **live app**
(slide 6). The same narration is in each slide's speaker notes, so you can read it while presenting.

- **Deck:** "Ask FuelPulse — Week 2 Demo" (Claude artifact, 11 slides):
  https://claude.ai/artifact/1g4fr3vjT8L68pdosxjjQz (private until you share it)
- **Target:** 4:30–4:55. Times below are cumulative. Narration is a guide; say it your own way.

## Before you record

1. **Backend.** Demo mode is the safe choice: it replays the four suggested questions and the refusal
   exactly, with no keys or credits:
   `cd backend && ASK_MOCK=1 .venv/bin/uvicorn main:app --reload --port 8000`.
   For real answers, leave out `ASK_MOCK=1` (about half a cent per question).
2. **Frontend.** `cd frontend && npm run dev`, then open the app.
3. **Two windows ready:** the deck in Present mode, and the app on **Market Explorer** with grade
   **Diesel**, **New England** focused and the date range covering **2022**.
4. Ask each question once before recording, so first-call startup is out of the way.
5. Browser zoom 110–125%; close other tabs and notifications.

---

## Slide 1 · Title (0:00 – 0:10)

> "Hi, I'm Pratiksha. This is Ask FuelPulse, my Week 2 project: a RAG assistant built into the
> FuelPulse fuel-price app I made in Week 1. It answers 'why did prices do that?' from EIA's own
> written analysis, and every sentence it writes links to its source."

## Slide 2 · The problem (0:10 – 0:30)

**Optional:** switch to the app on Market Explorer (New England diesel, 2022), then come back.

> "This is FuelPulse, the dashboard I built in Week 1 on public EIA data. It shows what prices did,
> region by region, and splits a gallon into crude, refining, distribution and taxes. New England
> diesel went above six dollars in 2022. The chart shows that; it can't tell you why. If you're new
> to the industry, there's nobody to ask. That's what I built this week."

## Slide 3 · The one-liner (0:30 – 0:40)

> "Here's the one-liner from the course framework: who it's for, what they ask, what it reads, where
> it lives, and my targets: at least 95% faithful, 90% relevant, under 8 seconds. I'll come back to
> how I did."

## Slide 4 · What I built (0:40 – 1:20)

> "Every question runs through a LangGraph flow. One LLM call works out what's being asked (intent,
> region, fuel, dates) and refuses things like forecasts right there. Then hybrid search: meaning
> search in Pinecone plus keyword search, because jargon like ULSD or Colonial needs exact matches.
> A Pinecone reranker keeps the best five passages; if even the best is weak, it says it doesn't know.
> For 'what happened' questions it looks up exact prices in FuelPulse's data, so numbers come from
> code, not the model's memory. It writes the answer with a citation on every sentence, and code
> checks every sentence is cited and every number appears in a source. About three LLM calls."

## Slide 5 · What it reads (optional, ~10 s)

Skip this slide if you're running long.

> "It reads 31 documents, about eighteen thousand words: EIA explainers, sixteen market analyses from
> 2021 to 2026, and methodology pages, including four I wrote from my own code. Fetched once, cleaned,
> and split on their own headings into 109 chunks."

## Slide 6 · Live demo (1:20 – 3:00): switch to the app

Click **Ask FuelPulse** in the header.

1. **Click "Why did diesel prices go above $6 in 2022?"**
   > "You can watch each step as it happens: understanding, searching, ranking, looking up prices,
   > writing, then checking every sentence."

   When the answer lands, **click a [1] citation**, then a **[D] citation** if one appears.
   > "Blue citations are EIA documents and link to the original article. Green ones are FuelPulse's
   > weekly data, so the numbers come from code."
2. **Click "Which region had the most expensive diesel in the week of December 7, 2026?"**
   > "A pure data question: the West Coast at $6.258, straight from the weekly data."
3. **Type "What will gas prices be next summer?"**
   > "This is the part I designed first. It tells you when it can't answer (no forecasts, no station
   > prices, nothing after the data ends) and suggests what it can answer instead of guessing."
4. **Open "How I answered"** on an answer.
   > "Every answer shows its working: each step and how long it took."

Switch back to the deck.

## Slide 7 · Results (3:00 – 3:25)

> "I evaluated it on 35 questions I wrote with known sources and answers, including questions it must
> refuse and trick questions with a false premise. A different model, Claude Haiku, grades every
> answer claim by claim, so the model isn't grading its own work. Against a simple RAG baseline,
> finding the right document went from 77 to 96%, and number accuracy from 36 to 85, thanks to the
> data lookup. Faithfulness is 94.6%, just under my 95 target, and relevance is 93."

## Slide 8 · What the evaluation caught (3:25 – 3:50)

> "The full test set caught two things my small demo never showed. The question router was refusing
> good questions: it didn't know today's date, so it thought 2026 was the future, and it didn't know
> the library covers pipelines and hurricanes. I told it both and let code decide dates: wrong
> refusals went from nine to one. And my own safety check raised false alarms: the judge found most
> low-confidence answers were fine, and each false alarm cost a slow rewrite. Now only the exact code
> checks can force a rewrite, and the slowest answers got three and a half seconds faster."

## Slide 9 · What I didn't hit (3:50 – 4:00)

> "And what I didn't hit, shown rather than hidden: the slowest answers still take about 14 seconds
> against an 8-second target. Faithfulness slipped just under 95 when I traded some safety for speed.
> One borderline question is still refused, and it doesn't push back on a false premise."

## Slide 10 · How I used AI coding tools (4:00 – 4:40)

> "I built this with Claude Code. I wrote a build prompt with six steps and clear 'done when' criteria,
> and an AGENTS.md with project rules: keys only in a local file, EIA as the only source, never invent
> numbers. I made the decisions: OpenRouter and Pinecone, evaluation instead of tracing, what to cut.
> Claude Code wrote and ran the code, and stopped at each checkpoint to tell me what worked and what
> broke before spending credits. When the local reranker failed on my laptop, we switched to Pinecone's
> hosted one, and when the full evaluation would have taken two and a half hours, we cut it to the two
> runs that mattered."

## Slide 11 · Close (4:40 – 4:55)

> "So FuelPulse now explains the why, with a source for every sentence, and tells you when it doesn't
> know. Next week, an agent that uses this as one of its tools. Thanks for watching."

---

## If something goes wrong while recording

- **Slow or failed answer:** restart the backend with `ASK_MOCK=1` and re-record slide 6 using the
  suggested questions.
- **A low-confidence label appears:** leave it in. It's the safety check working; say so in one line.
- **Running long:** skip slide 5 first, then shorten slide 4; keep the live demo and the evaluation.
