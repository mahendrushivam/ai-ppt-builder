# M5: Logged AI streaming and the Activity tab (completion report)

Status: **✅ complete, ready for review** · Branch: `phase-1` · Plan: [05 §3](../05-timeboxed-delivery-plan.md) · Mocks: 05 (live generation / Activity), 06-5 (chat summary)
Time box: 30 min · Actual: **≈ 32 min** (14:26 → 14:58 UTC). That's 2 minutes over the box, but the schedule is still well ahead overall.

**Checkpoint C: every AI request is visible and stored.** ✅ Outline drafts, slide generation and chat turns each create a run with its steps. You can see them live in the editor, and they're saved in PostgreSQL for 7 days.

## Done criteria

| Criterion (from plan) | Result | Evidence |
|---|---|---|
| The browser chooses the `runId` | ✅ | `x-run-id` header (UUID) on every outline, generate and chat request, plus `x-deck-id`. The server accepts only well-formed values and makes up its own id otherwise |
| One run plus JSON step dumps per request, best-effort, 7-day expiry | ✅ | `ai_runs` / `ai_steps` (M1 schema). Each step dump has the **model's structured response**: the raw tool arguments, whether they passed validation, the validation errors, the attempt count, the resulting operation, timing and parent step. A database failure never fails the AI request (tested) |
| `step` NDJSON event | ✅ | `{seq, parentSeq?, kind, status, label, detail?, durationMs?, attempts?}`, validated in the browser like every other event |
| Live **Activity** tab | ✅ | The editor's side panel now has **Activity · AI chat · Slide settings**, and it switches to Activity when slide writing starts ([`m5/2-live-generation-activity.png`](m5/2-live-generation-activity.png)) |
| Chat turn summary (06-5, first to go if time ran short) | ✅ | "Done in 2.2 s · 4 steps" under each message; click it to see the steps ([`m5/5-chat-run-summary.png`](m5/5-chat-run-summary.png)) |
| Live status in Recents (deferred from M4) | ✅ (this tab) | A pulsing dot shows next to a presentation while the AI works on it |
| Nothing broken | ✅ | `npm test` **55 files / 292** · `test:db` **6 files / 47** · typecheck 0 · lint 0 · no MSW warnings |

## What you see

