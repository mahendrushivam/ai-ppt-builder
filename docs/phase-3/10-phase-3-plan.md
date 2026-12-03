# 10 — Phase 3 Plan: Documents (a Word-like editor with images, charts and PDF export)

Status: **approved to start (review 1)** · **M0 done** ([report](milestones/P3-M0-completion.md)) · **M1–M5 done** ([report](milestones/P3-M1-M5-completion.md)) · **M6–M7 done** ([report](milestones/P3-M6-M7-completion.md)) · **accepted in review 5** · S1 (`.docx`) moved to the next phase release · Guide: [Phase 3 README](README.md) · Before this: [Phase 2](../phase-2/README.md)
Design references: [11 Editor, document model & PDF pipeline](11-editor-and-pdf-design.md) (the options compared and
why) · [Design mocks P3-00 … P3-07](design-mocks.md) ([PDF](../mocks/Phase3-design-mocks.pdf)) · tested schema
proposal in [`sql/`](sql/)

### Review 1 decisions

| Topic | Decision | Effect on this plan |
|---|---|---|
| Open and save `.docx` like Word (Q24) | **Wanted, not mandatory** | Feasibility spike added to **M0**; import/export becomes the **stretch milestone S1** (§4), built only if M0–M7 land on time |
| AI in documents (Q26) | **Next release** | Unchanged: not in Phase 3; the selection toolbar keeps its reserved slot |
| Sharing (Q28) | **Only through export** for now; collaboration is a **next-phase** feature | Unchanged: single owner; PDF (and `.docx` if S1 ships) is how documents are shared |
| Where PDF generation runs (Q29, D37) | **A background worker** | ✅ D37 decided. The web server queues an export; a long-running worker renders it. The finished file must reach the browser from another process, so M0 designs that hand-off (§7) |
| Editor library (D29) | **TipTap** | ✅ D29 decided. M0 still verifies licences and the planned extensions |

### Review 2 decisions (after M0)

| Topic | Decision | Effect on this plan |
|---|---|---|
| Worker host (M0 question 1) | **Chromium 131+ on a separate worker, reaching the app over its own private network route** | D37/D39 stand: the worker calls `APP_INTERNAL_URL`; `PDF_CHROMIUM_PATH` points at the host's Chromium |
| Real Word / Google Docs files (question 2) | **We create the test samples ourselves, generated when the tests run** | Paste and `.docx` tests build their inputs at run time (clipboard fixtures, `.docx` files written by the `docx` library and by LibreOffice); no customer files in the repo |
| JavaScript on the print page (question 3) | **Approved** | D32 as revised in M0 |
| Typing speed (question 4) | **Budget accepted**; **virtualisation** for big documents comes later | Virtualisation goes to the backlog (§10). A Phase 3 limit of **25** was asked for; what it counts is pending (§12, Q34) |
| Fonts in exported `.docx` (question 5) | **Word's standard fonts** | S1 maps the theme fonts to fonts every Word installation has (sans → Calibri, serif → Cambria, Devanagari → Nirmala UI); PDFs keep the self-hosted fonts |

### Review 5 decisions: acceptance

| Topic | Decision |
|---|---|
| Phase 3 | **Accepted**: the team verified the test flows (including the cross-browser run in Chromium, Firefox and WebKit); final commit |
| `.docx` open and save (S1, Q24) | **Planned for the next phase release** (backlog item 3, §10) |

### Review 4 decisions: page gaps, then the remaining milestones

| Topic | Decision |
|---|---|
| Page gaps in the editor (M1–M5 open question) | **B: real page gaps**, like Word's separate sheets, **in M6**. This supersedes D33's "drawn boundaries" |
| Remaining work | **M6** (page gaps + PDF) and **M7** (hardening, hand-off), per this plan; S1 (`.docx`) stays a stretch goal |

**D43 — one pagination for editor and PDF.** Page gaps are widgets between top-level blocks. So that the PDF breaks
exactly where the editor shows a gap, a block that doesn't fit on a page **moves to the next page whole**, like
Word's "keep lines together" (headings stay with what follows). Only a block taller than a page is split, at the page
height. The print page runs **the same algorithm** on its own layout and sets `break-before: page` on each block that
starts a page. Chromium then breaks where the editor does, and page counts match by construction.

**Time box (M6 + M7, ≈ 6.5 h).** Kept: the brief's PDF export and the hand-off. Cut: PDF thumbnails with pdf.js (the
dialog previews the real file in the browser's own viewer instead), page ranges, a contents page, `.docx` unless time
is left over.

| Milestone | Box | In |
|---|---|---|
| M6a Page gaps | 1 h | Gap widgets with the page's footer, the grey gap and the next page's header; pagination by whole blocks (D43); the last page filled to full height |
| M6b Print route & PDF worker | 2 h 15 | Migration `0008` (`pdf_exports` queue, `pdf_export_files`); `/print/documents/:id` (session or print token, D39), the same renderer and pagination, `@page` header/footer and page numbers, static fonts; `services/pdf` worker (`npm run pdf:worker`, `PDF_WORKER=inline\|external`, `PDF_CHROMIUM_PATH`, `APP_INTERNAL_URL`), origin-only network, timeout by size (D41); routes to queue, poll and download; rate limit |
| M6c Export dialog | 45 min | Export PDF: progress, the real PDF in the browser's viewer, download, *Print…* fallback, failure and rate-limit states; *Download PDF* on list cards |
| M7 Hardening & hand-off | 2 h | Playwright end-to-end tests, an axe scan of the new screens (and fixes), security checklist review, spike code removed, README and `.env.example`, completion report |
| Buffer | 30 min | — |

