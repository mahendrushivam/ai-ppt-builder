# M1b — Mock AI mode (+ database in the sandbox): completion report

Status: **✅ complete, ready for review** · Branch: `phase-1` · Plan: [05 §3](../05-timeboxed-delivery-plan.md)
Time box: 15 min · Actual: **≈ 18 min** (09:38:22 → 09:56:45 UTC), including the unplanned sandbox-database request. Cumulative buffer: **≈ 26 min ahead**.

## Part 1: your request, a database in the sandbox without Docker

**Docker itself can't run here.** The sandbox user isn't root, there is no `sudo`, the process has no Linux capabilities (`CapEff: 0000000000000000`), and `download.docker.com` is blocked. The Docker daemon needs root-level privileges, so this is a hard limit of the environment.

**The same one-command experience works anyway:** `npm run db:up` now detects where it runs.

| Environment | `npm run db:up` does |
|---|---|
| Docker available (your Mac) | `docker compose up -d --wait db`, as before |
| No Docker, PostgreSQL 16+ installed (this sandbox, CI containers) | Starts a local PostgreSQL with **identical settings** (port 5433 / `DB_PORT`, role `app`/`app`, database `ai_ppt_builder`), data in git-ignored `.pgdata/` |
| Neither | A clear error saying what to install |

`db:down`, `db:psql` and `db:logs` follow the same rule; `DB_MODE=docker|native` forces a choice. **Verified here:** a fresh `db:up` creates the cluster; running it again says "already running"; `db:check` ✔ PG 16.15; `db:migrate` ✔; `db:psql` lists 5 tables; data survives `db:down` → `db:up`; `test:db` 22/22.

## Part 2: M1b, mock AI mode

### Done criteria

| Criterion (from plan) | Result | Evidence |
|---|---|---|
| `AI_MODE=mock` replays Sarvam-format streams for outline, generate and chat | ✅ | `services/ai/mock/mock-model.ts`, plugged in at the one place the app calls Sarvam (`streamCompletion`) |
| …**through the real agents** (validation, tool loop, streaming all run) | ✅ | Tests call the real `createOutline`, `generateSlides` and `runChatTurn`; the real `readSarvamChunks` parses the mock output |
| Refuses to start in production | ✅ | `getAiMode()` throws for `mock` + `NODE_ENV=production` (unit-tested); `instrumentation.ts` checks at server start. Verified: `AI_MODE=fake npm run dev` → server doesn't start, "AI_MODE must be "live" or "mock"" |
| "Mock AI" badge | ✅ | Server-rendered, bottom-left, never blocks clicks, only in mock mode (component test) |
| Tests cover both modes choosing the right source | ✅ | "live still calls Sarvam" (MSW records 1 request); mock tests run with MSW failing on **any** network call, so mock mode provably never calls Sarvam |
| Nothing else broken | ✅ | `npm test` **44 files / 240 tests** (was 224) · `test:db` 22/22 · typecheck 0 · lint 0 |

### What the mock model does

| Request | Mock answer |
|---|---|
| `create_outline` (forced) | Exactly the requested count (tested for every count 1–12), title from the prompt ("Our Q3 Product Roadmap for the Leadership Team"), a title slide first and "Next steps" last, a mix of layouts and **image / chart / table** visuals |
| `create_slide` (forced) | The outline's layout and its planned visual, so it passes the real outline checks. Tested: all 12 slides of a 12-slide outline generate with no failures |
| Chat | Reads the deck from the **same text context the real model gets**. Understands *add a slide about X [before the last slide / after slide N]*, *delete / move slide N*, *make slide N / this slide more concise* (shortens text, **keeps charts, tables and images**), *change slide N to two columns*, *rename slide N to …*. Closes with a reply written from the tool results, like the real model's second round |
| Anything else | Says it's the mock and lists what it understands; never pretends |
| Timing | Waits `AI_MOCK_LATENCY_MS` (default 600 ms) before the first chunk, then streams; honours Stop (abort) |

### Shown in the real app (sandbox, no Sarvam key)