| Screenshot | Shows |
|---|---|
| [`1-outline-run-in-activity.png`](m5/1-outline-run-in-activity.png) | The outline drafted from Home is already in Activity: *Drafting the outline (4 slides) · 1.4 s · 4 slides planned* |
| [`2-live-generation-activity.png`](m5/2-live-generation-activity.png) | **This run** while slides are being written. Done slides have a ✓ and their time, the image search appears as a sub-step ("Image search unavailable": there's no internet in the sandbox), the current slide has a spinner and *working…*, and the remaining slides show *waiting* |
| [`3-generation-finished.png`](m5/3-generation-finished.png) | The same run after it finished. The outline run is listed under **Earlier runs** |
| [`4-earlier-run-expanded.png`](m5/4-earlier-run-expanded.png) | An earlier run opened to show its steps |
| [`5-chat-run-summary.png`](m5/5-chat-run-summary.png) | The chat summary opened: a round, the change it made (as a sub-step), and the check round |
| [`6-after-reload-from-server.png`](m5/6-after-reload-from-server.png) | After a reload, everything comes from the **server's log** |
| [`7-step-states-fixed-failed-skipped.png`](m5/7-step-states-fixed-failed-skipped.png) | The other step states. This run was inserted into the database to show them, because the mock AI always succeeds: **fixed automatically** (amber, with what was fixed), **failed** (red, with the reason), **skipped** (grey, "Stopped") |

Status is never shown by colour alone. Every icon has a text label for screen readers ("Done after an automatic fix: Slide 1 · …"). Earlier runs use native `<details>`, so they open with the keyboard. The spinner and the pulsing dot don't animate when reduced motion is on.

## How it works

```
browser                                     server
newRunContext(deckId) ──x-run-id, x-deck-id──▶ runIdentity(request) → openRunLog (ai_runs row, best-effort)
                                              agents call steps.start(kind, label) / step.finish({status, output, …})
activity store ◀── {type:"step", step} ─────── createSteps: emit the event + saveStep (ai_steps row, JSON dump)
  ├─ Activity tab (live runs + GET /api/decks/:id/runs, merged by run id)
  ├─ chat summary (run linked to the user's message)
  └─ Recents dot (runs still running)
                                              route: log.finish(succeeded | partial | failed | cancelled)
```

- **Steps recorded:** `outline_draft` (one per outline), `slide_generate` (one per slide), `image_resolve` (a sub-step of its slide or change), `chat_round` (one per model round), `tool_call` (a sub-step of its round, labelled with what it did, e.g. "Deleted slide 3.").
- **"Fixed automatically"**: the step succeeded on the 2nd attempt. The detail is the first validation error in plain words. If it still fails after 2 attempts, the step is *failed* and says why.
- The outline request isn't streamed, so the browser shows its single step itself. The server logs the same step, including the model's answer.
- The Activity tab shows the runs started in this tab live, because it received every step as it happened. It adds the runs the server kept (earlier sessions, other tabs) and never shows a run twice. `GET /api/decks/:id/runs` never returns the model's raw output.

## Please check

| Item | What I did | Your call |
|---|---|---|
| **Run names** | Named after what was asked: *Outline: "…"*, *Write 4 slides*, *Chat: "…"*. The browser and the server use the same wording | OK, or would you prefer past tense ("Wrote 4 slides")? |
| **Where the chat summary appears** | Between your message and the AI's reply, collapsed. It appears for answers from this session. After a reload, the chat history (still saved in the browser) doesn't show it, but the Activity tab has the same runs | OK? Showing it after a reload too would mean loading runs in the chat |
| **Recents dot** | Only for work in **this tab**. Generation runs inside the open editor, and leaving the editor stops it, so other tabs or devices can't be working on the deck | Running generation in the background (so you can leave the editor) is a larger change. I propose it for the backlog |
| **Mock 05 extras not built** | The progress bar in the header, *Follow new slides*, and the *Generating · 4 of 8* header pill | The existing progress card above the canvas already covers these. Add them in M7 polish if you want them |

## Found and fixed during M5

| Found | Fix |
|---|---|
| An outline drafted from **Home** could be logged without its presentation: the run starts before the new deck's first save arrives | When the run ends, the server links it to the deck if the deck has been saved by then (tested). This only matters if the deck's first save takes longer than the whole outline. With the real model the outline takes 5–20 s and a save takes well under 1 s |
| The "logging is best-effort" DB test accepted either outcome | Replaced. A database that throws on every call still produces a complete slide stream, and `openRunLog` returns `null` when no database is configured |
| Run kinds and statuses were defined twice (browser and database) | A test checks that both lists match |
| Instant steps showed "0.0 s" | Durations under 0.1 s are hidden |

## What changed

| Area | Files |
|---|---|
| Server logging | `services/ai/run-log.ts` (runs, best-effort, deck linked at start or end), `services/ai/steps.ts` (steps streamed and saved, "fixed automatically"), `services/ai/run-history.ts` + `app/api/decks/[deckId]/runs/route.ts` |
| Agents | `forced-tool-call.ts` (`onAttempt`), `outline-agent.ts`, `slide-generator.ts` (+ image sub-steps), `chat-agent.ts` (rounds + tool calls); routes `outline`, `generate`, `chat` |
| Protocol | `step` event and `aiStepSchema` (`stream-protocol.ts`); `AI_RUN_KINDS` / `AI_RUN_STATUSES` (`features/ai/types.ts`); dump `detail` / `parentSeq` (`services/db/documents.ts`) |
| Browser | `services/ai/api/api.ts` (`RunContext`, `fetchPastRuns`), `use-activity-store.ts`, `use-deck-activity.ts`, `use-generation.ts`, `use-chat.ts` (the run is linked to the message; `runId` is optional in saved chats, so older chats still load) |
| UI | `ActivityPanel.tsx`, `RunSteps.tsx` (shared step list), `ChatPanel.tsx` (summary), `DeckEditor.tsx` (Activity tab), `Sidebar.tsx` (Recents dot) |
| Tests | `ActivityPanel.test.tsx` (4), Activity during generation (`DeckGeneration.test.tsx`), chat summary (`ChatPanel.test.tsx`), Recents dot (`AppShell.test.tsx`), step reporting (`slide-generator.test.ts`), run headers from Home (`queued-draft.test.tsx`), `run-log.db.test.ts` (6). Test helpers: `mockPastRuns`, and the AI route mocks now record the run headers |
| Docs | README: *AI activity (Phase 1)* and the *Run log* row in the AI pipeline table |

No new migration: M5 uses the `ai_runs` / `ai_steps` tables from M1.

## Try it

```bash
git pull && npm ci
npm run db:up && npm run db:migrate
AI_MODE=mock npm run dev
# Home → describe a deck → Draft outline → Generate: the Activity tab fills in step by step.
# Ask the chat "make slide 2 more concise", then open "Done in … · N steps".
npm run db:psql -- -c "select kind, status, expires_at - created_at as kept from ai_runs order by created_at desc limit 5"
```

## Next: M6, storyboard outline review (20 min)

This replaces today's outline form with mock 04: a grid of draft slide previews, and a side panel for the selected slide (layout wireframes, visual tiles, key points), with up/down reordering. I also propose the **generation settings** (audience, tone, length) on the Home prompt. They enable the persona chips and the Audience filter from mock 03b. And the deck would only be created when the outline is approved. **Decision needed:** should the generation settings go in M6 (about 15 min more), or in the backlog?
