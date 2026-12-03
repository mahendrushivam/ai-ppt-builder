# M6: Storyboard outline review + presentation brief (completion report)

> **Update after your M6 review (M6b, 16:16 → 16:35 UTC): outline drafts are now saved to the account.** You chose option 4. Instead of living only in the tab until Generate, a presentation is saved as an **outline draft** as soon as its outline arrives, and every storyboard edit is saved. Outline drafts are marked *Outline* in Recents and have an *Outline draft* card with **Continue outline →** ([`m6/7-outline-draft-saved.png`](m6/7-outline-draft-saved.png), [`m6/8-continue-outline-card.png`](m6/8-continue-outline-card.png)). See [M6b below](#m6b-outline-drafts-saved-to-the-account). Rows below that said "created only on approval" describe the first version.

Status: **✅ complete, ready for review** · Branch: `phase-1` · Plan: [05 §3](../05-timeboxed-delivery-plan.md) · Mocks: 03 (Home prompt), 03b (persona chips, Audience filter), 04 (storyboard)
Time box: 20 min, plus 15 min for the brief you approved · Actual: **≈ 30 min** (15:43 → 16:13 UTC)

**Your decisions from the M5 review, applied:** run names kept · the chat summary stays session-only · the Recents dot in other tabs and the "Created by" question are skipped · **tone, length and target audience added** (this milestone). Everything is also documented in the app's [README](../../../README.md) (*Generate a deck from a prompt*, *Presentations and storage*, and the new *Storyboard and presentation brief* section).

## Done criteria

| Criterion | Result | Evidence |
|---|---|---|
| **Brief on the prompt**: slides, audience, tone, length (mock 03) | ✅ | Home and the empty-deck prompt: **Slides · Audience** (free text with suggestions) **· Tone** (Neutral, Formal, Friendly, Persuasive) **· Text per slide** (Brief, Balanced, Detailed) ([`m6/1-home-brief.png`](m6/1-home-brief.png)) |
| The brief changes what the AI writes | ✅ | Outline: key points per slide (Brief 2–3, Balanced 2–5, Detailed 3–6). Slides: bullets per block and words per bullet, tone and audience. Chat: the deck description includes the brief. The mock AI follows it too (title slide *"Prepared for Leadership"*, short bullets for Brief) |
| **Storyboard** (mock 04): draft slide grid; select → side panel with layout tiles, visual tiles, key points; reorder with buttons | ✅ | [`m6/3-storyboard.png`](m6/3-storyboard.png), [`m6/4-storyboard-slide-edited.png`](m6/4-storyboard-slide-edited.png). Stepper *Describe → Review outline → Generate*, brief chips, footer *"8 slides · 1 chart · 2 tables · 1 image"* |
| **The presentation is created only when the outline is approved** | ✅ | During Describe and Review it's a **Draft** in the tab (no save request was sent before Generate, checked in the browser). Generate creates it with its title and brief ([`m6/5-generated.png`](m6/5-generated.png)) |
| Persona chips on cards + **Audience filter** (mock 03b) | ✅ | Audience and tone chips next to *Created with AI*. The Audience filter lists the audiences in use (case-insensitive). The toolbar still fits on one row: Sort moved next to *New presentation* ([`m6/6-all-presentations-chips.png`](m6/6-all-presentations-chips.png)) |
| Nothing broken | ✅ | `npm test` **57 files / 304** · `test:db` **6 files / 48** · typecheck 0 · lint 0 · no MSW warnings |

## How it works

- **The brief is part of the deck:** `deck.brief = { audience, tone, length }`, saved in the deck document with the rest. It's optional, so blank decks and older decks are untouched and **no deck migration** is needed. A blank deck that gets generated later receives its brief through a new `deck.setBrief` operation, like every other change (and Undo reverts it with the run).
- **Requests:** `outline` and `generate` accept `brief`; requests without one get the default. Stored AI runs from before M6 still read fine (tested). `brief-guidance.ts` is the only place that turns a brief into prompt text.
- **Storyboard state survives a reload.** The outline under review is kept in `sessionStorage` and validated when read back ([screenshot 4 → reload → same edits](m6/4-storyboard-slide-edited.png)).
- **Activity keeps the outline.** The outline run happens before the presentation exists, so the run records the planned id (`ai_runs.planned_deck_id`, **migration `0003_planned_deck`**). It shows in the new presentation's Activity right away, and is linked to the deck when the first save lands (tested, including that another user's run with the same id is never linked).

## Please check

| Item | What I did | Your call |
|---|---|---|
| **"Length" means text per slide** | Length = **Brief / Balanced / Detailed** (how much text on each slide). The **number of slides** is a separate control, as before | OK? Or did you mean the number of slides only? |
| **Audience is free text** with suggestions | Typing *Procurement* or *HR leads* works, like the mock's chips | OK, or should it be a fixed list? |
| **The brief can't be edited on the storyboard** | It's shown as chips. To change it, use *Start over* (the prompt and brief are kept). After generating, you can ask the chat, which respects the saved brief | Add inline brief editing to the storyboard? (~10 min, it would apply to the slides, not to the already drafted outline) |
| **A Draft isn't listed anywhere** | The Draft exists only in the open tab until Generate. Closing the tab discards it (nothing was saved) | OK? The alternative is saving drafts to the account, with a "Continue outline" card as in mock 03b |
| **Mock 04 extras not built** | *Ask AI to change the whole outline*, outline versions (v2 · Your edits), *Rework this slide with AI*, preview theme, drag-to-reorder | Reorder uses buttons (keyboard friendly). The AI-rework features need a new AI endpoint, so I suggest the backlog |

