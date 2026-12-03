# Phase 2 · M6 — Evaluation dashboard, with runs started from the page: completion report

Status: **✅ complete, ready for review** · Branch: `phase-2` · Plan: [06 §4.1 M6](../06-phase-2-plan.md#m6--evaluation-dashboard-for-users-30-min-planned--review-2-extended-in-review-7)
Time box: 30 min planned · Actual: **≈ 40 min** (14:49 → 15:29 UTC, including this report). The extra time is the
review 7 scope: starting runs from the page, the background queue and its limits, and the change since the previous
run. Phase 2 work so far: ≈ 155 min of the 5-hour box; M7 (hardening, 20 min) is next.

## Checkpoint F

| Criterion | Result | Evidence |
|---|---|---|
| A saved run shows on `/evals` for any signed-in user | ✅ | Screenshot 1; `GET /api/evals/runs` and the page need a session (401 tests) but not ownership |
| Model summary, case × model matrix, checks and judge reasons per cell | ✅ | Screenshots 1–2; RTL tests |
| Keyboard-operable | ✅ | Every cell is a button; arrow keys move between cells (one tab stop for the matrix); the form is a native `<dialog>` with labelled checkboxes (RTL test) |
| Empty state when no run exists | ✅ | RTL test ("No evaluation yet", with how to start one) |
| *Review 7:* start a run from the page, in the background | ✅ | Screenshots 3–4, 6; DB test runs a queued run end to end through the real agents on the mock AI |
| *Review 7:* at most 3 running, one active per user, the rest queued | ✅ | Screenshot 8 (3 running, 1 queued); DB tests for the limits, the order and the unique index |
| *Review 7:* progress, cancel, commit, who started it, mock labelled | ✅ | Screenshots 4, 8, 9 |
| *Review 7:* change since the previous run | ✅ | Model cards (screenshot 6: ±0, since both are mock runs with the same canned answers); unit and DB tests with real differences |
| *Review 7:* chooser shows each model's latest result and links to the dashboard | ✅ | Screenshot 7; ModelPicker test |
| Gates | ✅ | `npm test` **78 files / 452** (424 + 28) · `npm run test:db` **9 files / 78** (61 + 17) · typecheck 0 · lint 0 · build ✅ |

## Screenshots (mock AI, so every model gives the same canned answers)

| # | Screen |
|---|---|
| 1 | [Dashboard](p2-m6/01-dashboard.png): run list, run settings, model cards with changes, matrix and details |
| 2 | [A cell's details](p2-m6/02-cell-detail.png): EC-13 on Kimi K2 (a suggested model): checks with details, judge scores, reply and the slides |
| 3 | [Run an evaluation](p2-m6/03-run-dialog.png): server models (its lists + suggestions of providers with a key), 21 cases in three groups, repeats, the cost in calls |
| 4 | [A run in progress](p2-m6/04-run-in-progress.png): progress bar, cards and matrix filling in as results arrive |
| 5 | [One run per user](p2-m6/05-one-active-run.png): a second start is refused with the reason (the button is now also disabled while yours runs) |
| 6 | [Finished](p2-m6/06-run-finished-with-deltas.png): changes per model since the previous run; a model the previous run didn't have gets none |
| 7 | [Chooser](p2-m6/07-chooser-stats.png): each model's latest result (*11/21 cases · judge 4.0 (mock run)*) and *How the models compare* |
| 8 | [Queue](p2-m6/08-queue-three-running.png): three users' runs running, yours queued ("Waiting for a free place"), an *Interrupted* run from a restart |
| 9 | [Cancelled](p2-m6/09-cancelled.png): cancelled while queued; its cells say *Didn't run* |

## How it works

| Part | What it does |
|---|---|
| `drizzle/0006_eval_run_jobs.sql` | `eval_runs` gains `status`, `source`, `triggered_by`, `git_sha`, `config`, progress, start/finish/heartbeat times and `error`. Existing rows become finished `npm run eval` runs. A partial unique index allows **one queued or running run per user**. **Run `npm run db:migrate`.** |
| `services/db/eval-runs.ts` | Queue (max 10 waiting), claim the oldest under an advisory lock **only if fewer than 3 are running** (holds across processes), append each result with its progress, heartbeat, finish, cancel (own runs only), mark stale runs *interrupted* (no heartbeat for 90 s) |
| `services/evals/worker.ts` | Runs claimed runs in the background through the same runner as `npm run eval`, with a heartbeat every 15 s; stops a run that was cancelled at its next result or heartbeat; starts the next queued run when one ends |
| `services/evals/runs.ts`, `options.ts` | Start (validates models against the server's configuration and cases against EC-01 … EC-21), list, read (a summary computed from partial results for unfinished runs; the comparison with the previous finished run of the same mode), cancel; the form's options; the chooser's stats |
| `app/api/evals/runs…` | `GET` list, `POST` start (202; 409 when you have one active; 429 when the queue is full; 403 when turned off), `GET /:id`, `POST /:id/cancel`. All behind the session guard and same-origin check |
| `app/(app)/evals/page.tsx`, `features/evals/components/*` | The page; polls every 2 s while a run is queued or running, and reloads the shown run only when it changed |
| `evals/git-sha.ts` | The commit from `APP_COMMIT`, `VERCEL_GIT_COMMIT_SHA` or `git rev-parse`; `npm run eval` records it too, with its models and cases |

**Which keys:** runs from the page use the **server's** keys and judges (your `.env.local`), never a user's own keys
from Settings, so runs are comparable and no user's key is spent on someone else's run.

## Verified by hand

- **Restart:** a run in progress when the dev server was killed showed *running* for 90 seconds after the restart,
  then *interrupted* with "The server stopped while this run was in progress. Start it again." Its 6 results were kept.
- **Limits:** with three other users' runs going, a fourth run waited as *Queued* and started when a place freed up.

## Known limits (honest list)

- **Serverless hosting** (e.g. Vercel) can't run work after a response. Set `EVAL_WORKER=external` there and run
  `npm run eval:worker` on a machine with the keys. It is a `vitest` process like `npm run eval`; a dedicated
  process is backlog item 10.
- **Rate limits across runs:** each run has its own lane per provider, so three runs on the same provider at once can
  hit its rate limit. Those cases are marked *not run*, never failed. One shared limit per provider is backlog item 10.
- **After a restart** a stopped run looks *running* for up to 90 seconds before it becomes *interrupted*.
- **Cost:** any signed-in user can start a live run on the server's keys (limited to one at a time per user and 3 in
  total). `EVAL_DASHBOARD_RUNS=off` hides the form.
- **Deltas need two comparable runs:** a run is compared with the previous *finished* run of the same mode (live
  with live), per model on the cases both have. With only mock runs, every change is ±0.

## You can now run live evaluations

```bash
git pull && npm run db:migrate            # migration 0006
npm run dev                               # with your keys in .env.local (AI_MODE=live)
```

Open **Model evaluation** in the sidebar → **Run an evaluation**, pick e.g. Sarvam 105B, GPT-OSS 120B, Kimi K2
Instruct, Gemini 3.8 Flash and Gemini 3.5 Flash, keep all 21 cases, and start. You can leave the page; come back to
see the results, or run `npm run eval` in a terminal as before (same cases, same table). A full live run of 21 cases
on 5 models is about 330 case runs, roughly 15–30 minutes.

## Next: M7 · Hardening & hand-off (20 min)

README sections (providers and models, choosing a model, evaluating models, running evaluations from the page), an
axe accessibility scan of `/evals` and `/settings/ai`, the port-5433 doc typo fix, and the backlog notes.
