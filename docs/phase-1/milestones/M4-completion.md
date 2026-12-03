# M4 — Navigation shell: completion report

Status: **✅ complete, ready for review** · Branch: `phase-1` · Plan: [05 §3](../05-timeboxed-delivery-plan.md) · Mocks: 03, 03b, 10
Time box: 35 min · Actual: **≈ 21 min** (13:01 → 13:22 UTC, including the undo/redo check). Cumulative buffer: still well ahead.

**Your review note, undo/redo:** kept. Undo and Redo stay in the editor header (mock 05 has them too), with the same keyboard shortcuts. A new test proves **every undo and redo is saved to the server** like any other change (`deck-sync.test.ts`, "undo and redo are saved like any other change").

## Done criteria

| Criterion (from plan) | Result | Evidence |
|---|---|---|
| Sidebar expanded ⇄ rail, `⌘ \`, remembered in a cookie | ✅ | Server reads the cookie (no flash); tested and seen in the browser after a reload ([`m4/3-collapsed-rail.png`](m4/3-collapsed-rail.png)) |
| Recents (10) | ✅ | Newest first, current deck highlighted (`aria-current`), "View all N →" |
| Profile menu with sign out | ✅ | Bottom of the sidebar (row when expanded, avatar on the rail), now also **Appearance** (light/dark/system) |
| Home: prompt + **3 recent cards** + "View all" | ✅ | [`m4/1-home.png`](m4/1-home.png) |
| All presentations card grid: search, status filter, sort | ✅ | [`m4/2-all-presentations.png`](m4/2-all-presentations.png) |
| Rail by default in the editor | ✅ | Expands **over** the page, so the canvas never reflows; Escape closes and returns focus ([`m4/4-editor-rail.png`](m4/4-editor-rail.png), [`m4/5-editor-overlay.png`](m4/5-editor-overlay.png)) |
| Nothing broken | ✅ | `npm test` **53 files / 277** (3 full runs, all green) · `test:db` 39 · typecheck 0 · lint 0 |

## Beyond the plan (cheap and useful)

- **Narrow screens (< 1024 px)** get the rail with the overlay, instead of a squeezed sidebar ([`m4/6-narrow.png`](m4/6-narrow.png)). The plan had the mobile drawer in the backlog.
- **"New presentation" opens the prompt on Home** (with focus in it) instead of creating an empty deck. That fixes UX-1 (abandoned "Untitled" decks) for every entry point except the explicit "+ Blank presentation".
- **`⌘K` / `Ctrl+K`** opens All presentations with the search focused, or focuses it directly if you're already there.
- Cards use a two-line title before truncating, and a **Draft** badge plus **Continue →** for decks with no slides yet.

## Please check: how these differ from the mocks

| Mock | Built | Why / when |
|---|---|---|
| **Persona chips** (audience · tone) on cards, and the **Audience filter** (03b) | Not yet | Decks don't record audience or tone yet. That needs the generation settings on the Home prompt (audience, tone, length), which change the AI prompts. Proposed for **M6** with the storyboard, where the outline flow is reworked anyway |
| **Live status in Recents** (pulsing "5/8", "1 failed") | Not yet | Generation runs inside the open editor today, so another page can't know about it. It becomes possible in **M5**, when runs are stored on the server |
| Status filter "In progress / Ready" | **Drafts / With slides** | Same reason: "in progress" needs M5's runs. Drafts = no slides yet |
| **List view** toggle, sidebar **⋯ menus / inline rename** | Cards only; rename/delete on the card menu | Planned backlog items |
| "Deck created only when the outline is approved" (03) | Created when you press **Draft outline**; if abandoned it shows as a **Draft** card with **Continue →** | Full fix comes with the storyboard rework (M6). Meanwhile nothing is lost or hidden |

## Found and fixed during M4

| Found | Fix |
|---|---|
| Next's dev indicator and the Mock AI badge covered the sidebar profile | Dev indicator off (`devIndicators: false`; per the Next 16 docs, errors still show); badge moved to the bottom centre |
| Home repeated the question ("What do you want to present?" + "What is the presentation about?") | One question (the field label); the "outline first" note moved next to "+ Blank presentation" |
| `⌘K` didn't focus the search when All presentations was already open | Focuses it directly; test added |
| A test left a save running after it ended (MSW warning) | The test now waits for the save. The behaviour was right: pending saves flush on unmount |
| An existing editor-flow test **timed out under full-suite load** (2.9 s alone, over 5 s with 53 files in parallel) | Test timeout 15 s (still catches hangs); 3 consecutive full runs green |

## What changed

| Area | Files |
|---|---|
| Shell | `features/shell/components/{AppShell,Sidebar}.tsx`, `features/shell/utils/sidebar-state.ts`; used by `app/(app)/layout.tsx` |
| Pages | `features/decks/components/{HomePage,AllPresentations,PresentationCard}.tsx`; `app/(app)/page.tsx`, `app/(app)/presentations/page.tsx`; `features/decks/utils/relative-time.ts` |
| Home → editor | `queueOutlineDraft()` in `use-generation.ts` (kept until drafting finishes, so a React remount can't lose the prompt) |
| Editor | Breadcrumb "Presentations /"; account and colour-mode menus moved to the sidebar; **undo/redo kept** |
| Account menu | `row` / `avatar` variants, Appearance |
| Removed | `DeckDashboard`, `DeckCard` (replaced by Home, All presentations, `PresentationCard`) |
| Tests | `AppShell.test.tsx` (6), `HomePage.test.tsx` (3), `AllPresentations.test.tsx` (4), undo/redo sync test; navigation mock gains `usePathname` / `useSearchParams` |
| Config | `next.config.ts` (`devIndicators: false`), `vitest.config.mts` (`testTimeout: 15_000`) |

## Try it

```bash
git pull && npm ci
AI_MODE=mock npm run dev
# ⌘\ (Ctrl+\) toggles the sidebar · ⌘K (Ctrl+K) searches · open a deck: the sidebar becomes a rail
```

## Next: M5, logged AI streaming + Activity (30 min)

Every AI request writes a run and its steps (JSON, 7-day expiry) to PostgreSQL; a new `step` stream event drives a live **Activity** tab in the editor (mock 05) and the collapsed "Done in 14 s · 3 steps" summary in chat (mock 06). With runs on the server, **live status in Recents** becomes possible.
