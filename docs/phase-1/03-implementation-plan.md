# 03 — Implementation Plan: Milestones & Decisions

Status: **long-term roadmap.** Decisions D0, D2, D3, D4 and D14 were made in the first review. Phase 1 was delivered from [04](04-phase-1-plan.md) and [05](05-timeboxed-delivery-plan.md) (decision log up to D15 in 04). **Phase 2** (multi-provider AI, model choice, evaluation pipeline) is planned as a **time box of under 5 hours** in [06](../phase-2/06-phase-2-plan.md); the full proposal with decisions **D16–D27** is kept as [old-Plan.md](../phase-2/old-Plan.md). See §3.1 below for how both fit this roadmap.
Inputs: [01 Competitor analysis & UX audit](01-competitor-analysis.md) · [02 Execution data model](02-execution-data-model.md)

---

## 1. Approach

- **Milestone-gated.** Each milestone ends with a demo and a go/no-go review. Decisions are grouped
  by the milestone that needs them, so we only decide what's blocking the next step.
- **Measure before and after.** M2 (the execution log) gives us the numbers that show whether the UX
  work helped. M1 is frontend-only so it can start right away, **in parallel with M2**.
- **Keep the architecture.** Everything still goes through `DeckOperation → applyOperation`. New AI
  features reuse the existing tools and stream protocol, and the renderer stays pure.
- **Keep the existing quality bar.** Zod at every boundary, Vitest + RTL + MSW tests per feature,
  keyboard access and labelled controls for every new UI.

### Success metrics (baseline captured at the end of M2, then tracked per milestone)

| Metric | Definition | Source |
|---|---|---|
| Time to first slide | Prompt submitted → first `slide.add` applied | `ai_runs`, `ai_run_events` |
| Outline acceptance | % of outline items approved unchanged (title/layout/visual) | Q4 |
| Generation success | % of `slide_generate` steps succeeded on attempt 1 / overall | Q5, Q6 |
| AI edit retention | % of AI operations **not** undone or overwritten within 2 min | `deck_operations` (M5); client event before that |
| Conflict loss | % of emitted AI operations skipped client-side | Q7 |
| Activation | % of new decks that reach ≥ 3 slides **and** an export/present | client analytics (D13) |

---

## 2. Decisions required before we implement

Each decision lists the options, my recommendation, and the milestone that's blocked until it's made.