**Result:** M6a–c and M7 ✅ done ([M6–M7 report](milestones/P3-M6-M7-completion.md)). The end-to-end and privacy tests
found 7 bugs, all fixed. The performance pass is in the report. S1 (`.docx`) was not started.

### Review 3 decisions: M1–M5 as one time box

| Topic | Decision |
|---|---|
| The limit of 25 (Q34) | **25 pages per document** (D42 below) |
| Paper size (Q25) | **A4** by default; Letter selectable |
| Name in the shell (Q33) | **Keep the current name** (D38 dropped) |
| Images (Q31) | **Stored in the database** (`assets.bytes`) |
| Delivery | **M1–M5 as one time-boxed task, 6–7 hours**, main items first; pause only for a major decision. Report: [P3-M1–M5](milestones/P3-M1-M5-completion.md) |

**D42 — the 25-page limit.** The editor measures pages exactly (M0 F7). Over 25 pages it **pauses saving** and says
so. Nothing is lost: the changes stay on screen, undo works, and saving resumes when the document is back to 25.
The server can't lay pages out, so it checks a **lower-bound estimate**. It counts characters at a generous 4,500 per
page, figures and tables as part of a page each, and manual page breaks. A saved document whose estimate is over 25
pages is refused (413). That stops API misuse without ever refusing a document the editor accepted.

**Time box (M1–M5, ≈ 6.5 h).** Kept: the things the brief needs. Cut to the backlog: the parts below.

| Milestone | Box | In | Cut for the box (backlog) |
|---|---|---|---|
| M1 Model, storage & API | 1 h 15 | Drizzle tables `documents`, `assets`, `document_assets` + migration; zod schema (allowlist, limits, chart rules, links, 25 pages); derive; routes; a sync for the open document; DB tests | D35 (extracting deck-sync: documents get their own small sync); renaming `services/db/documents.ts` |
| M2 List & shell | 45 min | `/documents`: cards with thumbnails, server search, sort, paging, rename, duplicate, delete; sidebar **Documents** link and **New** menu | "Contains" filter, list view, Recents mixing both kinds |
| M3 Editor core | 2 h | Editor page: styles, fonts, sizes, marks, colours, highlight, alignment, line spacing, lists, indents, links, page breaks; page sheets with header/footer and page boundaries; 25-page check; outline; word count; zoom; page setup; paste normaliser; autosave and conflicts | Themes other than Report; find & replace; templates |
| M4 Tables, images & assets | 1 h 15 | Tables (insert, rows/columns, merge/split, header row, resize); assets (upload with sniffing, 5 MB, dimensions, quota, dedupe; Openverse search + import through an SSRF guard; owner-only download); image node (upload, paste, drop, search, alt, caption, width, alignment); retention of unused assets | Cell colour; image crop |
| M5 Charts | 45 min | Chart node drawn by the slide charts; chart panel reusing the slide **ChartEditor**; width, caption; validation by the slide rules | Paste from a spreadsheet |
| Gates & report | 30 min | typecheck, lint, unit, DB tests, build; browser check with screenshots; completion report | — |

---

## 1. The brief

