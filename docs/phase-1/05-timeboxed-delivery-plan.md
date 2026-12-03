# 05 — Time-boxed Delivery Plan: 3 h 50 min

Status: **delivered** (M0–M7 completion reports in [`milestones/`](../phase-2/milestones), hand-off in [M7](milestones/M7-completion.md)). Only smoke-test step 7 (live Sarvam) is left for you. Phase 2 is planned as a **time box of under 5 hours** in the same format: [06](../phase-2/06-phase-2-plan.md), with its cut-lines in [06 §6](../phase-2/06-phase-2-plan.md#6-cut-lines-decided-in-advance-so-theres-no-debate-mid-session). The fuller engineer-day plan is kept as [old-Plan.md](../phase-2/old-Plan.md).
*History:* proposal for review (revised in review 4: local Docker Postgres, no API key sharing, mock AI mode). Builds a working slice of the Phase 1 scope ([04](04-phase-1-plan.md)) to the reviewed mocks ([mocks](../mocks/README.md)).

---

## 1. What fits in 3 h 50 min

The full Phase 1 estimate is ≈ 17.5 engineer-days for the Must items, so it **does not fit** in 230
minutes. This plan delivers a **thin vertical slice** that covers every part of the scope end to
end: login → real-time saving to PostgreSQL → the new navigation and screens → logged AI streaming.
Everything that deepens a feature is moved to a backlog. The milestones are ordered so that
**stopping at any checkpoint still leaves a working, committed app**.

| In this time box | Moved to the backlog (Phase 1b) |
|---|---|
| Sign up, sign in, sign out; HttpOnly cookie session; protected pages and APIs | Sign-in lockout (02-3), password reset, "session expired" modal polish |
| Decks stored in PostgreSQL as validated JSON; **saved in real time** through the existing `applyOperation`; save indicator | Offline queue (09-5), cross-tab notice (09-6), one-time import of browser decks |
| **Collapsible sidebar** (expanded / rail, remembered) with Recents; **Home with 3 recents**; **All presentations card view** with search, status filter and sort | Audience filter, mobile drawer, inline rename in the sidebar, editor peek overlay |
| **Storyboard outline review** (04): draft slide previews + visual editor panel | Version menu, "Rework this slide with AI", preview theme switch |
| **AI streaming logged** to PostgreSQL (runs + steps as JSON, 7-day expiry, automatic cleanup) and a live **Activity** tab | Reconnect/resume after reload, quotas, change summary + per-change revert (06-7), quick actions |
| — | Report export (07/08), PPTX |

**Defaults used for the open questions** (they can be changed later without rework):
- **Q1:** only AI data expires after 7 days.
- **Q2:** "real-time" means live saving for one user.
- **Q4:** open sign-up, no password reset.
- **Q5:** no import of browser decks in this box.
- **Q10:** Search covers titles only in this box.

---

## 2. Before the clock starts (review 4 decisions)

| Decision | What it means in practice |
|---|---|
| **No Sarvam key shared** | The app gains `AI_MODE=mock \| live` (server-only, **defaults to `live`**). `mock` streams **Sarvam-format SSE** built from the same builder the tests use (`testing/msw/sarvam.ts` shape: null-filled deltas, fragmented tool calls, `[DONE]`). It returns a deterministic outline for any prompt, one valid slide per outline item (with a chart, table or image query as planned), and chat tool calls for common requests ("shorten", "add a slide"…). It adds realistic delays so streaming is visible. `mock` **refuses to start when `NODE_ENV=production`**, and a "Mock AI" badge shows in the UI. You test the real model locally with `AI_MODE=live` and your key in `.env.local`. |
| **Local Docker Postgres** | `docker-compose.yml` with `postgres:16-alpine`, a named volume and a healthcheck; `npm run db:up`, `db:migrate`, `db:reset`. Drizzle uses the standard **`pg`** driver (Neon-compatible later: only `DATABASE_URL` changes). |
| **No Vercel Cron** | The 7-day cleanup runs **opportunistically** (at most once an hour, when an AI run starts) plus `npm run db:retention`. Reads also filter out `expires_at < now()`, so expired data is never returned even before it's deleted. |
| **Cookies on `http://localhost`** | The cookie is named `session` with `HttpOnly; SameSite=Lax; Path=/`. `Secure` (and the `__Host-` prefix) are added only in production, because Safari rejects `Secure` cookies on plain-http localhost. |

> **In my sandbox:** Docker isn't available, so I develop and test against the native **PostgreSQL 16** installed here, the same major version as the Docker image. Neon and Sarvam were unreachable anyway, so nothing is lost.

**Your machine needs:** Node ≥ 20.9, Docker with Compose v2, and (for the live check only) your `SARVAM_API_KEY` in `.env.local`.

---

## 3. Milestones (rebalanced for review 4: still 3 h 50 min)

Times are from the start of the session. Each milestone ends with **tests green + a commit + a one-line demo note**.

| # | Window | Milestone | Delivers (mock) | Done when |
|---|---|---|---|---|
| **M0** | 0:00–0:15 | **Set up & baseline** | — | `npm ci`; existing test suite green; `docker-compose.yml`, `.env.example` (`DATABASE_URL`, `AI_MODE`, `SARVAM_API_KEY` optional in mock mode); `drizzle-orm`, `drizzle-kit`, `pg` installed |
| **M1** | 0:15–0:40 | **Database foundation** | — | Drizzle schema (`users`, `sessions`, `decks`, `ai_runs`, `ai_steps`), migration applies on PG 16; zod validation on every read; retention (opportunistic + script); DB tests green |
| **M1b** | 0:40–0:55 | **Mock AI mode** | "Mock AI" badge | `AI_MODE=mock` replays Sarvam-format streams for outline, generate and chat **through the real agents** (so validation, tool loop and streaming code all run); refuses to start in production; tests cover both modes selecting the right source |
| **M2** | 0:55–1:30 | **Login** | 01, 02 (errors, submitting) | scrypt hashing; `session` cookie (hashed token in DB, 7-day option); sign-up/in/out; `requireUser()` on every `/api/*`; redirect to `/sign-in`; **checkpoint A: the app is private per user** |
| **M3** | 1:30–2:10 | **Real-time saving** | header save state (05-1) | `GET/POST /api/decks`, `POST /api/decks/:id/ops` running the **same `applyOperation`** with an optimistic version check; debounced save queue replaces `localStorage`; Saving… / Saved / Error; **checkpoint B: edit → reload → still there** |
| **M4** | 2:10–2:45 | **Navigation shell** | 03, 03b, 10-1/2 | Sidebar expanded ⇄ rail (`⌘ \`, remembered in a cookie), Recents, profile menu + sign out; Home with prompt + **3 recent cards**; **All presentations card grid** (search, status filter, sort) |
| **M5** | 2:45–3:15 | **Logged AI streaming + Activity** | 05, 06-5 | `runId` from the browser; a run plus JSON step dumps per request (best-effort, 7-day expiry); `step` NDJSON event; live **Activity** tab; **checkpoint C: every AI request is visible and stored** |
| **M6** | 3:15–3:35 | **Storyboard outline review** | 04 | Draft slide previews grid; select → side panel (layout wireframes, visual tiles, key points); reorder with up/down buttons (drag if time allows) |
| **M7** | 3:35–3:50 | **Hardening & hand-off** | — | `typecheck`, `lint`, full tests green; README (Docker, mock vs live AI, env vars); backlog; **you**: run the 15-min local check in §5 with `AI_MODE=live` |

**What changed vs. the first version:** +15 min for mock AI mode (M1b) and +5 min for Docker set-up (M0), paid for by trimming M2, M3, M4 and M6 by 5 min each (total still 230 min). M1 keeps its 25 min because the Neon driver and Vercel Cron work it replaces are no longer needed. Drag-reorder in the storyboard becomes a stretch goal.

![Delivery timeline](../mocks/flow/delivery-timeline.png)

<details><summary>Mermaid source</summary>

```mermaid
gantt
  title 3 h 50 min delivery (minutes from start)
  dateFormat mm
  axisFormat %H:%M
  section Foundation
  M0 Setup & baseline        :m0, 00, 15m
  M1 Database foundation     :m1, after m0, 25m
  M1b Mock AI mode           :m1b, after m1, 15m
  section Scope
  M2 Login                   :m2, after m1b, 35m
  M3 Real-time saving        :m3, after m2, 40m
  M4 Navigation shell        :m4, after m3, 35m
  M5 AI streaming + Activity :m5, after m4, 30m
  M6 Storyboard              :m6, after m5, 20m
  section Close
  M7 Hardening & hand-off    :m7, after m6, 15m
```

</details>

---

## 4. Cut-lines (decided in advance, so there's no debate mid-session)

| If at… | …we are behind by | Then cut (in this order) |
|---|---|---|
| 1:30 (end of M2) | > 10 min | Sign-up UI polish: keep the plain form, no strength meter |
| 2:10 (end of M3) | > 10 min | 409 auto-rebase: show "Reload to get the latest" instead |
| 2:45 (end of M4) | > 10 min | All presentations search (keep filter + sort); Recents live dot |
| 3:15 (end of M5) | > 10 min | Chat turn summary (keep the Activity tab only) |
| 3:35 (end of M6) | any | Side-panel live preview; visual tiles fall back to a select |
| Always protected | — | **M1b mock mode, M2 login, M3 saving and the M5 log writes are never cut.** M7 always gets its 15 min, even if that means dropping the end of M6 |

---

## 5. Hand-off check on your machine (15 min)

```bash
npm run db:up && npm run db:migrate
AI_MODE=mock npm run dev      # 1) whole flow with canned AI, no key needed
# then put SARVAM_API_KEY in .env.local and:
AI_MODE=live npm run dev      # 2) same flow against the real Sarvam API
```

1. Create an account, sign out, and sign in again. Opening `/` in a private window redirects to sign-in.
2. Home shows the prompt and up to 3 recent cards; **View all** opens the card grid; the sidebar collapses and expands with `⌘ \` and stays that way after a reload.
3. Draft an outline. The **storyboard** shows slide previews; change slide 3's layout and visual; generate.
4. While slides stream in, the **Activity** tab lists each step and the sidebar shows the live dot.
5. Edit a slide by hand, reload, and the edit is still there.
6. `npm run db:psql`, then `select kind, status, expires_at - created_at as kept from ai_runs;`: rows exist, kept 7 days. (The original plan ran this through `docker compose exec`; `db:psql` works with Docker and with a local PostgreSQL.)
7. Repeat steps 3–4 in **live** mode. If anything differs from mock mode, send me the Activity tab details (step dumps, never the key). Optionally, run `npm run ai:record` to save a fresh Sarvam stream into `testing/recordings/`; it stores responses only, never request headers.

---

## 6. Risks in this time box

| Risk | Mitigation |
|---|---|
| Mock responses drift from real Sarvam behaviour | Mock streams go through the **real agents** and are built in the recorded wire format; the live check in §5 plus the optional `ai:record` refreshes the fixtures |
| Mock mode leaks into production | Server-only flag, hard refusal when `NODE_ENV=production`, visible "Mock AI" badge, test for the guard |
| Swapping `localStorage` for server saving touches many editor tests | The store keeps its API; only the persistence layer (`DeckPersistence`) changes; MSW handlers for `/api/decks` |
| The Next 16 `proxy.ts` convention differs from older middleware | Protection is also enforced in every route handler (`requireUser()`), so redirects are only a convenience |
| The time estimate is wrong | Cut-lines in §4; commits at every milestone; protected core |