| ID | Decision | Options | Recommendation | Blocks |
|---|---|---|---|---|
| **D0** | **Product positioning**: the brief says *report builder*, the code is a *presentation* builder | (a) Decks only · (b) Reports only · (c) Decks now, report view later on the same block model | **(c)**. Keep the block schema renderer-agnostic; spike a report renderer in M6 | M0 |
| **D1** | **Who owns the deck data** | (A) Browser owns decks; server logs runs only · (B) Server-owned decks + operation log · (C) Local-first sync engine (Yjs/Replicache) | **A in M2, then B in M5.** C is overkill without real-time collaboration | M2, M5 |
| **D2** | **Identity** | (a) Anonymous signed cookie · (b) Auth provider (Auth.js / Clerk / Supabase Auth) · (c) Both: anonymous first, "claim" on sign-up | **(c)**: anonymous in M2 (enough for quotas and ownership), real auth in M5 (needed for multi-device and sharing) | M2, M5 |
| **D3** | **Database host + access layer** | Host: Neon (Vercel Marketplace) · Supabase (Postgres + Auth + Storage) · other managed PG. Access: Drizzle · Prisma · raw SQL | **Neon + Drizzle** if D2 → Auth.js/Clerk. **Supabase + Drizzle** if we also want its Auth and Storage (uploads leave IndexedDB). Drizzle: TS-first, close to the SQL in `sql/`, small runtime on serverless | M2 |
| **D4** | **Storing prompts and user content** (privacy) | (a) Full messages, 30-day TTL · (b) Hashes + metadata only · (c) Sampled (e.g. 10%) full messages | **(a)** with an in-app notice. Aggregates kept forever. Revisit before real customer data | M2 |
| **D5** | **Stream-event granularity** | Store all events · all except `message_delta` · none | **All except `message_delta`**, since the final `message` is enough to replay | M2 |
| **D6** | **How AI edits are applied** | (a) Apply immediately (today) · (b) Always preview → accept/reject · (c) Hybrid: immediate for 1-slide edits, preview for multi-slide or destructive changes | **(c)**, with a setting. Decide *after* M2 shows the real conflict/undo rates (Q7) | M3 |
| **D7** | **If execution logging fails** | Best-effort (never fail the user request) · Strict | **Best-effort** for the log; **strict** for deck writes once decks are server-owned (M5) | M2 |
| **D8** | **How the browser reports applied/skipped outcomes** | New `POST /api/runs/:id/outcomes` at end of run · piggyback on the next request · don't report | **New endpoint**, batched, `sendBeacon` on unload | M2 |
| **D9** | **Quotas on the public URL** | Numbers per anonymous owner per day | Proposal: **10 outlines, 10 generations, 100 chat turns per day**; raised after sign-in | M2 |
| **D10** | **PPTX export approach** | (a) Native objects (pptxgenjs: text, tables, native charts) · (b) One image per slide · (c) Native + image fallback | **(c)**: editable text, tables and bar/line/pie charts; image fallback for sankey/sunburst/treemap | M4 |
| **D11** | **Image source** | Openverse only (today) · + Unsplash/Pexels API · + AI image generation | **Openverse + one curated stock API**. AI images deferred (cost, latency, review) | M6 |
| **D12** | **How quick actions run** | (a) Through the chat agent with a templated instruction (`trigger=quick_action`) · (b) Dedicated endpoints | **(a)**: reuses the tools, revision checks, streaming and logging; shows up in chat as a compact entry | M3 |
| **D13** | **Product analytics** (client events: dashboard → create → export) | None · self-hosted (PostHog) · Vercel Analytics | **PostHog or Vercel Analytics**. Needed for the *activation* metric only | M1 |
| **D14** | **Team, budget and scope of this engagement** | Which milestones, how many engineers, design support? | Need your input. Estimates below assume **1 full-stack engineer + part-time design** | M0 |

**Also to confirm:** `docs/ImplementationPlan.md` refers to a `.claude/` rules folder (architecture,
coding standards, testing, UI). It **isn't in the uploaded zip**. If it exists, please share it so new
work follows the same conventions.

---

## 3. Milestones

Estimates are in **engineer-days (ed)** with a range, for one full-stack engineer. Design time is separate.

```mermaid
flowchart LR
  M0["M0 Verify & decide"] --> M1["M1 Faster start &<br/>visible generation<br/>(frontend)"]
  M0 --> M2["M2 Execution log DB<br/>(backend)"]
  M2 --> M3["M3 Trustworthy<br/>AI editing"]
  M0 --> M4["M4 Present & export"]
  M2 --> M5["M5 Cloud decks,<br/>history & sharing"]
  M5 --> M6["M6 Differentiators"]
```

With **one engineer**, the order is M0 → M1 → M2 → M3 → M4 → M5. With **two**, Track A (M1 → M4 → M3)
and Track B (M2 → M5) run in parallel, and M3 starts once M2 is done.

### M0: Verify & decide (2–3 ed) · *gate for everything*
- **Scope:** hands-on check of Gamma, Copilot PPT, Canva and Beautiful.ai with the same 3 test
  prompts; update the ⚠ rows in 01. Low-fi wireframes for: dashboard "Create with AI", outline
  cards, quick-action menu, change summary card, activity timeline. Decide D0–D5, D7–D9 and D14.
- **Exit:** decisions recorded in this file; wireframes approved.

### M1: Faster start & visible generation (6–9 ed) · *frontend only, no blocked decisions except D13*
| Item | Finding | Notes |
|---|---|---|
| "Create with AI" prompt on the dashboard; deck created when the outline is approved; empty untitled decks cleaned up | UX-1 | Dashboard reuses `PromptForm`; routes to the editor in outline review |
| Generation settings: audience, tone, density, language, image on/off | UX-3 | Added to `outlineRequestSchema` + prompts; `generationPromptSchema` unchanged |
| Outline as compact cards with drag reorder (dnd-kit), "Regenerate outline with feedback" | UX-6 | Keyboard reorder kept |
| Follow newest slide during generation + skeleton placeholders for pending items | UX-5 | Toggle "Follow"; `aria-live` announcements |
| "Add slides with AI" in `AddSlideMenu` for non-empty decks | UX-2 | API already supports `afterSlideId` |

