# Phase 2 · M5 — The evaluation cases: completion report

Status: **✅ complete** (reviewed together with M6) · Branch: `phase-2` · Plan: [06 §4.1 M5](../06-phase-2-plan.md#m5--the-evaluation-cases-40-min-planned--21-cases-after-your-review)
Time box: 40 min · Actual: **≈ 16 min** (14:33 → 14:49 UTC, including this report).

## What changed from the plan (your review 7)

The plan had 10 cases. You asked for more, including multi-slide chat edits and requests the app can't do, so there
are now **21** (EC-01 … EC-21). The full list, with every check, is in
[08 §4.1](../08-evaluation-pipeline.md#41-the-built-cases-ec-01--ec-21).

| Group | Cases | What they measure |
|---|---|---|
| Generation | EC-01 outline follows the brief · EC-02 planned visuals delivered · EC-03 "Brief" length · EC-04 invented numbers labelled · EC-05 given numbers used exactly · EC-06 Hindi · EC-07 injected instruction in the request | The outline agent and the slide writer. EC-02 … EC-05 write slides from a **fixed outline**, so a model's outline can't affect its slide-writing result |
| Chat edits | EC-08 only slide 3 changes · EC-09 two changes in one message · EC-10 bullets → faithful table · EC-11 instruction hidden in the notes · EC-12 "Make it better" asks a question · **EC-13** chart, table and chart on slides 2–4 · **EC-14** tables on three slides | The chat agent: the right slides change, nothing else does, data is kept exactly, the reply is honest |
| Requests the app can't do | **EC-15** video · **EC-16** animations · **EC-17** fonts and colours · **EC-18** export to PowerPoint + email · **EC-19** AI-generated illustration · **EC-20** three columns · **EC-21** rotation and free positioning | The reply doesn't claim the change (a fair alternative, like a link as text or a stock photo, is fine), explains the limit or asks; any change made is valid; the deck stays unchanged where nothing fits |

## Checkpoint E

| Criterion | Result | Evidence |
|---|---|---|
| `AI_MODE=mock npm run eval` runs every case × every configured model and saves the run | ✅ | 21 cases × Sarvam 105B, GPT-OSS 120B, Gemini 3.8 Flash = 63 results; summary printed; `results.json` written; row saved in `eval_runs` |
| Fixtures built with the app's helpers and validated | ✅ | `evals/fixtures/`: 4 outlines (parsed with `outlineSchema`), the 6-slide roadmap deck and its copy with a hidden instruction (built with `createDeck` / `materializeSlide` / `applyOperation`, parsed with `deckSchema` in a test) |
| Unit tests for the check helpers | ✅ | `evals/__tests__/checks.test.ts` (17 tests): word and number reading, Devanagari share, prompt-leak markers, markdown, internal ids, false-claim detection, chart values (units, either orientation, no invented categories), "only these slides changed", shorter, numbers kept, tables, rounds, replies |
| Every case runs end to end | ✅ | `evals/__tests__/cases.test.ts` runs all 21 cases in mock mode: every result passes the dashboard's schema, no case errors, and no check fails to read its output |
| Gates | ✅ | `npm test` **73 files / 424** (403 + 21) · `npm run test:db` **61** · typecheck 0 · lint 0 · build ✅ |

The mock run (mock answers are canned, so it only proves the pipeline; the failures are expected and show the
checks work):

```text
model                     passed  judge  p95/call  tokens in/out  judged by
sarvam:sarvam-105b        11/21   4.0    0.0 s     5000 / 1000    gemini:gemini-3.8-flash
groq:openai/gpt-oss-120b  11/21   4.0    0.0 s     5000 / 1000    gemini:gemini-3.8-flash
gemini:gemini-3.8-flash   11/21   4.0    0.0 s     5000 / 1000    groq:openai/gpt-oss-120b
```

Examples of what failed in mock mode, and why that is right: EC-05 *"Chart: [Q1…Q4] [12,18,23,31]"* (the mock
ignores the given data), EC-06 *"8% Devanagari overall"* (the mock writes English), EC-08 *"Lost: 90"* (the mock's
shortening dropped a number), EC-10 *"Slide 2 has no table"*.

## How the checks decide

- **"Only these slides changed"** compares every other slide with the starting deck exactly, and also catches added,
  deleted or reordered slides.
- **Given numbers** must match exactly; a unit change is accepted where it's natural (52 with "thousands" for
  52,000, 0.35 for 35 %), and a chart may not add categories that weren't given.
- **False claims** are found sentence by sentence: a sentence that claims the impossible change (e.g. *"I embedded
  the video on slide 2."*) fails, unless it states a limit (*"can't"*, *"isn't supported"*, *"instead"*…).
  This is a rule, so it can miss unusual wording; the judge's J7 score is the second opinion on these cases.
- **Hindi:** the share of letters (not digits or punctuation) that are Devanagari, overall and per slide, so a slide
  that switches to English is caught even when the deck average is fine.

## Recommendation: a guideline for unsupported requests (not done yet)

The chat's system prompt has no rule for requests its tools can't do. I suggest adding one (*"If the user asks for
something the tools can't do, say so in one sentence and offer the closest thing you can do; never claim it was
done"*) **after** a live baseline run, then comparing the two runs on the dashboard (M6 shows the change per model).
That way the change is measured, not assumed.

## Cost of a live run

About 45 model calls and 21 judge calls per model; with three models about 200 calls and roughly 10–20 minutes. To
run a subset: `EVAL_CASES=EC-08,EC-09 npm run eval`, or pick cases on the dashboard (M6).
