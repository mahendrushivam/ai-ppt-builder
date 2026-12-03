# Phase 3 · M1–M5 — Documents: model, list, editor, tables & images, charts: completion report

Status: **✅ complete, ready for review** · Branch: `phase-3` · Plan: [10, review 3 time box](../10-phase-3-plan.md#review-3-decisions-m1m5-as-one-time-box)
Delivered as one time-boxed task (review 3: M1–M5 together, main items first). Commits: `cef2853` M1 · `0d6907b` M2 ·
`5a774e6` M3 · `8d3a6fe` M4 + M5.

## What you can do now

1. **Documents list** (`/documents`): cards with a live thumbnail of page 1, pages / words / last edit, chips for
   charts, tables and images. Search of titles **and text** (prefix search, Hindi included), sort by last edited,
   created or name, 12 per page with *Show more*, rename, duplicate, and delete with confirmation.
2. **New document** from the sidebar (expanded or rail) or the list. An A4 page opens with the cursor in it. An
   untitled document takes its first line as its name until you rename it.
3. **Write and style**:
   - paragraph styles (Normal, Title, Subtitle, Headings 1–3, Quote, Caption); fonts; sizes 8–72 pt
   - bold, italic, underline, strikethrough, subscript, superscript, text colour, highlight
   - alignment, line spacing, bulleted, numbered and check lists, indent
   - links (web and e-mail only), page breaks (Ctrl+Enter, like Word), horizontal lines
   - Word shortcuts; undo and redo
4. **Pages**: A4 by default (Letter selectable), orientation, margins, and a header and footer with page numbers
   (optionally not on the first page). Page boundaries are drawn where the PDF will break. The outline, word count,
   reading time and zoom are on screen.
5. **The 25-page limit** (D42). Past 25 pages, saving pauses with a message. Nothing is lost, and saving resumes
   below the limit. The server refuses anything its own conservative estimate puts over 25 pages.
6. **Paste from Word and Google Docs**: lists, headings, tables, links and formatting come through. Fonts and
   sizes follow the document, and a notice says what wasn't kept (for example a footnote, or a Word picture),
   with *Undo paste*.
7. **Tables**: insert, rows and columns, merge and split cells, header row, resize columns, delete.
8. **Images**: upload, paste or drop, or search free photos (Openverse). Every image is **stored in your account**
   (review 3: in the database), so documents open the same anywhere. Alt text is required unless the image is
   marked decorative; caption, width and position are editable.
9. **Charts**: the **same 12 chart types, editor and rules as slides**; caption, width and position.
10. **Autosave** with the saved / saving / offline / conflict indicator. A change made in another tab gives the
    choice *Load the saved copy* or *Keep mine*.

## Checkpoints

| Milestone | Checkpoint | Result | Evidence |
|---|---|---|---|
| M1 | Create, save, conflict, duplicate and delete through the routes; another user's document looks missing; existing tests unchanged | ✅ | 7 DB tests (`app/api/documents/__tests__`). All 78 existing DB tests and 458 unit tests still pass |
| M1 | Server-side validation: structure by the editor's own schema, attribute allowlist, chart rules, 25 pages | ✅ | 11 unit tests: `javascript:`/`data:`/`file:` links, unknown nodes, foreign images, style injection and chart rules are all refused |
| M2 | List: search, sort, paging, rename, duplicate, delete (with confirm), empty state; keyboard-operable | ✅ | 3 RTL tests + browser run (screenshot 1) |
| M3 | Write and format a document, reload it elsewhere, see it identical; Word paste keeps structure and reports what it dropped; toolbar is `role="toolbar"` with arrow keys and `aria-pressed` | ✅ | Browser runs (screenshots 2–4); 5 paste/page tests; 3 page-break tests |
| M4 | Upload limits, sniffing (a PNG named `.jpg`, SVG, HEIC), dedupe, cross-user access, SSRF guard, retention | ✅ | 4 DB tests + 5 unit tests |
| M4 | An image inserted on one device shows on another | ✅ | The images are served from `/api/assets/:id` (owner only) and loaded after a reload (600 px and 300 px) |
| M5 | Every chart type renders in the editor; an invalid edit keeps the last valid chart and says why | ✅ | The slide `ChartEditor` is reused; changes apply only if `chartShapeIssues` passes (screenshot 5) |
| Gates | typecheck · lint · `npm test` · `npm run test:db` · `npm run build` | ✅ | **490 unit tests (+32)**, **89 DB tests (+11)**, 0 lint problems, build ✅ |

## Screenshots

| # | Screen |
|---|---|
| 1 | [Documents list](p3-m1-m5/1-documents-list.png): thumbnails, pages/words, chips, New document in the sidebar |
| 2 | [Editor](p3-m1-m5/2-editor.png): title and subtitle styles, headings, bold, link, highlight, Hindi, list, table with a merged cell, outline with "4 of 25 max" |
| 3 | [A page boundary](p3-m1-m5/3-page-boundary.png): footer "Confidential · Page 1 of 4", the line where page 2 starts, and page 2's running head; the image moved to page 2 whole |
| 4 | [Page setup](p3-m1-m5/4-page-setup.png): A4 (default) / Letter, orientation, margins, header (not on the first page), footer, page numbers |
| 5 | [Chart panel](p3-m1-m5/5-chart-panel.png): the slide chart editor on a document chart (switched to pie) |
| 6 | [Image panel](p3-m1-m5/6-image-panel.png): alt text, decorative, caption, width, position |
| 7 | [Insert image](p3-m1-m5/7-image-dialog.png): upload with preview, alt text, caption, width, position |

## How it's built

| Part | Where |
|---|---|
| Tables `documents`, `assets`, `document_assets` (composite keys; generated title and search vector) | `services/db/schema.ts`, `drizzle/0007_documents.sql` (**run `npm run db:migrate`**) |
| Schema (the extension list), validation, derived data, limits | `features/documents/{extensions,schema,limits}.ts`, `utils/{derive,create}.ts` |
| API | `app/api/documents/…`, `app/api/assets/…`, `services/documents/routes.ts`, `services/db/{documents,assets}-store.ts` |
| Images | `services/assets/{sniff,fetch-public,openverse-photos}.ts`; retention in `scripts/db-retention.mjs` |
| List and shell | `features/documents/components/`, `features/shell/components/Sidebar.tsx` |
| Editor | `features/documents/editor/` (DocumentEditor, Toolbar, side panels, page layout, paste normaliser, image tools, table bar, chart panel) |
| Rendering shared by editor and thumbnails | `features/documents/render/`, `features/documents/styles/document.css`, `app/(app)/documents/layout.tsx` (static fonts) |
| Saving | `features/documents/utils/document-sync.ts`, `services/documents/api.ts` |

## Decisions taken while building (within the agreed scope)

| # | Decision | Why |
|---|---|---|
| D42 | **25 pages, checked twice**: exactly in the editor (saving pauses), and as a lower-bound estimate on the server (413) | Review 3. The server can't lay out pages; its estimate never refuses a document the editor accepted |
| D35 → backlog | Documents have their **own small sync** (debounce by size, retries, conflicts, pause) instead of extracting deck-sync | Time box; the deck code is untouched |
| — | **No `content-visibility` warm-up** | With the 25-page cap, documents stay in the range where M0 measured fast typing |
| — | Fonts stored as **CSS variables**; **line spacing and indent** on the paragraph | The self-hosted fonts have generated names (M0 F3); TipTap's line height is inline-only |
| — | Openverse: a **grid search** endpoint plus **import by result id**; pasted web images are **not** fetched | The browser never sends a URL to fetch (SSRF); web images in a paste are reported as not kept |
| — | Charts reuse the **slide ChartEditor** unchanged; edits apply only when valid | One chart editor for slides and documents; the document never holds a chart the server would refuse |

## Found and fixed while building

| # | Finding | Fix |
|---|---|---|
| B1 | **Pasted Word/Google Docs content failed the server's validation**: unset styles parse as `""`, and Word highlights are named colours (`yellow`). A real paste would have been refused at save time | Empty means "not set"; plain colour names are accepted. Covered by the paste tests, which now also run the server's validator |
| B2 | Ctrl+Enter did nothing: StarterKit's hard break also binds `Mod-Enter` | The page break runs at a higher priority |
| B3 | A second page break **replaced** the first (the new break was selected) | The break splits the paragraph and the cursor continues after it, as in Word (3 tests) |
| B4 | The list showed **27 pages** after an over-the-limit edit was undone: the save carried the count from before the last measurement | A new measurement re-sends the pending save with the right count |
| B5 | The editor and the list counted words differently (16 vs 31) | Both use the server's `deriveDocument` (captions and chart labels count) |
| B6 | `test:db` failed with the uploaded `.env` (M0 F14) | The evaluation test pins its judges |

## Known limits (backlog unless you decide otherwise)

- **Page boundaries are drawn over a continuous page** (D33). Where a page ends, the next page's running head is
  drawn over the top of the content below the line (screenshot 3); the editor doesn't add a physical gap between
  pages. The PDF (M6) has real pages. *See the open question below.*
- Splits inside a long list or paragraph are approximate: the line is drawn at the page height, not between lines.
- **Photo search was verified with a stubbed Openverse**: the sandbox can't reach the internet. The browser run
  shows the offline message instead; please try a search on your machine.
- No axe accessibility scan yet (planned for M7). Controls are labelled, the toolbar supports arrow keys, and
  dialogs use the native `<dialog>`.
- Not built in this box: themes other than Report; find & replace; templates; cell colour; paste-from-spreadsheet
  into charts; table column widths in % (they're in pixels).
- `spikes/p3-m0/` and its `SPIKES=1` routes are still in the tree, as the reference for M6 (PDF). M6 replaces them.

## Open question for the review

**Page gaps in the editor.** Today a document reads as one continuous sheet, with lines and running heads marking
where pages end. Word shows separate sheets with a grey gap. That needs spacing inserted at each boundary and line
level splitting, roughly 1–1.5 ed, and would fit in M6 next to the print layout.

- **A:** keep drawn boundaries for Phase 3. The PDF is the exact layout.
- **B:** add real page gaps in M6.

My recommendation is **A** for Phase 3, with **B** in the backlog.

## Next

M6, PDF export on the background worker (decided in reviews 1–2), then M7, hardening and hand-off: an axe scan, a
security review, end-to-end tests and the README.