**Exit criteria:** new deck → first slide in ≤ 2 clicks after typing a prompt; all new flows keyboard-operable; tests for each.
### M2: Execution log database (8–12 ed) · *needs D1-A, D2, D3, D4, D5, D7, D8, D9*
| Item | Notes |
|---|---|
| Provision Postgres, Drizzle schema from `sql/001`, migrations in CI, `run-tests.sh` in CI | Preview DB per Vercel preview deployment |
| Anonymous owner cookie (signed, httpOnly) | D2 |
| `services/db/execution-log.ts` + hooks in routes/agents (see 02 §5.1); client-supplied `runId` | Best-effort, batched per step |
| Schema registry + prompt registry generated at build; CI hash check | 02 §6.2 |
| `POST /api/runs/:id/outcomes` + client reporting | D8 |
| `image_search_cache` replaces the in-memory Map | UX-17 |
| Quotas (`owner_daily_usage`) with friendly "limit reached" UI | UX-16, D9 |
| Sweeper + retention crons (Vercel Cron) | Q9, D4 |
| Persist outlines; "Resume generation" banner on reopen | UX-11 (partial), UX-15 |
| Internal quality page (Q5–Q8), behind an env flag | Baseline for metrics |

**Exit criteria:** 100% of AI requests produce a run with steps and outputs; DB overhead p95 < 50 ms per step; a **chaos test with the DB down still serves AI requests**; baseline metrics captured.
### M3: Trustworthy AI editing (8–11 ed) · *needs D6, D12; uses M2*
| Item | Finding |
|---|---|
| **Quick actions** on the canvas toolbar and slide menu: Shorten · Expand · Formal/Casual · Turn into table · Add chart · Regenerate slide · Suggest layout | UX-8 |
| **Change summary card** per AI turn: changed slides with jump links, ✨ markers on thumbnails, **revert this change** (per change group) | UX-7 |
| Preview-before-apply for multi-slide/destructive edits (if D6 = c) | UX-7 |
| **Activity timeline** in chat, live from stream events and replayed from `ai_run_events` | UX-12 |
| 👍/👎 on AI turns and generated slides → `ai_feedback` | — |
| "Illustrative data" badge on AI-invented charts until edited | UX-13 (partial) |

**Exit criteria:** the top 5 edit intents can be done without typing; users can see and revert every AI change; conflict-loss rate compared to the M2 baseline.
### M4: Present & export (7–10 ed) · *needs D10*
| Item | Finding |
|---|---|
| Present mode: fullscreen, arrows/space/Esc, slide counter, presenter view with notes | UX-9 |
| PPTX export (native text/tables/charts, image fallback) | UX-10 |
| Export the whole deck as PNG zip | UX-10 |

**Exit criteria:** PPTX opens and stays editable in PowerPoint, Keynote and Google Slides for all 5 layouts and all 12 chart types (fallback verified).
### M5: Cloud decks, history & sharing (12–16 ed) · *needs D1-B, D2 auth*
| Item | Finding |
|---|---|
| Auth + claim anonymous data | D2 |
| Server-owned decks: `deck_operations` log, optimistic client with revision checks (already in the domain) | UX-11 |
| One-time import from localStorage/IndexedDB; uploads move to object storage | UX-11 |
| Version history from `deck_snapshots` ("Before AI: *make it formal*") | UX-11 |
| Chat history server-side + rolling summaries (`chat_summaries`) | README known issue |
| Read-only share link | Competitive gap |

**Exit criteria:** the same deck opens on two devices; a reload never loses an outline, chat or deck; version restore works across AI and manual edits.
### M6: Differentiators (scoped after M5, 15+ ed)
Brand kit (UX-14) · source material: paste, upload, URL → summarize step (UX-4) · real-data charts from
pasted CSV (UX-13) · report renderer spike (D0-c) · optional AI images (D11).

### Summary

