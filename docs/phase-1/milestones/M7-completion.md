# M7: Hardening and hand-off, plus the Phase 1 summary (completion report)

Status: **✅ Phase 1 complete, ready for your final review** · Branch: `phase-1` · Plan: [05 §5](../05-timeboxed-delivery-plan.md)
Time box: 15 min · Actual: **≈ 18 min** (16:34 → 16:52 UTC). The production build issue below took the extra time.

## 1. Hardening done in M7

| Check | Result | Notes |
|---|---|---|
| **Production build** (`npm run build`) | ✅ (after a fix) | The build **failed without internet access**: `next/font/google` downloads Geist from Google Fonts at build time. **Fix:** Geist is now self-hosted from the official `geist` npm package (`next/font/local`, same font and CSS variable). Builds work offline (CI, Docker, air-gapped), and no Google request is made at build time. **New dependency: `geist`.** |
| Production refuses mock AI | ✅ | `AI_MODE=mock npm start` logs the refusal and answers every request with 500, so mock responses are never served in production |
| **Accessibility scan** (axe-core, WCAG 2.1 A/AA) of sign-in, Home, storyboard, editor + Activity, chat, All presentations, in **light and dark** | ✅ 0 issues, except 1 false positive | **Fixed:** the account menu button and the storyboard cards had names that didn't start with their visible text (WCAG 2.5.3). They're now named by their visible text. In dark mode, the storyboard's draft slides had low-contrast visual placeholders: they now use fixed colours on the always-white draft slide. **False positive:** on the sign-in page, two tilted miniature slides of the decorative showcase overlap (3.6 px text, `aria-hidden`), and axe measures one slide's text against the other's colour |
| **Keyboard** | ✅ | Storyboard layout and visual tiles are native radio groups: Tab reaches them and the arrow keys change the choice (checked in the smoke test). The card grid, plan panel, Activity runs (`<details>`), chat summary and filters all work from the keyboard |
| **Dark mode** | ✅ | [`m7/dark-storyboard.png`](m7/dark-storyboard.png), [`m7/dark-editor-activity.png`](m7/dark-editor-activity.png), [`m7/dark-all-presentations.png`](m7/dark-all-presentations.png) |
| All gates | ✅ | `npm test` **57 files / 308** · `npm run test:db` **6 files / 48** · typecheck 0 · lint 0 · build ✅ · no MSW warnings |

## 2. Hand-off smoke test (plan §5), run end to end in the browser

Run in mock mode against the local PostgreSQL, with a fresh account:

