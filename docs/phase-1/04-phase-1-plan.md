# 04 — Phase 1 Plan (after first review)

Status: **delivered** (Phase 1 complete, see [M7](milestones/M7-completion.md)). The open questions in §6 were built with the stated assumptions (see [05 §1](05-timeboxed-delivery-plan.md#1-what-fits-in-3-h-50-min)). **Next: [Phase 2 plan](../phase-2/06-phase-2-plan.md)** (time-boxed, under 5 hours). The full proposal it replaced, [old-Plan.md](../phase-2/old-Plan.md), continues the decision log at D16 and the open questions at Q11.
*History:* draft, review 3. The time-boxed slice built next was [05-timeboxed-delivery-plan.md](05-timeboxed-delivery-plan.md). The navigation changes from review 2 (collapsible sidebar, Home with 3 recents, All presentations) are added.
Mocks: [mocks/README.md](../mocks/README.md) · Long-term roadmap: [03-implementation-plan.md](03-implementation-plan.md)

---

## 1. Decisions recorded from the review

| ID | Decision | Outcome |
|---|---|---|
| D0 | Positioning | ✅ **An AI-powered deck (PPT) builder that can also be exported as a report.** The deck stays the source of truth; the report is another way to render it (mocks 07/08). |
| D2 | Identity | ✅ **A small login flow, no anonymous users.** Email + password, with the session kept in a **browser cookie** (mocks 01/02). |
| D3 | Database | ✅ ~~Neon~~ → **revised in review 4: local PostgreSQL 16 in Docker + Drizzle ORM.** It uses the standard `pg` driver, so moving to Neon later only means changing `DATABASE_URL`. |
| D4 | Retention and storage | ✅ **At most 7 days of storage** for AI data. Stored data is treated as **untrusted**, and AI data is stored as **JSON dumps only** (no normalised columns for model output). |
| D14 | Scope | ✅ **Phase 1 = AI provider streaming services + basic login + updating reports in real time.** Everything else comes later, in smaller tasks. |
| D15 | AI key handling (review 4) | ✅ **The Sarvam API key is never shared.** *(Phase 2 extends this to Groq and Gemini keys; see D24 in [old-Plan.md](../phase-2/old-Plan.md#5-decisions-needed) and the time-box defaults in [06 §9](../phase-2/06-phase-2-plan.md#9-decisions-used-in-the-time-box).)* Development and tests use **mock AI responses** (a dev-only `AI_MODE=mock` that replays Sarvam-format streams). You verify against the real Sarvam API on your machine with `AI_MODE=live` and your own key. |
| R2 | Navigation (review 2) | ✅ **A collapsible Claude-style sidebar** with the presentation list (Recents). **Home shows only the 3 most recent** presentations, and a **separate All presentations screen** lists the rest (mocks 03, 03b, 10). |

### Effect on the earlier database design (02)
The normalised execution schema in [02](02-execution-data-model.md) becomes the **later** target. For
Phase 1, it's simplified to match D4:

| 02 design | Phase 1 |
|---|---|
| `ai_step_outputs` with ~20 typed columns (raw, parsed, verdict, operation…) | **`ai_steps.dump jsonb`**: the whole step record (model call metadata, raw arguments, validation result, emitted operation) as one JSON document |
| `schema_versions`, `prompt_versions`, `content_blobs` registries | Dropped for now. Each dump carries `schemaVersion` and `promptVersion` fields |
| Retention by data type (30/90 days) | **One rule: `expires_at = created_at + 7 days`** on every AI row, plus a daily delete job |
| Trust the DB | **Every JSON read back is validated with zod before use.** Rows that fail are skipped and logged, the same policy the app already uses for `localStorage`. Stored model text is never rendered as HTML |

---

## 2. Phase 1 scope

**In scope**
1. **Login**: sign up, sign in, sign out, cookie session, protected pages and APIs, a sign-in rate limit, and session-expired handling (mocks 01, 02).
2. **AI provider streaming services**: the existing Sarvam streams (outline, generation, chat) become *logged, resumable and visible*. That covers run and step logging to Neon as JSON, `step` events for the Activity timeline, automatic reconnect and resume, rate-limit status, and per-user daily quotas (mocks 05, 06 steps, 09).
3. **Updating reports in real time**: decks are saved to the server as you edit, with a save indicator. AI and manual edits show up live, with change markers, a change summary and per-change revert (mocks 05 header, 06).

4. **Navigation shell (review 2)**: a collapsible sidebar with live Recents, Home with 3 recent presentations, and the All presentations screen (mocks 03, 03b, 10). This is the signed-in shell that the server-stored decks appear in, so it belongs with login and real-time saving.

**Designed now, build phase to be confirmed (see Q3 and Q7):** Home prompt composer (03), outline cards (04), report export (07, 08).

**Out of scope for Phase 1:** PPTX, brand kit, sharing links, version history UI, multi-user collaboration, password reset by email (Q4).

---

## 3. Technical design for the scope

### 3.1 Login (cookie session)
- **Tables:** `users(id, email unique, name, password_hash, created_at)`, `sessions(id, user_id, token_hash, expires_at, created_at)`, `login_attempts(email, ip, at)`.
- **Passwords:** `scrypt` from `node:crypto` with a per-user salt, compared in constant time. No new dependency.
- **Cookie:** `__Host-session`, with 32 random bytes. Only its **SHA-256 hash** is stored. Flags: `HttpOnly; Secure; SameSite=Lax; Path=/`, and `Max-Age` of 7 days when "keep me signed in" is checked, otherwise a browser-session cookie.
- **Protection:**
  - Every `/api/*` handler calls `requireUser()` and returns `401` without a valid session.
  - Pages redirect to `/sign-in` (Next 16 `proxy.ts`, plus a check in the protected layout).
  - A `401` during streaming opens the "Session expired" modal (02-5).
- **CSRF:** `SameSite=Lax`, JSON-only bodies and an `Origin` header check on mutating routes.
- **Lockout:** 5 failures per email in 15 minutes gives a `429` with retry time (02-3).

### 3.2 AI streaming service (logged, resumable)
- **Tables:** `ai_runs(id, user_id, deck_id, kind, status, request jsonb, created_at, expires_at)` and `ai_steps(id, run_id, seq, kind, status, dump jsonb, created_at, expires_at)`.
- **Run ids:** the browser sends a `runId`, so a retried request doesn't create a duplicate run.
- **Best-effort logging:** a database failure never fails the stream (D7 in 03).
- **New NDJSON event** `{type: "step", stepId, kind, status, label, detail?}`. It's added to `aiStreamEventSchema` and drives the Activity timeline live (05) and the collapsible turn steps (06-5).
- **Reconnect and resume** (09-1, 09-2): the existing `resume()` and `retrySlide()` paths are reused. After a reload, the client reads the last unfinished run from `GET /api/runs?deckId=` and offers **Continue**.
- **Quotas:** a count of today's `ai_runs` per user before starting a run (09-7).
- **Retention:** a Vercel Cron job runs `DELETE … WHERE expires_at < now()` every day. Steps are deleted with their runs.

### 3.3 Real-time report updates
- **Table:** `decks(id, user_id, title, doc jsonb, version int, updated_at)`. The deck is stored as one JSON document and validated with `deckSchema` on every read.
- **Save path, reusing the existing architecture:**
  1. The client applies the `DeckOperation` locally, so the UI updates instantly, and queues it.
  2. A batched `POST /api/decks/:id/ops {baseVersion, operations[]}` goes to the server.
  3. The server loads the deck and **runs the same `applyOperation`** on each operation.
  4. It writes with `UPDATE … WHERE version = baseVersion`.
  5. On `409 Conflict`, the client refetches and re-applies its pending operations. The slide revision checks already make that safe.
- **AI edits** go through the same queue, so they're saved like manual edits and carry `runId` for the change summary and revert (06-7).
- **Save indicator:** Saving… → Saved → Offline · *n* changes waiting (05-1, 09-5).
- **Existing local decks:** imported into the account at first sign-in, if you confirm (Q5).

---

## 4. Task breakdown

Estimates are in engineer-days (ed), one full-stack engineer. **Must** is the minimum to cover the scope; **Should** can be cut if time is short.

| # | Task | Mock | Priority | Est. |
|---|---|---|---|---|
| **A** | **Foundation** | | | |
| A1 | Neon project, `DATABASE_URL`, Drizzle config, migrations, CI migration check | — | Must | 0.5 |
| A2 | Phase 1 schema (users, sessions, login_attempts, decks, ai_runs, ai_steps) + zod read-validators | — | Must | 0.5 |
| A3 | 7-day retention cron + test | — | Must | 0.5 |
| **B** | **Login** | | | |
| B1 | Sign-up and sign-in handlers (zod, scrypt), sign-out | 01 | Must | 1 |
| B2 | Cookie session (create, verify, expire) + `requireUser()` | 01 | Must | 0.5 |
| B3 | Page and API protection, 401 → session-expired modal | 02-5 | Must | 0.5 |
| B4 | Sign-in rate limit / lockout | 02-3 | Should | 0.5 |
| B5 | Auth UI: sign in, create account, error states, account menu | 01, 02 | Must | 1 |
| **C** | **AI streaming service** | | | |
| C1 | Run/step logging module (JSON dumps, best-effort, client `runId`) | — | Must | 1 |
| C2 | Hook logging into outline, generate and chat agents; emit `step` events | 05, 06 | Must | 1 |
| C3 | Activity tab + collapsible turn steps in chat | 05, 06 | Must | 1 |
| C4 | Reconnect, resume after reload, rate-limit countdown, failed-slide actions | 09-1…4 | Should | 1 |
| C5 | Per-user daily quotas | 09-7 | Should | 0.5 |
| **D** | **Real-time report updates** | | | |
| D1 | Server deck storage + `POST /ops` with optimistic versioning | — | Must | 1.5 |
| D2 | Client save queue, save indicator, conflict rebase, import local decks | 05-1, 09-5 | Must | 1.5 |
| D3 | Change markers, change summary card, per-change revert | 06 | Must | 1.5 |
| D4 | Live progress strip, follow-new-slides toggle, skeleton slides | 05 | Should | 1 |
| D5 | Cross-tab notice (BroadcastChannel) | 09-6 | Should | 0.5 |
| **N** | **Navigation shell (review 2)** | | | |
| N1 | Sidebar: expanded/rail, `⌘ \` toggle, remembered in a cookie, overlay in the editor, drawer under 1024 px | 03, 10 | Must | 1.5 |
| N2 | Recents: 10 latest decks, live status from run events, hover menu (rename, export, delete + confirm) | 03, 10 | Must | 1 |
| N3 | All presentations: `GET /api/decks` with search/filter/sort/paging, list + grid, time groups, row menu | 03b | Must | 1.5 |
| N4 | Home: greeting, prompt composer with settings, 3 recent cards + "View all" | 03 | Should | 1.5 |
| **Q** | **Quality** | | | |
| Q1 | Tests (Vitest + MSW): auth, ops endpoint, logging, retention; update existing tests | — | Must | 1.5 |
| | **Total: Must** | | | **≈ 17.5 ed** |
| | **Total: Must + Should** | | | **≈ 22.5 ed** |
| | *Optional: outline cards (04), report export (07/08)* | | | *+2 / +3* |

**Suggested order:** A → B → N1 → D1/D2 → N2/N3 → C1–C3 → D3 → Q1, then the Should items. Login and server
saving come first because the other features depend on knowing the user and the deck.

**Demo checkpoints:**
1. After B + N1: sign in and out, protected pages inside the sidebar shell.
2. After D2 + N3: edits persist across reloads and devices, and All presentations lists them.
3. After C3: the Activity timeline streams live.
4. After D3: AI changes are marked and revertable.

---

## 5. Acceptance criteria (Phase 1 done when…)

1. A new user can create an account, sign in, and is redirected to sign-in when the cookie is missing or expired. No API returns data without a session.
2. The sidebar works expanded and collapsed (mouse and keyboard) and remembers its state. Home shows exactly 3 recent presentations, and All presentations finds any deck by search, filter and sort.
3. Every deck change (manual or AI) is saved to Neon within about 1 s. It survives a reload and shows on another device after reload, and the save indicator is always accurate.
4. Every AI request creates a run with steps in Neon. The Activity timeline shows steps **as they stream**, and a dropped or reloaded generation can be continued.
5. Every AI change is marked on its slide, listed in the change summary, and can be reverted on its own.
6. No AI data is older than 7 days (cron job verified). Every JSON read from the database is validated before use.
7. The existing tests plus the new ones pass, and new UI is keyboard-operable with labelled controls.

---

## 6. Open questions

| # | Question | My assumption if you don't specify |
|---|---|---|
| **Q1** | Does the **7-day retention** apply only to AI data (prompts, AI responses, step logs), or also to **decks**? | AI data only. Decks are kept until the user deletes them; deleting decks after 7 days would lose users' work. |
| **Q2** | What does **"update reports in real time"** mean? (a) AI and manual edits appear live and autosave for the signed-in user; (b) also live sync across the user's tabs and devices; (c) multiple users editing together | **(a)**, plus a cheap cross-tab notice (D5). (c) is a much bigger project. |
| **Q3** | Is **report export (07/08)** part of Phase 1, or designed now and built next? | Next phase (+3 ed if included now). |
| **Q4** | Login details: open sign-up or **invite/allow-list only**? Is **password reset** needed? It requires an email provider. | Open sign-up, no password reset in Phase 1. |
| **Q5** | Should decks already saved in the browser (`localStorage`) be **imported** into the account at first sign-in? | Yes, once, with a confirmation. |
| **Q6** | What is the **time budget / deadline**? Must-only is ≈ 17.5 ed, Must + Should ≈ 22.5 ed (including the review 2 navigation). | Must first, then Should items as time allows. |
| **Q7** | Are the **Home composer (03, N4)** and **outline cards (04)** in Phase 1? | N4 yes, as a Should (it's the entry point to streaming). Outline cards come later. |
| **Q10** | Sidebar: should **Search** (`⌘K`) search titles only, or also slide content? Should Recents be **pinnable**? | Titles and slide text (Postgres full-text on the deck JSON). No pinning in Phase 1. |
| **Q8** | **PPTX**: you described it as a "deck PPT builder". Should PPTX export exist at all, and when? | Shown as "Planned" in the export dialog, built in a later phase. |
| **Q9** | **Daily AI quota** per user? | 10 generations and 100 chat turns per day. |