| Milestone | Effort (ed) | Depends on | Main decisions |
|---|---|---|---|
| M0 Verify & decide | 2–3 | — | D0, D14 + early ones |
| M1 Faster start | 6–9 | M0 | D13 |
| M2 Execution DB | 8–12 | M0 | D1–D5, D7–D9 |
| M3 Trustworthy AI editing | 8–11 | M2 | D6, D12 |
| M4 Present & export | 7–10 | M0 | D10 |
| M5 Cloud decks | 12–16 | M2 | D1-B, D2 |
| M6 Differentiators | 15+ | M5 | D11, D0 |
| **M0–M4 (recommended first commitment)** | **31–45** | | |

### 3.1 Phase 2 in this roadmap (added 2026-11-17)

Phase 1 delivered a thin slice of M1, M2 and M5 (login, server-side decks, logged AI runs, Activity, storyboard).
Phase 2 is a new track that this roadmap didn't have: **AI provider choice and measured AI quality**.

| Full Phase 2 milestone ([old-Plan §4](../phase-2/old-Plan.md#4-milestones)) | Effort (ed) | Relation to this roadmap |
|---|---|---|
| P2-M0 Verify & decide | 1.5–2 | Same approach as M0: verify provider facts before deciding |
| P2-M1 / P2-M2 Provider layer, Groq + Gemini | 5–7 | New. Removes the single-provider risk in §4 (Sarvam 40 req/min) |
| P2-M3 Quality analyser | 3–4 | Builds on M2's run log; gives the quality dashboard (Q5–Q8) a per-deck score |
| P2-M4 Evaluation pipeline | 4–6 | Turns M2's "measure before and after" into repeatable, per-model evidence |
| P2-M5 Model selection UX | 3–4 | New |
| P2-M6 Quality tab with *Fix with AI* | 2–3 | Shares M3's quick-action path (D12): a fix is a chat turn through the same tools |
| P2-M7 Hardening & hand-off | 1.5–2 | — |
| **Phase 2 total** | **20–28** | Decisions D16–D27 in [old-Plan §5](../phase-2/old-Plan.md#5-decisions-needed) |

**Time box first (updated 2026-11-17):** the build now starts with the [under-5-hour slice in 06](../phase-2/06-phase-2-plan.md): the three providers configurable with their models from the environment, a model chooser in the prompt form and chat, `npm run eval` with 10 cases and a judge model set in the environment, and an evaluation dashboard for users (added in review 2). The rest of the table above is its backlog ([06 §7](../phase-2/06-phase-2-plan.md#7-backlog-from-the-old-plan)).

The remaining roadmap items (M3 quick actions and change summary, M4 present mode and PPTX, M5 sharing and version
history, M6 differentiators) are unchanged and can follow Phase 2.

---

## 4. Risks

| Risk | Mitigation |
|---|---|
| DB writes add latency to streaming | Batch per step, `after()` for finalisation, best-effort (D7); measured in M2 exit criteria |
| Schema drift makes stored outputs unreadable | Versioned schema registry + CI hash check |
| Storing user prompts is a privacy liability | D4 TTL, blob deletion, cascade on deck delete, in-app notice |
| Quick actions raise AI cost and rate-limit pressure (Sarvam 40 req/min) | Quotas (M2), concurrency guard per owner, reasoning off for simple rewrites. **Phase 2** adds Groq and Gemini with Auto fallback to another provider ([07 §5.3](../phase-2/07-genai-stack-and-providers.md#53-fallback-decision-d19)) |
| PPTX fidelity for exotic charts | D10 fallback to images; explicit test matrix |
| Server-owned decks (M5) break the offline/local feel | Optimistic client and local cache stay; server is the source of truth, and the revision checks already exist |
| Competitor facts out of date (no live browsing while drafting) | M0 hands-on verification before any decision uses them |

---

## 5. Proposed review agenda (45 min)

1. **D0: deck vs report** (5 min). This changes what we compare against and what we build in M6.
2. Walk through the UX audit in 01 §4. Agree on the top 5 (10 min).
3. DB design in 02: tiers, write path, retention (15 min). **Decide D1–D5, D7–D9.**
4. Milestones and effort: confirm scope and team (D14), and whether M1 and M2 run in parallel (10 min).
5. Open items: `.claude/` rules folder, analytics choice (D13), who verifies the ⚠ competitor rows (5 min).