## Found and fixed during M6

| Found | Fix |
|---|---|
| A new presentation's outline run was missing from its Activity (the tab loaded runs before the first save linked them) | The runs list also includes the user's runs for the planned id (tested) |
| The tone guidance in the prompts didn't start with the tone's name, so the mock AI couldn't read "friendly" | The tone guidance now starts with the tone's name, and a test covers all three parts of the brief |
| *"Title"* was both the slide title field and a layout tile, so screen readers heard two "Title"s | The field is now **Slide title** |
| The storyboard footer summary sat under the dev-only *Mock AI* badge | The summary moved next to *Start over* |
| The All presentations toolbar wrapped to 2 rows with the new Audience filter | The filters are compact pills, and Sort moved next to *New presentation* |

## What changed

| Area | Files |
|---|---|
| Deck model | `features/deck/utils/schema.ts` (`deckBriefSchema`, `TONES`, `TEXT_LENGTHS`, `deck.brief`, `deck.setBrief`), `operations.ts`, `types.ts`, `labels.ts`, `create.ts` (`newDeckId`, `id` / `brief` options) |
| AI | `features/ai/utils/brief-guidance.ts` (new), `stream-protocol.ts` (`brief` on outline/generate), `deck-context.ts`; agents `outline-agent.ts`, `slide-generator.ts`, `chat-agent.ts`; `services/ai/mock/mock-model.ts` |
| Storyboard | `Storyboard.tsx`, `OutlineSlidePreview.tsx` (new); `OutlineReview.tsx` removed; `PromptForm.tsx` (brief controls), `DeckGenerator.tsx`; `features/ai/utils/saved-review.ts`, `outline-editing.ts` (`addOutlineItem(after)`, `draftTitle`) |
| Created on approval | `use-generation.ts` (`hasPendingDraft`, review kept in sessionStorage, deck created in `generate()`), `HomePage.tsx` (no deck until approval), `features/editor/components/PlanningView.tsx` (new), `DeckEditor.tsx` |
| Database | `services/db/schema.ts` + `drizzle/0003_planned_deck.sql` (`ai_runs.planned_deck_id` + partial index), `run-log.ts`, `run-history.ts`, `services/db/decks.ts` (links planned runs on first save) |
| Cards and filters | `PresentationCard.tsx` (audience and tone chips), `AllPresentations.tsx` (Audience filter, compact pill selects), `features/decks/utils/audience.ts` (new) |
| Tests | `NewPresentation.test.tsx` (3: draft → approve → created with brief; reload keeps edits; blank instead), `Storyboard.test.tsx` (2), Home (brief sent, nothing created), All presentations (chips + Audience filter), operations (`deck.setBrief`), schema (brief), deck context, outline agent (prompt), mock brief, run-log DB (planned run linking) |
| Docs | README (features, storage, new M6 section, data-flow diagram now shows PostgreSQL, limitations), `docs/ux-improvement/README.md` status |

## Try it

```bash
git pull && npm ci
npm run db:up && npm run db:migrate      # applies 0003_planned_deck
AI_MODE=mock npm run dev
# Home → describe → Audience "Leadership", Tone "Formal", Text "Brief" → Draft outline
# Storyboard: select slide 4 → Two columns + Chart + a key point → reload (edits kept) → Generate
# All presentations: chips and the Audience filter
```

## Next: M7, hardening and hand-off (15 min)

I'll run the §5 hand-off smoke test end to end, do a final accessibility and dark-mode pass, update the docs (phase-1 summary, known issues), and make the final commit. Then I'll share the code for your review.

---

## M6b: Outline drafts saved to the account

| Criterion | Result | Evidence |
|---|---|---|
| A drafted outline is saved to the account, with no slides yet | ✅ | `deck.plan` (prompt, slide count, brief, editable outline) saved through a new `deck.setPlan` operation, synced like any change. Checked in the browser: a save request right after the outline arrived |
| Every storyboard edit is saved; you can leave and come back | ✅ | Edited slide 3, went to All presentations, then **Continue outline →**, and the edit was there (`NewPresentation.test.tsx`: "keeps the storyboard and its edits when the editor is opened again") |
| Listed as a draft | ✅ | Card: *Outline draft* badge, first planned slide as the thumbnail, *"Outline · 6 slides planned"*, **Continue outline →**. Counted under *Drafts*. Recents: *Outline* tag |
| The draft is saved even if the editor is closed before the outline arrives | ✅ | Drafting moved to `features/ai/hooks/outline-drafts.ts`, a queue independent of the editor (test: "a draft is saved even when the editor was closed before the outline arrived") |
| Generate turns the draft into the presentation | ✅ | One undoable run: the plan is removed, the title and brief are set, and the slides are written. **Undo brings the storyboard back** (tested). This needed a fix: undo now also restores the brief and the outline draft, not only slides, title and theme (`history.ts`) |
| Start over | ✅ | Discards the outline draft but keeps the prompt and brief for another try. The presentation stays, empty |
| Nothing broken | ✅ | `npm test` **57 files / 308** · `test:db` 48 · typecheck 0 · lint 0 · no MSW warnings |

What was removed: the sessionStorage copy of the outline under review (`saved-review.ts`), now replaced by the saved plan. The prompt of a draft still in progress is still kept in sessionStorage, so a reload mid-draft restarts it.

**Behaviour to be aware of:** while the outline is being drafted (a few seconds with the real model), nothing is saved yet. Closing the tab at that moment loses the draft request. That's the only window where work isn't on the server.