| # | Step | Result |
|---|---|---|
| 1 | Opening `/` while signed out goes to sign-in. Create an account, sign out, sign in again. A private window opening `/presentations` goes to sign-in | ✅ ✅ ✅ ✅ |
| 2 | The sidebar collapses with `Ctrl+\` and stays collapsed after a reload | ✅ |
| 3 | Draft an outline (5 slides, audience *Regional leads*) → storyboard → change slide 3's layout **from the keyboard** and its visual to Table → Generate | ✅ |
| 4 | While the slides are written, the **Activity** tab is open and lists the steps | ✅ |
| 5 | Edit a slide by hand, reload, and the edit is still there ([`m7/smoke-after-reload.png`](m7/smoke-after-reload.png)) | ✅ |
| 6 | `npm run db:psql`: `ai_runs` rows exist, kept **7 days**, linked to their presentation (including the outline run of a new presentation) | ✅ |
| 7 | The same flow in **live** mode (real Sarvam) | ⏳ **Needs you**: no Sarvam key was shared (decision D15), so this couldn't run here |

**10 / 10 automated checks passed.** Step 7 is the only thing left before Phase 1 is fully verified.

## 3. Phase 1 summary: what was delivered

| Milestone | Commit | What you get |
|---|---|---|
| Design | `de2403b` | Competitor analysis and UX audit (17 findings), execution data model with tested SQL, roadmap, Phase 1 and time-boxed plans, 11 mock screens |
| M0 / M1 / M1b | `259aa08` · `a7d61c8` · `b2d6ac7` · `eb354c4` | PostgreSQL 16 + Drizzle, validated JSON documents, 7-day AI data retention enforced by the database, **mock AI mode** so the app runs without a Sarvam key, database without Docker |
| M2 | `5f196b1` · `85ec012` · `936e020` | **Accounts and sign-in** (scrypt, `HttpOnly` session cookie). Every page and API route requires a signed-in user. Sign-in page with a slides showcase |
| M3 | `191f093` · `086fbe7` | **Real-time saving** of presentations to the account, with conflict handling (*Load latest / Keep my version*). Undo/redo are saved too |
| M4 | `17ed961` | **Navigation shell**: collapsible sidebar (`⌘\`), Recents, `⌘K` search, Home with 3 recent presentations, **All presentations** card grid |
| Add-on | `493caeb` | *Created by* / *Last edited by* filters (you, AI, people); reliable Home → editor handoff |
| M5 | `b144c64` | **Every AI request logged** (runs + steps with the model's structured response, 7 days). Live **Activity** tab, chat *Done in N s · K steps*, Recents dot |
| M6 / M6b | `550798c` · `175134a` | **Brief** (audience, tone, text length) used by every AI request. **Storyboard** outline review. **Outline drafts saved to the account** (*Continue outline*). Audience/tone chips and Audience filter |
| M7 | this commit | Offline-safe production build, accessibility and dark-mode fixes, smoke test, hand-off docs |

**Database migrations:** `0000_init`, `0001_retention_function`, `0002_deck_attribution`, `0003_planned_deck`. After pulling, run `npm run db:migrate`.

**Mock-driven UX findings addressed (01-competitor-analysis):** abandoned "Untitled" decks (UX-1, now outline drafts and the prompt-first Home), no visibility into AI work (Activity, step logs), outline review as a form (storyboard), no audience or tone control (brief), browser-only storage (accounts and server-side saving), and navigation/finding work (sidebar, search, filters).

## 4. Known issues and limitations at hand-off

| Item | Impact | Suggested next step |
|---|---|---|
| Live Sarvam mode not exercised in this environment | Mock responses go through the real agents and the recorded wire format, but the real model's answers weren't seen | Smoke test step 7 with your key |
| Drafting window | While an outline is being drafted (a few seconds), nothing is saved yet. Closing the tab then loses the request | Acceptable. A server-side draft job would remove it (backlog) |
| Slide writing runs in the open editor | Leaving the editor stops generation. The Recents dot shows only this tab's work | Background generation jobs (backlog) |
| The brief can't be edited on the storyboard | Use *Start over* (prompt and brief are kept) | Inline brief editing (~10 min) |
| Chat history and uploaded images stay in one browser | Only presentations sync between devices | Move chat and images to the server (Phase 2) |
| Production `AI_MODE=mock` answers 500 instead of exiting | Safe (never serves mock), but the process keeps running | Exit in `instrumentation.ts` if preferred |
| The axe false positive on the sign-in showcase | None (decorative, hidden from assistive technology) | — |
| Not built from the mocks | Ask-AI on the whole outline, outline versions, *Rework this slide with AI*, drag-to-reorder on the storyboard, report export (07/08), header progress pill | Phase 2 backlog (needs new AI endpoints) |

## 5. How to review and run it

```bash
git checkout phase-1 && npm ci
npm run db:up && npm run db:migrate
npm test && npm run test:db && npm run typecheck && npm run lint && npm run build
AI_MODE=mock npm run dev            # then SARVAM_API_KEY in .env.local and plain `npm run dev` for live mode
```

Where to look first: the `README.md` Phase 1 sections (*Accounts*, *Navigation*, *Saving*, *Storyboard and presentation brief*, *AI activity*), then `features/ai/hooks/outline-drafts.ts` + `use-generation.ts` (the planning flow), `services/ai/run-log.ts` + `steps.ts` (the execution log), and `services/db/schema.ts` (all tables).

**The code is packaged** as `handoff/ai-ppt-builder-phase-1.zip` (source without `node_modules`, `.next` and the local database) and `handoff/ai-ppt-builder-phase-1.bundle` (full git history: `git clone ai-ppt-builder-phase-1.bundle`). `handoff/` is not committed.
