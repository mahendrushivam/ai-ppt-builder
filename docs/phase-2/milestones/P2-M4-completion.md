# Phase 2 · M4 — Evaluation pipeline core: completion report

Status: **✅ complete, ready for review** · Branch: `phase-2` · Plan: [06 §4.1 M4](../06-phase-2-plan.md#m4--evaluation-pipeline-core-50-min)
Time box: 50 min · Actual: **≈ 16 min** (13:12:46 → 13:28 UTC, including this report). Phase 2 work so far: ≈ 100 min of
the 5-hour box.

## First: the fix you reported (commit `cd54c0a`)

**`ResizeHandles.tsx` crashed with `Cannot read properties of undefined (reading 'id')`** after the AI set up or changed
a slide. Root cause: the handles are placed from geometry that a `ResizeObserver` measures *after* the slide is drawn,
so for one render they still described the previous slide. When the AI changed a slide to a layout without columns
(e.g. `title`), `columnName` read `slide.columns[0].id`.

- `columnName` is null-safe, as you asked (`slide.columns[0]?.id`, the same for the second column, and an empty id).
- Handles are drawn only for columns that still exist in the current slide; the split handle only while it has two.
- **Regression test** `ResizeHandles.test.tsx` (3 tests): it reproduced the exact `TypeError` before the fix, and
  passes after it. The existing test polyfill's `ResizeObserver` never reports, which is why no test caught this.
- The only similar pattern in the editor (`SlideCanvas.describeDropSlot`) was already guarded.

## Checkpoint D

| Criterion (from plan) | Result | Evidence |
|---|---|---|
| One case runs end to end in mock mode | ✅ | `AI_MODE=mock npm run eval` ran **EC-01** (the outline case) on Sarvam 105B, GPT-OSS 120B and Gemini 3.8 Flash through the **real outline agent** |
| Judged by the configured judges | ✅ | Sarvam's and Groq's outputs judged by `gemini:gemini-3.8-flash`; **Gemini's by `groq:openai/gpt-oss-120b`**, never by Gemini (review 4) |
| Saved to `eval_runs` and `results.json`, summary printed | ✅ | Summary table printed; `evals/out/<time>/results.json` written; row in `eval_runs` (19 kB for the run) |
| *Plus:* the runner's output passes the schema the dashboard (M6) validates with | ✅ | Asserted in the runner tests |
| Gates | ✅ | `npm test` **71 files / 403** (388 + 15) · `npm run test:db` **61** (59 + 2) · typecheck 0 · lint 0 · build ✅ |

What the mock run printed (mock mode only proves the pipeline: the mock's generic outline doesn't cover the requested
topics, so the check fails as it should):

```text
✘ EC-01 sarvam:sarvam-105b (run 1) 0.0 s · judge 4.0 · failed: Every requested topic has a slide (…)
✘ EC-01 groq:openai/gpt-oss-120b (run 1) 0.0 s · judge 4.0 · failed: Every requested topic has a slide (…)
✘ EC-01 gemini:gemini-3.8-flash (run 1) 0.0 s · judge 4.0 · failed: Every requested topic has a slide (…)

Judges gemini:gemini-3.8-flash · groq:openai/gpt-oss-120b for its own provider's outputs · mode mock · repeats 1
model                     passed  judge  p95/call  tokens in/out  judged by
sarvam:sarvam-105b        0/1     4.0    0.0 s     120 / 40       gemini:gemini-3.8-flash
groq:openai/gpt-oss-120b  0/1     4.0    0.0 s     120 / 40       gemini:gemini-3.8-flash
gemini:gemini-3.8-flash   0/1     4.0    0.0 s     120 / 40       groq:openai/gpt-oss-120b
Saved run … in the app database · open /evals to see every case
```

## How it works

| Part | What it does |
|---|---|
| `npm run eval` (`vitest.eval.config.mts`) | Runs as one long Vitest "test", like `test:db`, so it shares the app's aliases and `server-only` stand-in. **Reads `.env.local`** (real keys, app database), unlike the tests |
| `evals/config.ts` | `EVAL_JUDGE_MODEL` (default `gemini:gemini-3.8-flash`), `EVAL_ALT_JUDGE_MODEL` (default `groq:openai/gpt-oss-120b`; must be another provider), `EVAL_MODELS` (**any model of a provider with a key**, e.g. Kimi K2 or `gemini-3.5-flash`, not only the chooser's lists), `EVAL_REPEATS` (1–3), `EVAL_CASES` (e.g. `EC-01`). Errors name the variable before any model is called |
| `evals/runner.ts` | Runs each case through the **real agents** (outline, slide writer, chat) with the model under test, **fallback off** and tokens counted; times each model call from the step events; runs the case's checks, then the judge. Providers run in parallel, models of one provider one after another (rate limits) |
| `evals/judge.ts` | Forced tool call `submit_quality_review` with the J1–J7 rubric anchors from 08 §2.3, through the existing `requestToolInput` (same validation and correction round) |
| `evals/cases/` | **EC-01** (outline follows the brief: 8 slides, title first, key points per `LENGTH_RULES`, all six requested topics, a chart or table planned; judge J1). EC-02 … EC-10 come in M5 |
| `features/evals/schema.ts` | The result format, shared by the runner and the dashboard |
| `services/db/eval-runs.ts`, `drizzle/0005_eval_runs.sql` | The `eval_runs` table: one validated JSON document per run, no expiry (synthetic data). **Run `npm run db:migrate`** |

**Outcomes per case:**
- *passed* / *failed*, from the checks and the judge's required dimensions (≥ 4).
- ***not run*** when the model's quota is used up (never counted against it, review 3) or when no independent judge is available.
- *error* for other provider failures.

**Small supporting changes:** model sessions can turn fallback off and report token usage (`onUsage`), with no change to the agents' behaviour; the mock model answers the judge with fixed middling scores.

## Your live run (when you want real numbers)

```bash
npm run db:migrate
npm run eval                                            # every model in your *_MODELS lists with a key
EVAL_MODELS=groq:moonshotai/kimi-k2-instruct-0905,groq:openai/gpt-oss-120b,gemini:gemini-3.5-flash,gemini:gemini-3.8-flash EVAL_CASES=EC-01 npm run eval
```

## Next: M5 · The 10 evaluation cases (40 min)

EC-02 … EC-10 with their fixtures (a fixed 8-slide outline and a 6-slide deck built with the app's own helpers), and
unit tests for the check helpers. Checkpoint E: `AI_MODE=mock npm run eval` runs all 10 cases on every model and saves
the run.
