# Add-on — "Created by" / "Last edited by" filters: completion report

Status: **✅ complete, ready for review** · Branch: `phase-1` · Requested in the M4 review
Time: ≈ 40 min (13:45 → 14:26 UTC), including **two bugs found and fixed** in the M4 Home → editor handoff (below).

## Please check: how I read "created_by / last_updated_by"

Each presentation has **one owner** and there is no sharing yet, so "by which person" alone would always say *you*. I built both meanings:

| Layer | What's stored | Why |
|---|---|---|
| **Person** | `decks.created_by` and `decks.updated_by` (user ids, set by the **server** from the session) | Ready for shared presentations. A deleted account leaves "a former member" (`ON DELETE SET NULL`) instead of deleting someone else's deck |
| **You vs AI** | `decks.created_with` (blank = `manual`, from a prompt = `ai`) and `decks.last_edit_source` (`manual` / `ai`) | Meaningful **today**: your own work vs what the AI wrote |

The filters on All presentations are **Created by: Anyone / You / AI** and **Last edited by: Anyone / You / AI**. The person options are built from the data, so once sharing exists, collaborators appear there by name with no UI change. Cards say *"3 slides · Edited 5 minutes ago **by you**"* / *"…**by AI**"* and show a **✦ Created with AI** chip ([`addon/0-all-with-attribution.png`](addon/0-all-with-attribution.png), [`addon/1-filter-created-by-ai.png`](addon/1-filter-created-by-ai.png)).

**If you meant something else** (e.g. date-range filters like "last updated: this week"), tell me; the data model already supports adding them.

## How "AI" is decided

AI chat turns and generation runs already group their changes as one undo step (a "run"); the sync engine sends `source: "ai"` for those and `"manual"` for everything else (typing, dragging, **undo, redo**). A deck started from the Home prompt is saved with `created_with = "ai"`. Tested in `deck-sync.test.ts` and verified in the browser: generate → *Created with AI · last edit AI*; rename by hand → *last edit you* (DB: `ai | manual`).

## Database

Migration `0002_deck_attribution.sql` adds the 4 columns with CHECK constraints and **backfills existing decks** (creator and last editor = owner). Applied to the sandbox DB: **12 of 12 decks backfilled**, no schema drift, `db:check` "All 3 migrations applied". **You need to run `npm run db:migrate`.**

## Bugs found while verifying, and fixed

| Bug | Cause | Fix |
|---|---|---|
| **Starting from the Home prompt could get stuck on "Drafting…" (or show an empty prompt form)** | The M4 handoff kept the draft in a module-level queue tied to one editor instance. On a first (slow) load, React remounts the editor and development **Fast Refresh re-runs the module**, replacing the queue with an empty one, so the outline was lost | The draft request now belongs to the queue (started on Home, shared by any editor that mounts; one request even with React's double mount). The queue lives on `globalThis` (survives module re-runs) and the prompt is kept in `sessionStorage`, so **even a page reload mid-draft resumes it**. 3 new tests; the remount test **fails on the M4 code** (checked). Cold-start browser run: prompt → outline in 4.7 s |
| **The dev server crashed** (Turbopack internal panic) compiling `/api/ai/outline` | A corrupted `.next` dev cache after dev servers were killed mid-compile (a sandbox artifact) | `rm -rf .next` fixes it; README "Troubleshooting" now says so |
| Unfinished AI drafts were all called "Untitled presentation" | The title was only set when the outline arrived | A draft is named after its prompt straight away ("Quarterly sales review for the regional…"); the outline's title still replaces it |
| Filter labels wrapped over two or three lines | Toolbar too wide | Labels don't wrap; the toolbar fits on **one row at 1440 px** (measured) |

## Tests

`npm test` **54 files / 284** · `test:db` **41** (+2: attribution recorded, former member) · typecheck 0 · lint 0 · no unhandled-request warnings.

## What changed

| Area | Files |
|---|---|
| DB | `services/db/schema.ts` (+4 columns, checks), `drizzle/0002_deck_attribution.sql` (+ backfill), `services/db/decks.ts` (names joined, `by` from the session, `source`) |
| API | `PUT /api/decks/:id` accepts `source` and `createdWith`; responses and the list include `meta` |
| Client | `services/decks/api.ts` (validated `meta`), store `meta` / `origins`, sync engine sends the change source, `features/decks/utils/attribution.ts` (labels, filters), `PresentationCard`, `AllPresentations` filters |
| Home → editor | `use-generation.ts`: shared, reload-proof draft queue; draft title from the prompt |
| Docs | README troubleshooting |