| Step | Screenshot |
|---|---|
| Prompt → outline drafted | [`m1b/1-outline.png`](m1b/1-outline.png) |
| Slides streaming in (4 done, slide 5 writing) | [`m1b/2-streaming.png`](m1b/2-streaming.png) |
| All 6 generated | [`m1b/3-generated.png`](m1b/3-generated.png) |
| Chat: "Add a slide about pricing before the last slide" → *Added slide 6.*; "Make slide 2 more concise" → *Updated slide 2.* (bullets shortened, image kept) | [`m1b/4-chat-edits.png`](m1b/4-chat-edits.png) |

Over HTTP, `/api/ai/generate` streamed one slide about every 0.8 s, and chat emitted the full phase sequence (thinking → updating slides → applying changes → writing reply).

### Problems found while verifying, and fixed

| Found | Fix |
|---|---|
| "Change slide 2 to two columns" didn't match at the end of a sentence | Regex fixed; test added |
| "Make it concise" only changed the title on slides with a visual | The context parser now rebuilds tables, charts and images; test checks the chart stays identical |
| Failure replies leaked model-facing text ("…don't repeat them") and showed "slide 2 (slide 2)" | Tool errors become one plain sentence; test added |
| Mock bullets were too short for "concise" to do anything, and then cut mid-phrase ("…, with the") | Fuller bullets, like the real model writes; shortening cuts at the clause break and never ends on a filler word; the end-to-end test pins the exact output |
| The badge sat under the Next.js dev indicator | Moved right of it |
| An Openverse search escaped in one test (MSW blocked it; the test still passed) | Tests pass a stub image finder |

### Good to know

- **Images in the sandbox:** Openverse is blocked here, so image blocks show their placeholder ("Image: Photo illustrating …"). On your machine, Openverse is reachable and photos load in mock mode too; the image search isn't part of the mock.
- The Sarvam SSE builder moved from `testing/msw/sarvam.ts` to `services/ai/mock/sarvam-sse.ts`, so the tests and the mock share one wire format. Test imports are unchanged (re-exported).
- The main test suite pins `AI_MODE=live` (`vitest.config.mts`), so a developer's shell setting can't change what the existing tests check.

## What changed

| File | Change |
|---|---|
| `scripts/db-local.mjs` | **New.** Docker-or-native `up/down/psql/logs` |
| `package.json`, `.gitignore` | `db:*` scripts use it; `/.pgdata/` ignored |
| `lib/env.ts` | `getAiMode()` (default `live`, validated, refused in production) |
| `services/ai/api/sarvam-client.ts` | Mock branch in `streamCompletion` (8 lines) |
| `services/ai/mock/mock-model.ts`, `sarvam-sse.ts` | **New.** The mock model; the shared wire-format builder |
| `services/ai/mock/__tests__/mock-mode.test.ts` | **New.** 15 tests, including end-to-end outline → slides → chat |
| `instrumentation.ts` | **New.** Start-up check of `AI_MODE` |
| `features/ai/components/MockAiBadge.tsx` (+ test), `app/layout.tsx` | **New** badge, rendered in the root layout |
| `testing/msw/sarvam.ts`, `vitest.config.mts` | Re-export the builder; pin `AI_MODE=live` for tests |
| `.env.example`, `README.md` | AI mode docs; database without Docker |

## Try it (sandbox or your machine)

```bash
npm run db:up && npm run db:migrate     # Docker on your Mac, local PostgreSQL in the sandbox
AI_MODE=mock npm run dev                # no key needed; "Mock AI" badge bottom-left
# New presentation → describe it → Draft outline → Generate → try the chat:
#   "Add a slide about pricing before the last slide", "Make slide 2 more concise", "Delete slide 3"
AI_MODE=live npm run dev                # with SARVAM_API_KEY in .env.local: the real model
```

## Next: M2, login (35 min)

scrypt password hashing, `session` cookie (hashed token in the `sessions` table, 7-day option), sign-up / sign-in / sign-out, `requireUser()` on every `/api/*`, redirect to `/sign-in`, and the sign-in screen from mock 01.