| # | Requirement | How this plan meets it |
|---|---|---|
| 1 | **Listing of documents** | A **Documents** page (`/documents`, mock [P3-01](design-mocks.md#p3-01--documents-list)): cards with a live thumbnail of page 1, search of titles *and text*, filters, sort, paging, and the actions presentations already have (open, rename, duplicate, download PDF, delete). Documents also appear in the sidebar's Recents and a **New → document** menu |
| 2 | **An online editor like Word**, where users **style their documents interactively** | A page-based editor (`/documents/:id`, [P3-02](design-mocks.md#p3-02--editor-write-and-style)) on TipTap / ProseMirror: paragraph styles (Title, Headings 1–3, Quote), fonts and sizes, bold/italic/underline/strike, text colour and highlight, alignment, line spacing, bulleted/numbered/check lists, indents, links, tables, page breaks, page setup (A4/Letter, orientation, margins, header and footer, page numbers) and a theme. Word-compatible shortcuts, an outline pane, undo/redo, autosave |
| 3 | **Add images or charts** | **Images** ([P3-04](design-mocks.md#p3-04--editor-insert-an-image)): upload, paste, drag and drop, or search free photos (Openverse, as in slides), with alt text, caption and width. **Charts** ([P3-03](design-mocks.md#p3-03--editor-charts)): the **same 12 chart types, data rules and renderer** as slides, edited in a side panel. **Tables** ([P3-05](design-mocks.md#p3-05--editor-tables-and-page-setup)) with merge, header row and column resize |
| 4 | **Export as PDF** | **Download PDF** ([P3-06](design-mocks.md#p3-06--export-pdf)): made on the server by headless Chromium from the **same renderer and stylesheet** as the editor, so the PDF matches the page: selectable text, vector charts, clickable links, header/footer, page numbers and bookmarks. The browser's print dialog stays available as a fallback |
| 5 | **A milestone-based approach** | Milestones **P3-M0 … P3-M7** (§4), each ending with tests green, a commit, a demo note and a completion report, as in Phases 1–2. Dependencies and a two-engineer timeline in §4.2; cut-lines in §5; a time-boxed variant in §6 |
| 6 | **Design mocks for further analysis** | [Design mocks](design-mocks.md): architecture diagram, 6 annotated screens and a board of 12 states (P3-00 … P3-07), in one [PDF](../mocks/Phase3-design-mocks.pdf) and as HTML/PNG built from the same source as Phases 1–2 |

**Working assumptions** (change them in review and the estimates move with them):
- Documents are a **second kind of content next to presentations**, owned by one user, with the same account, saving,
  conflict and attribution rules as decks. Sharing and real-time co-editing are backlog (§10), but nothing here
  blocks them.
- **No AI in documents in Phase 3** (the brief doesn't ask for it). The UI reserves its place (*Ask AI* on a
  selection, P3-07 cell 10), and the document format is designed so the existing agents could later edit it with
  validated operations, like decks (Q26).
- **"Like Word" means the writing and formatting experience and a faithful PDF, not `.docx` compatibility.** Importing
  and exporting `.docx` is backlog (Q24).
- The stack stays the same: Next.js 16, React 19, PostgreSQL with Drizzle, zod, Tailwind + Radix, Vitest + MSW. New
  runtime dependencies are limited to the editor engine (TipTap packages, MIT) and `playwright-core` for PDF
  rendering (D29, D32); new dev dependencies are `@playwright/test` (end-to-end tests, the team already checks screens
  with Playwright by hand) and `pdfjs-dist` (reading PDFs in tests; also the dialog's thumbnails unless cut, §5.2).

---

## 2. Scope

| In Phase 3 | Backlog (§10) |
|---|---|
| Documents list: thumbnails, full-text search, filters (contains images / charts / tables), sort, keyset paging, rename, duplicate, delete, download PDF | Folders, tags, starring, trash with restore, bulk actions |
| **New → Presentation / Document** in the sidebar; mixed Recents with a type icon; Documents count | A combined "All files" view; templates gallery beyond 5 starters (templates are *stretch*, P3-07 cell 2) |
| Editor: styles, fonts (curated, self-hosted), sizes, marks, colours, highlight, alignment, line spacing, lists incl. checklists, indents, links, horizontal rule, page breaks, quote | Comments, suggestions / track changes, footnotes and endnotes, multi-column sections, text wrap around images, equations, custom paragraph styles |
| Tables: insert grid, add/remove rows and columns, merge/split, header row, column resize, cell colour | Formulas, sorting, table styles gallery |
| Images: upload, paste, drag and drop, Openverse search; alt text, caption, width, alignment; stored in the **account** (asset store) | Crop/rotate, image editing, text wrap, SVG |
| Charts: 12 types from the slide schema, data grid with paste from a spreadsheet, theme colours, width, caption | Charts linked to a table in the document, live data sources |
| Page setup: A4/Letter, portrait/landscape, margins presets, header/footer text, page numbers, "not on first page", theme | Section breaks with different headers, custom margins, watermarks |
| Outline pane, word count, zoom, find (browser-level find inside the editor), browser spellcheck | Find & replace across the document, custom dictionary, table of contents block (*stretch*), version history |
| Autosave with optimistic versioning, conflict choice, undo/redo per session (ProseMirror history) | Real-time co-editing (Yjs), offline editing |
| **Server-side PDF** (Chromium): page size, margins, header/footer, page numbers, bookmarks from headings, tagged PDF, fonts embedded (all verified in M0); browser print fallback | PDF/A, password-protected PDFs, DOCX/ODT/Markdown export, scheduled or emailed exports |
| Read-only view under 768 px with Download PDF | Mobile editing |

---

## 3. Decisions to confirm in review

The full reasoning, the alternatives and what would change each choice are in [11](11-editor-and-pdf-design.md).
Numbering continues from Phase 2 (D16–D27, Q12–Q23).

| # | Decision | Recommendation | Main alternative |
|---|---|---|---|
| **D28** | What a document is | A **new `documents` table** beside `decks`, same conventions (JSON doc validated with zod on read and write, optimistic `version`, attribution columns, `user_id` scoping). Not a deck "layout" | Reusing `decks` with a `kind` column: couples two very different schemas and every deck query |
| **D29** ✅ | Editor engine | **Decided in review 1: TipTap 3 (ProseMirror), open-source MIT extensions only**. The extension list *is* the schema, so paste from Word/Docs is normalised by construction; React node views host the existing chart and image components; a clear path to co-editing (Yjs) | Lexical (MIT): good, but fewer Word-style pieces (tables, paste) out of the box. CKEditor 5 / TinyMCE: most Word-like, but GPL or commercial licences, and pagination / PDF / DOCX are paid add-ons ⚠ ([11 §2](11-editor-and-pdf-design.md#2-editor-engine-options-compared)) |
| **D30** | Document format | **ProseMirror JSON** with an allowlist of nodes and marks and per-attribute rules, validated by `documentSchema` (zod) on the server. Chart nodes reuse `chartFields` + `chartShapeIssues` from the deck schema, so a chart is valid in a document exactly when it would be on a slide | Storing HTML: needs sanitising on every read, can't be validated structurally, harder for AI tools later |
| **D31** | Images | An **asset store in the account** (`assets` table, ≤ 5 MB per image, type sniffed from the bytes, no SVG). Openverse photos are **copied in** when inserted. Bytes in Postgres behind an `AssetStore` interface; object storage later | Keep uploads in IndexedDB like slides: documents wouldn't open on another device and the server couldn't put them in a PDF |
| **D32** ✅ *(revised in M0)* | PDF engine | **Headless Chromium on the worker** (`playwright-core`, `page.pdf()`) opening **the app's own print route** (same build and stylesheet as the editor), with **every request outside the app's origin aborted** and a one-document print token (D39); the same page is the *Print…* fallback. *M0: a JavaScript-free static page can't draw our charts (Recharts 3 lays out in effects), so the page runs our own code under those controls* | Browser print only (today's slides export): no one-click download, output differs by browser. `@react-pdf/renderer`: a second renderer to keep in sync. jsPDF + html2canvas: blurry, non-selectable text |
| **D33** ✅ *(confirmed in M0: the estimate matched the PDF exactly)* | Pages in the editor | **Continuous editing on page-sized sheets** with page boundaries drawn where the PDF will break (measured, approximate), manual page breaks, header/footer shown on each sheet. **The export preview is exact** (it *is* the PDF) | True paginated editing (content reflowed between page nodes): the hardest part of any web Word clone; TipTap's is a paid Pro extension ⚠ |
| **D34** | Listing data | The list API returns **metadata + a small preview** (title, excerpt, counts, first blocks for the thumbnail), **paged on the server** with full-text search. Full documents load only when opened | Load every document like decks do today: fine for decks, too heavy for long documents |
| **D35** | Sync | **Extract `createDeckSync` into a generic `createDocumentSync<T>`** used by both (debounced whole-document saves, retries, conflicts), with the deck tests unchanged as the safety net | A copy of deck-sync for documents: faster to start, two engines to fix later |
| **D36** | Themes and fonts | Documents use the **slide themes' tokens** (heading colour, chart palette) plus a new **Report** theme (the Phase 1 report mock's look); *Midnight* isn't offered for documents (dark pages don't print). *M0:* **static** self-hosted fonts (Geist non-variable, Noto Serif, Noto Sans Devanagari); a variable font is embedded in PDFs as Type 3 glyphs | A separate styling system for documents |
| **D37** ✅ | Where Chromium runs | **Decided in review 1: a background worker** (a long-running process, like the evaluation worker's `EVAL_WORKER=external` mode). M0 measures it and designs how the file gets back to the browser | A Vercel function with `@sparticuz/chromium`; a hosted PDF API; a Gotenberg container |
| **D39** *(M0)* | Print token | HMAC-SHA256 over `exportId.documentId.expiry`, valid 2 minutes, for one document; the print route accepts a session or a valid token; the worker reaches the app at `APP_INTERNAL_URL` | Session cookies for the worker (a standing credential) |
| **D40** *(M0)* | Paste normaliser | Pasted HTML is normalised before the schema parses it: Word's and Google Docs' lists rebuilt, fonts and sizes dropped (the theme decides), colours and highlights kept, dropped items listed; **on any error the raw paste is used** | Schema parsing only: Word lists lost, 14–24 font marks per paste (M0 F8) |
| **D41** *(M0)* | PDF limits | ≤ 300 pages; render timeout **30 s + 0.15 s per page, at most 90 s**; at most 2 renders per worker | A flat 30 s (too short near 300 pages: ≈ 100 ms per page) |
| **D38** | Product name in the shell | The sidebar title becomes neutral (*AI Workspace* in the mocks) once it holds more than presentations | Keep *Presentation Builder* |

---

## 4. Milestones

Effort is in engineer-days (ed) for an engineer who knows the codebase. Each milestone ends with **`npm test`,
`npm run test:db`, `typecheck`, `lint` and `build` green, a commit, a one-line demo note and a completion report with
screenshots** (`docs/phase-3/milestones/P3-Mx-completion.md`), as in Phases 1–2. A milestone that can't meet its
checkpoint stops for review rather than borrowing the next one's time.

| # | Milestone | Effort | Delivers | Checkpoint (done when) |
|---|---|---|---|---|
| **M0** ✅ | **Spikes & decisions** ([report](milestones/P3-M0-completion.md)) | 4 ed (2 × 2 days) | (a) Editor spike: TipTap with the planned extensions, a React chart node view, paste from a real Word and Google Docs file, a 100-page document for typing latency. (b) Server-render a chart with Recharts at a fixed size (no `ResponsiveContainer`). (c) Chromium spike on the **target host**: cold start, a 20-page PDF, fonts, header/footer with page numbers, bookmarks, tagged output ⚠. Verify licences of every package. Update D29/D32/D37 | **Checkpoint A:** a throwaway page edits a document with a chart; the same document becomes a PDF **on the target host** in < 10 s; the decision table is updated and reviewed. **Stop for review** |
| **M1** ✅ | **Document model, storage & API** | 4 ed | `features/documents/schema.ts` (zod: node/mark allowlist, limits, link protocols, chart rules reused); migration `0007_documents` (`documents`, later `assets`); `services/db/documents-store.ts`; `/api/documents` routes (list paged, create, get, save with `baseVersion`, rename, duplicate, delete); server-side plain text, excerpt and word count; **`createDocumentSync<T>`** extracted from deck-sync | **Checkpoint B:** DB tests create, save, conflict, duplicate and delete documents through the routes; another user's document is indistinguishable from a missing one; **all existing deck tests pass unchanged**; the DB check also asserts the database is UTF-8 (Hindi search needs it) |
| **M2** ✅ | **Documents list & shell** | 3 ed | `/documents` page (P3-01): cards with the static thumbnail renderer, search (server full-text), filters, sort, grid/list, keyset paging, rename/duplicate/delete/download; empty state; sidebar **Documents** item and count, **New** menu, Recents with a type icon | **Checkpoint C:** RTL tests for search, filter, paging, rename, duplicate, delete (with confirm) and the empty state; keyboard-operable; 200 seeded documents page smoothly |
| **M3** ✅ | **Editor core: write & style** | 6 ed *(M0: +1)* | `/documents/:id` (P3-02): TipTap with the allowlisted extensions; toolbar (styles, font, size, marks, colour, highlight, alignment, line spacing, lists, indent, link, page break), Word shortcuts; page sheets with header/footer and measured page boundaries (D33), line-level splits, `content-visibility` with an idle-time warm-up (M0 F6); outline pane; word count, zoom; **Page setup** panel (P3-05 right side); save state and conflict notice (generalised from decks); the paste normaliser (D40) with unit tests, raw-paste fallback and the "what wasn't kept" notice; link validation | **Checkpoint D:** a user writes and formats a 3-page document, reloads in another browser and sees it identical; a pasted Word file keeps headings, lists, tables and links and reports what it dropped; toolbar is a `role="toolbar"` with roving focus and `aria-pressed`; typing p95 < 16 ms up to ~30 pages and < 25 ms at 100 pages (M0 F6; question 4 of the M0 report) |
| **M4** ✅ | **Tables, images & the asset store** | 4 ed | Tables (P3-05): insert grid, rows/columns, merge/split, header row, column resize (widths in %), cell colour, Tab navigation. Assets: `assets` + `document_assets` tables, `POST /api/assets` (sniffed type, ≤ 5 MB, dedupe by SHA-256, 200 MB quota), **Openverse import with an SSRF guard**, `GET /api/assets/:id` (owner only, `nosniff`, cache headers); image node (upload, paste, drop, search dialog P3-04, alt text, caption, width, alignment); retention job deletes unused assets after 24 h | **Checkpoint E:** DB tests for upload limits, sniffing (a PNG renamed `.jpg`, an SVG, a HEIC), quota, cross-user access and the composite-key guarantee; the SSRF guard refuses private, loopback and link-local addresses and redirects to them; an image inserted on one device shows on another |
| **M5** ✅ | **Charts in documents** | 2.5 ed *(M0: −0.5)* | Chart node (P3-03) rendered by `SlideChart` / `design-system/charts`; `ChartEditor` refactored to take chart data instead of a deck block (slides use the same component); side panel with the 12 types, data grid, paste from a spreadsheet (TSV), theme colours, width, legend, caption (the print route draws charts in the worker's browser, so no server-side chart path is needed: M0 F1) | **Checkpoint F:** the existing chart editor tests pass for slides and run again for documents; an invalid edit keeps the last valid chart and says why; every chart type renders in the editor and on the print route |
| **M6a** | **Print renderer & PDF worker** | 5 ed *(M0: +1)* | `features/documents/render/` static renderer (JSON → React, the editor's stylesheet); print route `/documents/:id/print` laid out at the page's content width, `@page` margin boxes for header/footer/page numbers, static fonts; print token (D39); `services/pdf/` worker (`npm run pdf:worker`, `PDF_WORKER=inline\|external`, `PDF_CHROMIUM_PATH`): claims queued exports, **every request outside the app's origin aborted**, bookmarks and tagged output, timeout by size (D41); `POST /api/documents/:id/pdf` (202, queued), `GET /api/pdf-exports/:id`, `GET /api/pdf-exports/:id/file`; `pdf_exports` queue and `pdf_export_files` (1 h) with rate limit (10 per 10 min) | **Checkpoint G:** a fixture document with every node type becomes a PDF whose text is extractable, whose charts are vector and whose page count matches the preview; a document with an external image URL makes **no outbound request**; a render over 30 s is stopped and logged |
| **M6b** | **Export dialog & limits** | 2 ed | Export dialog (P3-06): queued/running progress by polling, page thumbnails of the real PDF, file name, page range, header/footer, page numbers, bookmarks, download; browser-print fallback; progress, queue and failure states (P3-07 cell 7); download from the list card | **Checkpoint H:** the reference document's PDF matches the editor page for page (visual check recorded in the report); failure and busy states tested; keyboard-operable |
| **M7** | **Hardening & hand-off** | 4 ed (2 × 2 days) | Playwright end-to-end tests for editing (jsdom has no layout), an axe scan of the new screens in light and dark mode, the security checklist (§9), performance pass (100-page document, 50 charts), read-only view under 768 px, README and docs, completion reports | All gates green; the hand-off check (§8) is written down; known limits listed honestly |
| — | **Buffer** | ≈ 5 ed (15 %) | Only for overruns; nothing new starts here | — |
| **S1** | ***Stretch:* open and save `.docx`** *(review 1)* | ≈ 4 ed (estimate from the M0 spike) | **Import**: a `.docx` becomes a new document (what the schema can't hold is listed, as for paste). **Export**: *Download .docx* next to *Download PDF*. Starts only if M7 is done on time | Checkpoint S1: a document exported to `.docx` opens in Word/LibreOffice with headings, lists, tables, images and links; a Word file imports with the same fidelity as paste, and the notice names what was dropped |

**Total: ≈ 34.5 ed + 5 ed buffer** (33 before M0's findings; M0 is done, so ≈ 30.5 ed remain). With **two engineers ≈ 4½ weeks** (critical path M0 → M1 → M3 → M4 → M6b → M7);
with **one engineer ≈ 7½ weeks**. The minimum usable product (write, style, images, tables, PDF) is **M0–M4 + M6**;
charts (M5) and the list's niceties can slip behind it if needed (§5).

### 4.1 What each milestone reuses

| Existing code | Reused for |
|---|---|
| `services/auth/guard.ts` (`requireUser`, `isSameOrigin`), `services/db/client.ts` | Every new route, unchanged |
| `features/decks/utils/deck-sync.ts`, `use-deck-sync.ts` | Extracted into `createDocumentSync<T>` (M1); decks then use it too |
| `SaveStatus`, `ConflictNotice`, `ConfirmDialog`, `DropdownMenu`, `Notice`, `Field`, `Button` | Editor chrome and list actions (M2, M3), generalised from `deckId` to a store + id |
| `AllPresentations`, `PresentationCard`, `relative-time`, `attribution` | Pattern and helpers for the documents list (M2) |
| `design-system/charts/*`, `SlideChart`, `ChartEditor`, `CHART_RULES`, `LIMITS`, `chartShapeIssues` | Chart node, panel and validation (M5) |
| `services/images/openverse.ts`, `ImageEditor`'s search | Photo search in the image dialog (M4) |
| `features/themes/*` tokens | Document themes (D36) |
| `slideFileName`, `waitForSlideAssets` | File names and the JS-on fallback of the print route (M6) |
| `scripts/db-retention.mjs` | Unused assets and expired export logs (M4, M6) |
| The eval worker's long-running process (`EVAL_WORKER=external`) | Possible home for Chromium (D37) |

### 4.2 Dependencies and timeline

![Phase 3 milestones](../mocks/flow/p3-milestones.png)

![Phase 3 timeline](../mocks/flow/p3-timeline.png)

<details><summary>Mermaid sources</summary>

[`p3-milestones.mmd`](../mocks/flow/p3-milestones.mmd) · [`p3-timeline.mmd`](../mocks/flow/p3-timeline.mmd)

</details>

Engineer B starts the PDF pipeline on fixture documents in week 1, so the riskiest integration (Chromium on the real
host) is proven before the editor is finished. Engineer A owns the data model, editor, tables and images. Charts (M5)
start when the editor core is in.

### 4.3 Checkpoint demos (what you'll see at each review)

| After | Demo |
|---|---|
| M0 | A throwaway page: a document with a chart; a PDF made on the real host; the updated decision table |
| M1 | API-only: `curl` create → save → conflict; two browsers show a conflict notice on the same document |
| M2 | The Documents page with seeded documents: search a word from the body text (incl. Hindi), filter "contains charts", rename, duplicate, delete |
| M3 | Writing the Q3 review from the mocks; paste a Word file; page setup changes the page live; reload elsewhere |
| M4 | Insert a photo from Openverse, an upload and a pasted screenshot; build the revenue table with a merged cell |
| M5 | Insert a chart, paste data from a spreadsheet, switch bar → line → pie (and see the one-series rule explained) |
| M6 | Export the reference document; open the PDF: select text, follow a link, use bookmarks, zoom into a chart |
| M7 | End-to-end test run, axe report, the hand-off check |

---

## 5. Cut-lines (if a milestone runs late)

Cut **inside** milestones in this order; each cut is a backlog item, not a half-built feature:

1. Templates (stretch) and the table-of-contents page option.
2. PDF page thumbnails in the dialog → show the browser's built-in PDF viewer in an iframe instead (no `pdfjs-dist`).
3. Cell colour, split cells (keep merge), column resize (keep equal widths).
4. List: grid/list toggle, "contains" filter (keep search and sort).
5. Bookmarks and tagged PDF (keep header/footer and page numbers).
6. Openverse search in the image dialog (keep upload, paste and drop).
7. **Last resort:** server PDF → ship **browser print** of the same print route (today's slides approach) and move
   Chromium to the next release. The print route and renderer are built either way, so nothing is thrown away.

Never cut: server-side validation of documents and assets, the conflict flow, link and upload checks, autosave, alt
text, keyboard access.

---

## 6. Time-boxed variant (like Phases 1–2)

Phases 1 and 2 were delivered as short time boxes by one engineer with an AI coding agent (Phase 2's full plan was
20–28 ed; the box was under 5 hours). If you prefer that mode, the same milestones fit in **about 8 hours** as a thin
vertical slice, with the cuts below; the rest becomes backlog:

| Milestone | Box | Cut for the box |
|---|---|---|
| M0 Set up & spikes | 0:00–0:30 | Only: packages install, Chromium launches locally, one chart renders on the server |
| M1 Model, storage & API | 0:30–1:45 | Sync: copy instead of extracting (D35 becomes backlog) |
| M2 List & shell | 1:45–2:30 | Client-side title search only; no filters; no thumbnails (icon + excerpt) |
| M3 Editor core | 2:30–4:00 | No outline pane, no measured page boundaries (page breaks only), 3 fonts |
| M4 Tables, images & assets | 4:00–5:15 | No merge/resize/cell colour; upload + paste only (no Openverse) |
| M5 Charts | 5:15–6:00 | Bar, line, pie, area only in the panel (the renderer supports all 12) |
| M6 PDF | 6:00–7:00 | Chromium **locally / on the worker**; no thumbnails, no bookmarks; browser print fallback |
| M7 Hardening & hand-off | 7:00–7:30 | Gates, README, one completion report |
| Buffer | 7:30–8:00 | — |

**Recommendation:** run **M0 as specified (2 days)** whichever mode you choose. The editor engine and where Chromium
runs are the two decisions that are expensive to reverse, and both need evidence from the real host.

---

## 7. Data model and API (summary)

Full DDL with constraints, example data, queries and 41 + 2 passing checks: [`sql/`](sql/)
(`PGHOST=… PGPORT=… PGUSER=… docs/phase-3/sql/run-tests.sh`). Design notes in [11 §4](11-editor-and-pdf-design.md#4-storage-and-api).

| Table | Purpose | Key rules |
|---|---|---|
| `documents` | One row per document: `doc` JSON, `version`, attribution, server-computed `plain_text` / `excerpt` / `word_count`, generated `title` and `search` (tsvector, `simple` config) | id `doc_` + 12; doc ≤ 2 MB; title 1–200 chars; `UNIQUE (id, user_id)` for composite keys |
| `assets` | Images uploaded or imported by a user | PNG/JPEG/WebP/GIF only; ≤ 5 MB; bytes match size; `storage` `db` or `object`; imported photos keep an https source URL and attribution; one copy per file per user |
| `document_assets` | Which assets each document uses, rewritten on save | Composite foreign keys make **a cross-user reference impossible**; a used asset can't be deleted |
| `pdf_exports` | *(revised in M0)* The export queue and log: `queued → running → succeeded \| failed \| cancelled`, claimed by the worker, heartbeat | 7-day retention (D4); one active export per user and document; result fields when succeeded; error when failed |
| `pdf_export_files` | *(M0)* The finished PDF for the browser to download | Kept **at most 1 hour**; must start with `%PDF-`; ≤ 50 MB |

| Route | Notes |
|---|---|
| `GET /api/pdf-exports/:id` · `GET /api/pdf-exports/:id/file` | *(M0, D37)* Export status for polling · the finished file (owner only, kept 1 hour) |
| `GET /api/documents?cursor&q&contains&sort` | Metadata + preview, 12 per page, keyset cursor |
| `POST /api/documents` · `POST /api/documents/:id/duplicate` | Create (blank or from a template) · copy (assets are shared, not copied) |
| `GET /api/documents/:id` · `PUT /api/documents/:id` · `PATCH` · `DELETE` | Full document · save with `baseVersion` (409 on conflict with the current copy, as decks) · rename · delete |
| `POST /api/assets` · `POST /api/assets/import` · `GET /api/assets/:id` | Upload (multipart) · import an Openverse result by its id · bytes for the owner |
| `POST /api/documents/:id/pdf` | `{ pages, headerFooter, pageNumbers, bookmarks }` → **202** `{ exportId }` (queued for the worker; an active export of the same document is returned instead of a second one); 429 when rate-limited |

---

## 8. Hand-off check (written in M7, run by you)

```bash
git checkout phase-3 && npm ci && npm run db:up && npm run db:migrate
npx playwright install chromium-headless-shell   # the PDF worker's browser, once (or set PDF_CHROMIUM_PATH)
npm run dev                       # PDF_WORKER=inline by default in development: the web server renders PDFs too
```

1. **New → Document**, write the Q3 review from the mocks: a title, two headings, a highlighted sentence, a
   numbered list. Reload in another browser: identical.
2. Paste a section from a real Word file: headings, lists, a table and a link survive; the notice lists what didn't.
3. Insert an Openverse photo with alt text and a caption, a pasted screenshot, and a bar chart with pasted data.
4. Page setup: Letter, landscape, a footer with page numbers, header not on the first page.
5. **Export PDF**: page count matches the editor's boundaries; text selectable; links work; bookmarks present;
   chart sharp at 400 % zoom. Open the PDF with networking off: everything is there.
6. Documents list: search a word from the body, filter "contains charts", duplicate, delete.
7. Open the same document in two tabs, edit both: the second save shows the conflict choice; nothing is lost.

---

## 9. Security and privacy checklist (verified in M7)

✅ All verified in M7: [evidence per item](milestones/P3-M6-M7-completion.md#security-and-privacy-checklist-plan-9).


- **Validation on the server:** every saved document passes `documentSchema`; unknown nodes, marks and attributes are
  rejected; sizes are bounded (doc 2 MB, 200 images, 50 charts, tables 20 × 500). Stored JSON is untrusted on read
  (as for decks).
- **Links:** `https:`, `http:` and `mailto:` only, in the editor and in the schema; rendered with
  `rel="noopener noreferrer"`.
- **Uploads:** type sniffed from magic bytes; PNG/JPEG/WebP/GIF only (no SVG); ≤ 5 MB; dimensions checked; served with
  `Content-Type` from the row, `X-Content-Type-Options: nosniff`, `Content-Disposition: inline`, and a
  `Content-Security-Policy: default-src 'none'` on the asset response.
- **Openverse import (SSRF):** the client sends an Openverse **result id**, not a URL; the server looks the result up
  and fetches its image URL with https only, DNS resolved and **private, loopback, link-local and metadata addresses
  refused** (also after redirects, max 3), 10 s timeout, 5 MB cap, then sniffs the type.
- **PDF worker** *(revised in M0)*: Chromium opens only the app's print route with a **2-minute, one-document print
  token**; **every request outside the app's origin is aborted** (verified in M0), so a document can't make the worker
  fetch anything else, even with script; the print route sends a strict Content-Security-Policy; one fresh browser
  context per export; timeout 30 s + 0.15 s/page (≤ 90 s); 2 concurrent per worker; 10 per user per 10 minutes;
  25 pages max (D42, enforced on save); the file is kept 1 hour.
- **Authorisation:** every query scoped by `user_id`; other users' documents and assets return 404; composite keys in
  `document_assets`; same-origin check on every mutating route (existing guard).
- **Privacy:** the PDF is kept **1 hour** for download, then deleted (D37's hand-off); export logs expire after 7 days (D4); deleting an account deletes its documents,
  assets and logs (cascade tests in `sql/`).

---

## 10. Backlog (Phase 4 candidates)

1. **AI in documents** (Q26): draft a document from a prompt, rewrite or shorten a selection, "turn this table into a
   chart", using the existing providers, model chooser and evaluation pipeline, with validated document operations.
2. **Presentation ↔ document** (Q27): "Write a report from this deck" (Phase 1's D0 report mock, 07/08) and "Make
   slides from this document".
3. **`.docx` import/export** (Q24; review 5: **planned for the next phase release**): `mammoth` (import, BSD-2) and `docx` (export,
   MIT) ⚠ verify; fidelity limits documented per feature. The M0 spike showed it is feasible (≈ 4 days).
4. **Sharing and real-time co-editing** (Q28): Yjs + a collaboration server, comments, suggestions; the ProseMirror
   choice keeps this open.
5. Version history and restore (snapshots per N saves).
6. Move **slide uploads** to the asset store too (fixes Phase 1's "uploads stay in one browser", Q30).
7. Object storage for assets; image thumbnails; CDN.
8. Find & replace, table of contents with page numbers, footnotes, section breaks, text wrap.
9. Mobile editing.
10. **Editor virtualisation** for very long documents (review 2): render only the pages near the viewport, so typing
    stays fast beyond ~100 pages.
11. *(added in M7)* **Typing speed at the 25-page limit**: CSS containment with pagination that stays exact, or
    virtualisation (the M7 performance pass measured a p95 of ~18 ms for the frame after a keystroke at 25 pages).
12. *(M7)* **Paragraphs split across pages by line** (widow/orphan control), instead of moving whole (D43).
13. *(M6 time box)* PDF page thumbnails with pdf.js, page ranges, a contents page; a read-only view under 768 px.
14. *(M1 time box)* One sync engine for decks and documents (D35); rename `services/db/documents.ts` to `stored-json.ts`.
15. *(M7)* Run the end-to-end tests in Firefox and WebKit in CI (`E2E_BROWSERS`).

---

## 11. Risks

| Risk | Likelihood / impact | Mitigation |
|---|---|---|
| Users expect **true Word pagination** while editing | Medium / medium | D33 explained in the UI (boundaries drawn where the PDF breaks; the preview is exact); manual page breaks; revisit with the Pro extension or a custom paginator only if feedback demands it |
| **The worker host** isn't ready or can't run Chromium | Low / high | *M0:* the pipeline works on a worker-style process (0.12 s browser start, ≈ 290 MB, ≈ 100 ms per page). The production host is still to be named (M0 question 1); `PDF_CHROMIUM_PATH` allows any Chromium 131+; last-resort cut = browser print (§5.7) |
| ~~Recharts doesn't render on the server~~ | *Happened (M0 F1)* | Resolved by D32 revised: charts are drawn in the worker's browser on the print route, laid out at the page's content width (F2) |
| **Paste from Word** is messy (styles, lists, images as local files) | High / low | Schema-driven parsing keeps only known structure; a notice lists what was dropped; pasted images are uploaded; test corpus of real files in M0 and M3 |
| **Large documents** feel slow (React node views, whole-document saves) | Medium / medium | Charts render lazily when visible; save debounce grows with size; 2 MB cap; typing-latency budget in Checkpoint D; step-based saves are the backlog path |
| **Asset storage grows** in Postgres | Low now / medium later | Quota 200 MB per user, dedupe by hash, GC after 24 h unused; `storage = 'object'` column ready for S3/R2 |
| **Fonts differ** between editor and PDF (Hindi text especially) | Medium / medium | Self-hosted fonts only (Geist, a serif, Noto Sans Devanagari), served to both the editor and Chromium; no Google Fonts at print time |
| TipTap **Pro creep** (a needed feature turns out to be paid) | Low / medium | M0 lists every extension and its licence; only MIT packages in `package.json`; gaps built in-house or cut |
| Two engineers touching **deck-sync** during extraction | Low / high | Extraction is M1's first task behind the unchanged deck tests; decks switch over in the same PR |

---

## 12. Open questions

| # | Question | Proposed answer |
|---|---|---|
| Q24 | Is **`.docx` import/export** part of "like MS Word" for you? | ✅ *Review 1:* wanted, not mandatory → M0 spike + stretch milestone S1 |
| Q25 | **Default paper size**? | A4 (Sarvam, the Hindi evaluation case and ₹ examples suggest users in India), Letter selectable per document; a per-user default later |
| Q26 | **AI in documents** in Phase 3 or next? | ✅ *Review 1:* next release |
| Q27 | Should a document be creatable **from a presentation** (the Phase 1 report mock)? | Backlog 2; it would supersede D0's "the report is a rendering of the deck" with a real, editable document |
| Q28 | **Sharing** (view links, other editors)? | ✅ *Review 1:* only through export for now; collaboration next phase |
| Q29 | **Where does Chromium run** in production: Vercel function or the worker container? | ✅ *Review 1:* a background worker (D37) |
| Q30 | Move **slide image uploads** to the new asset store too? | Yes, right after Phase 3 (backlog 6): small, and fixes a known Phase 1 limitation |
| Q31 | **Asset storage**: Postgres bytea for now, or straight to S3/R2? | Postgres now (no new service, quota keeps it small), object storage when total assets pass ~20 GB |
| Q32 | **Templates** at launch? | Stretch: Blank + 4 starters (Report, Memo, Meeting notes, Proposal) if M3 finishes early |
| Q33 | Rename the product in the shell (D38)? | Neutral name once documents ship; your call on the name (needed by M2) |
| Q34 | *(review 2)* The Phase 3 limit of **25**: 25 **documents per user**, or 25 **pages per document**? | **Open.** Either is enforced on the server; the other limits in §9 stay |
