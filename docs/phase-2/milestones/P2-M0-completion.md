# Phase 2 · M0 — Set up & baseline: completion report

Status: **✅ complete, ready for review** · Branch: `phase-2` · Plan: [06 §4](../06-phase-2-plan.md#4-milestones-4-h-45-min-of-work--15-min-buffer)
Time box: 15 min · Actual: **≈ 5 min** (19:12:01 → 19:17 UTC, including this report). The saved 10 min go into the buffer.

## Done criteria

| Criterion (from plan) | Result | Evidence |
|---|---|---|
| Branch `phase-2` | ✅ | Created from `master` (`3fc5d5b baseline`). First commit `69d1796`: the approved plan, mocks and schema proposal |
| `npm ci` | ✅ | 895 packages in 51 s, exit 0 (Node 22.21.0, npm 10.9.4) |
| `npm test` green before any change | ✅ | **57 files / 308 tests passed** (same as the Phase 1 hand-off) |
| `npm run test:db` green before any change | ✅ | **6 files / 48 tests passed**, PostgreSQL 16.15 started by `npm run db:up` (native mode, no Docker here) |
| New env vars in `.env.example` | ✅ | `GROQ_API_KEY`, `GEMINI_API_KEY`, `SARVAM_MODELS`, `GROQ_MODELS`, `GEMINI_MODELS`, `AI_DEFAULT_MODEL`, `EVAL_JUDGE_MODEL`, `EVAL_MODELS`, `EVAL_REPEATS`, with the defaults agreed in review 2 |
| *Extra:* typecheck, lint, build before any change | ✅ | `npm run typecheck` exit 0 · `npm run lint` exit 0 · `npm run build` exit 0 (the Phase 1 self-hosted font makes it work offline) |

## What changed

| File | Change |
|---|---|
| `.env.example` | Two new sections: providers and models (read from M1), evaluation (read from M4). Labelled so nobody expects them to work before those milestones |
| `.gitignore` | `/evals/out/` (local evaluation output, M4) |
| `docs/phase-2/milestones/P2-M0-completion.md` | This report |

No application code (`app/`, `features/`, `services/`, `lib/`) was changed in M0.

## Decisions recorded at the start (review 2)

| Item | Value |
|---|---|
| Default Groq model | `llama-3.3-70b-versatile` |
| Default Gemini model | `gemini-3.5-flash` |
| Default Sarvam model | `sarvam-105b` (unchanged) |
| Evaluation dashboard for users | In scope as M6 (30 min); the time box was re-balanced and still ends at 5:00 with a 15-min buffer |

## Notes found while setting up

1. **Port mismatch in Phase 1 docs (pre-existing, not fixed):** the README's database section and a comment in
   `docker-compose.yml` say port **5433**, but `scripts/db-local.mjs`, `docker-compose.yml` and `.env.test` use
   **5435**. Everything works on 5435; I'll correct the wording in M7 with the other README changes.
2. **No git identity is configured here.** Commits on `phase-2` use `AI assistant (Phase 2) <ai-assistant@localhost>`,
   passed per commit. Tell me if you want another author.
3. **`gemini-3.5-flash` can't turn thinking off** (lowest level `minimal`, per Google's SDK). M1's Gemini profile
   handles it as planned ([06 §10](../06-phase-2-plan.md#10-risks-in-this-time-box)); the live check confirms it.

## Open questions (none blocks M1)

Listed in [06 §11](../06-phase-2-plan.md#11-open-questions): Q20 judge model (assumed `gemini:gemini-3.5-flash`), Q21 who sees the
dashboard (assumed every signed-in user), Q22 which database eval runs are saved to (assumed your local one), Q19
model per presentation (assumed per browser), Q23 keys for the live check (assumed you run it, as in Phase 1).

## Your 2-minute check

```bash
git checkout phase-2
npm ci
npm run db:up && npm run db:migrate
npm test && npm run test:db       # expect: 308 passed · 48 passed
```

## Next: M1 · Provider layer & configuration (55 min)

`services/ai/providers/` with the environment configuration, plain-data profiles for Sarvam, Groq and Gemini, and the
provider-neutral client; `AiProviderError`; the tolerant stream parser (reasoning field names, fragments without
`index`, token usage); mock answers for any model. Checkpoint A: all 308 + 48 existing tests pass unchanged, plus new
tests for configuration, each profile's request and the parser.
