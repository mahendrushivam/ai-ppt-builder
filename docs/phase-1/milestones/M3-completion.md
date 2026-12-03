# M3 — Real-time saving: completion report

Status: **✅ complete, ready for review** · Branch: `phase-1` · Plan: [05 §3](../05-timeboxed-delivery-plan.md) · Mocks: 05 (header), 09-6
Time box: 40 min · Actual: **≈ 11 min** of build time (12:41 → 12:52 UTC), plus the sign-in visual you asked for. Cumulative buffer: still well ahead.

Also in this round (your review of M2): **the sign-in panel now has a visual**: three real slides drawn by the app's own renderer, fanned out like a deck ([`m2/7-sign-in-with-slides.png`](m2/7-sign-in-with-slides.png)). There are no image files, it's sharp at any size, and it's measured to stay clear of the text from 1024 to 1920 px widths. It's hidden on screens under 700 px tall.

## Done criteria

| Criterion (from plan) | Result | Evidence |
|---|---|---|
| Decks saved per user in PostgreSQL | ✅ | `GET /api/decks`, `PUT/DELETE /api/decks/:id`; every query scoped by `user_id`; JSON validated on read |
| Optimistic version check | ✅ | A save names its `baseVersion`; a stale save gets **409 with the saved copy** |
| Debounced save queue replaces `localStorage` | ✅ | `features/decks/utils/deck-sync.ts` (500 ms, one save in flight per deck) |
| Saving… / Saved / Not saved indicator | ✅ | `SaveStatus` in the editor header ([`m3/1-saved-indicator.png`](m3/1-saved-indicator.png)) |
| 409 handling | ✅ | **Load latest / Keep my version** notice ([`m3/2-conflict.png`](m3/2-conflict.png)); saving that deck pauses until the user chooses |
| **Checkpoint B: edit → reload → still there, on any device** | ✅ | Browser run below |
| Nothing broken | ✅ | `npm test` **51 files / 268** · `test:db` **39** (+6) · typecheck 0 · lint 0 |

## Please check: a change from the plan

**The plan said** the server would run the same `applyOperation` on batches of operations. **I built whole-deck snapshots with a version check instead.**

- **Why:** undo and redo don't produce operations; they restore whole decks (`restoreDeck`). Syncing operations would need a second "replace the deck" path, plus rebasing queued operations on top of another tab's changes after a conflict. That rebasing is the fragile part, and the plan's own M3 cut-line already allowed skipping it.
- **What's unchanged:** every save is validated with the **same `deckSchema`** that `applyOperation` guarantees, plus ownership and the version check. One path covers manual edits, AI changes, renames, undo and redo.
- **Conflicts are never silent:** instead of auto-merging, the user chooses (mock 09-6).
- **Cost:** each save sends the whole deck, a few kB for a typical deck, debounced. That's fine at Phase 1 scale, and operation-level sync can still be added later.

## Behaviour (each tested)

| Situation | What happens | Test |
|---|---|---|
| Loading decks | Nothing is sent back to the server | `deck-sync.test.ts` |
| A burst of edits (typing) | **One** save, with the latest content | `deck-sync.test.ts` |
| An edit while a save is in flight | Saved right after, on the new version | `deck-sync.test.ts` |
| Saved elsewhere since this tab loaded it | Conflict notice; this deck pauses; **Load latest** (no save) or **Keep my version** (saves over) | `deck-sync.test.ts` + browser |
| Server unreachable / 5xx | Change kept; "Your latest changes aren't saved yet. Retrying…"; backoff 2 → 30 s; clears on success | `deck-sync.test.ts` |
| Session ended | Stops retrying; "Your session has ended. Sign in again to keep saving your changes." | `deck-sync.test.ts` |
| New deck / deleted deck | Created with `baseVersion: null` / deleted on the server | `deck-sync.test.ts`, `DeckDashboard.test.tsx` |
| Another user | Can't list, overwrite, claim or delete the deck; the claim response leaks nothing | `decks.db.test.ts` |
| Invalid deck, or id ≠ URL | 400 | `decks.db.test.ts` |
| Leaving with unsaved changes | The browser asks first, and a best-effort save is sent | `use-deck-sync.ts` |
| Sign out | Pending saves are flushed **first**, then the store is cleared | `AccountMenu.tsx` |

## Verified in the running app (sandbox, mock AI, local PostgreSQL)

| Step | Result |
|---|---|
| Sign up → new presentation → generate 3 slides | Header: **Saved** |
| Reload | All slides still there |
| Sign in on a second "device" (new browser context) | Sees the deck |
| Phone renames (saved) → laptop renames (stale) | Laptop: conflict notice, header **Not saved** |
| Load latest | Laptop shows the phone's title |
| Conflict again → Keep my version | Phone, after reload, shows the laptop's title |
| Another account | Sees no decks; Priya's deck URL → "Presentation not found" |
| Database | One deck, owned by Priya, version incremented per save |

## Found and fixed during M3

| Found | Fix |
|---|---|
| **During a conflict the header still said "Saved"** (the screenshot showed it) | It now says **"Not saved"** for a deck in conflict; test added |
| The not-found pages said "…created in a different browser" (true under `localStorage`, wrong now) | "…or it belongs to a different account" (editor and print view) |
| A retry test missed the brief "Failed" state (test timing) | Longer retry delay in that test, so both transitions are observed |

## Decisions applied (defaults; say if you want otherwise)

- **No import** of presentations saved in the browser before Phase 1 (your decision). The old `localStorage` deck code and its tests were removed; old browser data is left untouched, not deleted.
- **Chat history and uploaded images stay in the browser** for now. On a second device, an *uploaded* image shows as missing (stock images are URLs and work everywhere). Server-side chat and uploads are in the backlog.
- Deck syncing runs only inside the signed-in layout (it used to run on every page, including sign-in).

## What changed

| Area | Files |
|---|---|
| Server | `services/db/decks.ts`; `app/api/decks/route.ts` (GET); `app/api/decks/[deckId]/route.ts` (PUT, DELETE) |
| Client | `services/decks/api.ts` (validated responses); `features/decks/utils/deck-sync.ts` (engine); `features/decks/hooks/use-deck-sync.ts`; `DeckPersistence` now uses it, in `app/(app)/layout.tsx` |
| Store | `saveState`, `conflict`, `replaceFromServer` (not an undoable change), `clear()` |
| UI | `SaveStatus`, `ConflictNotice` (editor); dashboard "Saved to your account."; sign-out flushes first |
| Removed | `services/localStorage/decks.ts` (+ test), `use-deck-persistence.ts` |
| Tests | `app/api/decks/__tests__/decks.db.test.ts`, `features/decks/utils/__tests__/deck-sync.test.ts`, `SaveStatus.test.tsx`, dashboard tests rewritten on an in-memory `/api/decks` (`testing/msw/decks.ts`) |
| Sign-in visual | `features/auth/components/SignInShowcase.tsx` |

## Try it

```bash
git pull && npm ci
npm run db:migrate              # no new migrations in M3; safe to run
AI_MODE=mock npm run dev        # sign in, create and edit a deck, reload; open it in a second browser
```

## Next: M4, navigation shell (35 min)

The collapsible sidebar (expanded ⇄ rail, `⌘ \`), Recents with live status, profile menu; Home with the prompt and **3 recent cards**; the **All presentations card view** (search, status filter, sort, audience chips). Mocks 03, 03b, 10.
