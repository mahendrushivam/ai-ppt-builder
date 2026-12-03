# 11 — Editor, document model & PDF pipeline (Phase 3 design)

Status: **reviewed (review 1), revised after M0** ([report](milestones/P3-M0-completion.md)) · Plan: [10](10-phase-3-plan.md) · Mocks: [design-mocks.md](design-mocks.md) ·
Schema: [`sql/`](sql/)

This document explains the choices behind decisions D28–D38 in the plan: which editor engine, what a document looks
like as data, how it is stored and saved, how pages work, and how a PDF is made. It follows the principles the app
already has and keeps them:

- **Untrusted JSON, validated on read and write** (Phase 1, D4). A document is data that zod can check, not HTML.
- **One renderer for everything** (Phase 1): the canvas, thumbnails, print view and PNG export of slides all use the
  same renderer. For documents, the editor, the list thumbnails, the print route and the PDF share one stylesheet and
  the same chart and image components.
- **Small, owned building blocks, few dependencies** (Phase 2, "no AI framework"). Each new package must earn its
  place and be MIT/BSD/Apache-licensed.

Items marked ⚠ were written without web access and are to be verified in the M0 spike, as in Phases 1–2.

---

## 1. What "like Word" means here

| Users expect | Phase 3 | Notes |
|---|---|---|
| Typing with paragraph styles, fonts, colours, lists, alignment, spacing | ✅ | Styles come from the document's theme, so a document stays consistent |
| Pages on screen, header/footer, page numbers, page setup | ✅ (D33) | Pages are drawn where the PDF will break; the export preview is exact |
| Tables, images, charts | ✅ | Charts are the app's own (12 types), not embedded Excel |
| Word's keyboard shortcuts, undo/redo, paste from Word | ✅ | Paste keeps structure the schema knows and reports what it dropped |
| Save automatically, open anywhere | ✅ | Server-side saving with conflicts, as decks |
| A faithful PDF | ✅ | Server-rendered; text, links and vector charts intact |
| `.docx` files, comments, track changes, co-editing | Backlog | Q24, Q28 |

---

## 2. Editor engine: options compared

| Criterion | **TipTap 3** (ProseMirror) | Lexical | Slate / Plate | CKEditor 5 | TinyMCE 7 | BlockNote | ONLYOFFICE / Collabora |
|---|---|---|---|---|---|---|---|
| Licence of what we'd use | MIT (core + open extensions); some extensions are paid "Pro" ⚠ | MIT | MIT | GPL-2+ or commercial ⚠ | GPL-2+ (since v7) or commercial ⚠ | MPL-2.0; some export packages GPL/commercial ⚠ | AGPL (ONLYOFFICE CE) / MPL (Collabora), separate servers |
| Fits our design system (headless, Tailwind/Radix toolbar) | ✅ headless | ✅ headless | ✅ headless | ⚠ own UI, themable | ⚠ own UI | ⚠ Notion-like UI | ✗ their own full UI in an iframe |
| Strict schema (what can exist in a document) | ✅ ProseMirror schema; paste is parsed through it | ✅ node classes | ⚠ by convention, normalisers | ✅ model schema | ⚠ HTML filtering | ✅ block schema | n/a (DOCX model) |
| JSON we can validate with zod | ✅ | ✅ | ✅ | ⚠ HTML or its model | ✗ HTML | ✅ | ✗ binary DOCX |
| Tables with merge and resize | ✅ `prosemirror-tables` | ⚠ improving | ⚠ plugins | ✅ | ✅ | ⚠ basic | ✅ |
| React node views (our charts) | ✅ `ReactNodeViewRenderer` | ✅ decorator nodes | ✅ | ⚠ widgets | ⚠ | ✅ custom blocks | ✗ |
| Static rendering without the editor (thumbnails, print) | ✅ static renderer ⚠ or our own walker | ✅ own walker | ✅ own walker | ⚠ | ⚠ | ✅ | n/a |
| Paste from Word / Google Docs | ✅ via schema parsing | ✅ | ⚠ | ✅ (best-in-class "paste from Office") | ⚠ PowerPaste is premium | ⚠ | ✅ |
| Pagination while editing | ⚠ Pro extension | ✗ | ✗ | ⚠ premium | ⚠ premium | ✗ | ✅ native |
| Path to co-editing | ✅ Yjs (`y-prosemirror`) + Hocuspocus (MIT) | ✅ Yjs | ✅ Yjs | ⚠ premium cloud | ⚠ | ✅ Yjs | ✅ native |
| Maturity / ecosystem | High (ProseMirror since 2015) | High (Meta) | Medium (Slate still 0.x) | High | High | Medium | High, but a different product |

**Recommendation: TipTap 3 with MIT extensions only** (D29). It gives a strict schema (the property that keeps decks
safe today), React node views for the chart and image components we already have, the tables package Word users
expect, and the best-trodden path to co-editing. The two things its ecosystem charges for — pagination while editing
and DOCX conversion — are exactly the two things this plan designs around (D33) or defers (Q24).

**Would change the choice:** if M0 shows that an essential feature we planned is Pro-only and hard to build, or typing
latency on a 100-page document misses the 16 ms budget with our node views, re-run this table with Lexical. If the
business need turns out to be DOCX fidelity above all (Q24), an ONLYOFFICE/Collabora integration is a different
product and needs its own plan.

**Extensions in scope (MIT, verified in M0; every `@tiptap/*` package pinned to one exact version, 3.35.0):** StarterKit (paragraph, headings, bold, italic, strike, underline,
link, lists, blockquote, horizontal rule, hard break, undo/redo, drop and gap cursors), TextStyle kit (colour, font
family, font size, line height), Highlight, TextAlign, TaskList/TaskItem, TableKit, Placeholder, CharacterCount; **our own**: `subscript` and `superscript` marks (the published
ones stopped at 3.31.3, M0 F5), `pageBreak`, `image` (asset-based), `chart`, paragraph
`variant` (title, subtitle, caption), `indent`, page boundaries plugin, paste report plugin.

---

## 3. The document model

### 3.1 Shape

```jsonc
{
  "id": "doc_q3review0001",
  "title": "Q3 Business Review",
  "settings": {
    "pageSize": "A4",                 // "A4" | "Letter"
    "orientation": "portrait",        // "portrait" | "landscape"
    "margins": "normal",              // "normal" 2.54 cm | "narrow" 1.27 cm | "wide" 5.08 cm
    "header": { "left": "Q3 Business Review", "right": "Q3 2026", "skipFirstPage": true },
    "footer": { "left": "Confidential", "pageNumbers": "n-of-total" },   // "none" | "n" | "n-of-total"
    "themeId": "report"               // "report" | "paper" | "editorial" | "sunset" (D36)
  },
  "content": {                        // ProseMirror JSON
    "type": "doc",
    "content": [
      { "type": "paragraph", "attrs": { "variant": "title" }, "content": [{ "type": "text", "text": "Q3 Business Review" }] },
      { "type": "heading", "attrs": { "level": 1 }, "content": [{ "type": "text", "text": "1. Executive summary" }] },
      { "type": "paragraph", "content": [
        { "type": "text", "text": "Revenue grew 12%", "marks": [{ "type": "bold" }] },
        { "type": "text", "text": " quarter on quarter." } ] },
      { "type": "image", "attrs": { "assetId": "asset_workshop00000001", "alt": "Eight people around a whiteboard",
                                    "width": 75, "align": "center", "caption": "Figure 2. Customer workshop. Photo: Openverse, CC BY 2.0." } },
      { "type": "chart", "attrs": { "chartType": "bar", "categories": ["North", "South", "East", "West"],
                                    "series": [{ "name": "FY25", "values": [42, 55, 31, 48] }, { "name": "FY26", "values": [51, 63, 36, 59] }],
                                    "title": "Revenue by region (₹ crore)", "showTitle": false, "legend": "top",
                                    "width": 100, "align": "center", "caption": "Figure 1. Revenue by region, FY25 vs FY26 plan." } },
      { "type": "pageBreak" }
    ]
  },
  "createdAt": "2026-10-14T09:12:00.000Z",
  "updatedAt": "2026-10-14T11:02:41.000Z"
}
```

### 3.2 Allowlist

| Kind | Allowed | Attributes and rules |
|---|---|---|
| Blocks | `paragraph`, `heading` (1–3), `blockquote`, `bulletList`, `orderedList`, `listItem`, `taskList`, `taskItem`, `horizontalRule`, `pageBreak`, `table`, `tableRow`, `tableHeader`, `tableCell`, `image`, `chart` | `paragraph.variant` ∈ normal/title/subtitle/caption; `textAlign` ∈ left/center/right/justify; `lineHeight` ∈ 1, 1.15, 1.5, 2; `indent` 0–8; `orderedList.start` 1–9999; `taskItem.checked`; cells: `colspan`/`rowspan` 1–20, `colwidth` in % of the table, `background` from the theme palette |
| Inline | `text` (≤ 10 000 chars per node), `hardBreak` | — |
| Marks | `bold`, `italic`, `underline`, `strike`, `subscript`, `superscript`, `link`, `textStyle`, `highlight` | `link.href` must be `https:`, `http:` or `mailto:` (≤ 2 000 chars); `textStyle.color` `#rrggbb`; `fontFamily` from the curated list; `fontSize` 8–72 pt; `highlight.color` from the palette |
| `image` | — | `assetId` must match `^asset_[a-z0-9]{16}$` and belong to the owner (checked on save, §4.2); **no `src` attribute**, so no inline data or remote URLs; `alt` ≤ 300 (required unless `decorative: true`); `width` 25/50/75/100; `align`; `caption` ≤ 300 |
| `chart` | — | `chartType`, `categories`, `series` use **`chartFields` and `chartShapeIssues` from the deck schema** (same limits: 12 categories, 4 series, the per-type rules); `title` ≤ 80; `legend` none/top/bottom/right; `width`; `align`; `caption` ≤ 300 |
| Whole document | — | ≤ 2 MB JSON; ≤ 200 images; ≤ 50 charts; tables ≤ 20 columns × 500 rows; nesting depth ≤ 12 (lists); title 1–200 chars |

Unknown node types, marks or attributes make the save fail with a message naming the path (`content[14].attrs.src is
not allowed`), like deck validation today. The editor can't produce them, so a failure means a bug or a hand-crafted
request.

### 3.3 Versioning

`doc_version = 1` for this shape. A later shape adds `migrateDocument(v → v + 1)` steps applied on read, and saves
write the newest version, the same approach `decks.doc_version` was designed for.

### 3.4 Derived data (server-side, on every save)

A single walk of the validated JSON produces: **plain text** (for search; ≤ 400 000 chars), an **excerpt** (the first
300 characters of body text), the **word count** (`Intl.Segmenter` with `granularity: "word"`, which counts Hindi
correctly), **counts** of images, charts and tables (for the list's chips and filter), the **asset ids** (rewritten
into `document_assets` in the same transaction), and the **preview** for the thumbnail (the first top-level blocks
up to ~6 KB). The page count needs layout, so it is the editor's measured number, display-only and clamped, replaced
by the exact count after each PDF export.

---

## 4. Storage and API

### 4.1 Tables

See [`sql/0007_documents_proposal.sql`](sql/0007_documents_proposal.sql) and the tests next to it. Highlights:

- `documents` mirrors `decks` (text id with a prefix, JSON doc, generated title, optimistic version, attribution) and
  adds a generated `tsvector` for search with the **`simple`** configuration (no stemming), so Hindi and English are
  matched as typed. The database must be UTF-8 for this; M1's `db:check` asserts it (the Docker image's default is).
- `assets` stores bytes in Postgres with a `storage` column ready for `object` (S3/R2/Vercel Blob) and checks that
  the declared size matches the bytes and that imported photos keep their https source and attribution.
- `document_assets` uses **composite foreign keys** `(document_id, user_id)` and `(asset_id, user_id)`, so even a bug
  in the app can't link one user's document to another user's image, and a used image can't be deleted.
- `pdf_exports` logs each export for rate limits and failures, expires after 7 days, and never stores the file.

### 4.2 Routes

Every route uses `requireUser` and the same-origin check, scopes by `user_id`, and answers 404 for other users' rows
(as decks do).

| Route | Behaviour |
|---|---|
| `GET /api/documents` | `?cursor=<updatedAt,id>&q=&contains=images\|charts\|tables&sort=edited\|created\|name` → 12 items of `{ id, title, excerpt, counts, wordCount, pageEstimate, version, meta, preview, updatedAt }` and `nextCursor`. Search uses `websearch_to_tsquery('simple', q)` |
| `POST /api/documents` | `{ id, title?, template? }` → created with version 0. The id is chosen by the browser (as decks), so a retried create can't make two |
| `GET /api/documents/:id` | The full validated document and its version |
| `PUT /api/documents/:id` | `{ doc, baseVersion, source }` → validates, derives (§3.4), checks every `assetId` belongs to the user, saves if still at `baseVersion`; **409** with the current copy otherwise (the existing conflict flow) |
| `PATCH /api/documents/:id` | Rename (list action) — a small save with `baseVersion` |
| `POST /api/documents/:id/duplicate` | New id, "Copy of …", same assets (shared, not copied: they're immutable) |
| `DELETE /api/documents/:id` | Deletes; its assets become unused and are collected after 24 h |
| `POST /api/assets` | Multipart; sniff type from the first bytes, check size, dimensions and the 200 MB quota, dedupe by SHA-256 → `{ assetId, width, height }` |
| `POST /api/assets/import` | `{ openverseId }` → the server fetches the result's image through the SSRF guard (plan §9) → `{ assetId, attribution, sourceUrl }` |
| `GET /api/assets/:id` | Bytes for the owner, `Cache-Control: private, max-age=31536000, immutable` (assets never change), `nosniff`, CSP `default-src 'none'` |
| `POST /api/documents/:id/pdf` | §7 |

### 4.3 Saving (D35)

`createDeckSync` already does what documents need: load, debounce, whole-snapshot saves with `baseVersion`,
retries with backoff, conflicts that stop saving until the user chooses, `flush()` before sign-out, best-effort saves
on unload. M1 extracts it into `createDocumentSync<T>({ store, api, getId, getVersion })`; decks switch to it in the
same change, behind their existing tests.

Differences for documents: the store holds **only the open document** in full (the list holds metadata, D34); the
debounce grows with size (0.5 s under 100 KB, 2 s under 1 MB, 5 s above) so long documents don't flood the server;
the request body stays under the host's limit (2 MB cap vs Vercel's 4.5 MB ⚠). Undo/redo is ProseMirror's history
(per session, like decks' undo).

**Later (co-editing):** switch from snapshots to ProseMirror steps / Yjs updates. Keeping the document as ProseMirror
JSON makes that a transport change, not a format change.

---

## 5. Rendering: one stylesheet, three consumers

```
documents/styles/document.css   ← typography, spacing, tables, figures, page chrome; CSS variables from the theme
        │
        ├── Editor (TipTap) ............ .ProseMirror content inside page sheets (P3-02)
        ├── Static renderer (React) .... list thumbnails (zoom 0.27), read-only view, print HTML
        └── PDF (Chromium) ............. the print HTML + @page rules
```

- **Units:** the page is laid out in CSS `mm`/`pt` (A4 = 210 × 297 mm), which the editor shows at 96 dpi × zoom, so
  line breaks in the editor and the PDF come from the same box widths and fonts.
- **Fonts:** a curated, **self-hosted** set (Geist, a serif, Noto Sans Devanagari, plus 3 common families), loaded
  from our own origin by the editor and served from disk to Chromium. Nothing is fetched from Google Fonts at print
  time.
- **Static renderer:** a React walker over the validated JSON (~200 lines), or TipTap's static renderer with our
  node mappings if it meets our needs ⚠. Chart and image nodes render the **same components** as the editor's node
  views.
- **Charts** *(M0 F1, F2)*: Recharts 3 draws nothing outside a browser (it lays out in effects), so the static renderer
  only ever runs **in a browser**: thumbnails in the user's browser, PDFs in the worker's Chromium. The print page is
  laid out at the page's content width before printing, so charts measure the size they will print at.
- **Fonts** *(M0 F3)*: static instances only (Geist non-variable, Noto Serif, Noto Sans Devanagari); the `@page`
  margin boxes name the font family explicitly, because they inherit from the root element, not the document.

---

## 6. Pages in the editor (D33)

**The problem.** ProseMirror edits one continuous flow. Word reflows content across physical pages as you type. Doing
that in a browser means splitting paragraphs and tables across page nodes on every keystroke — the hardest part of
any web word processor (TipTap sells it as a Pro extension ⚠; CSS Regions, which would have made it easy, never
shipped in Chromium).

**The design.** Content flows in one column that is exactly the page's content width. A **page boundaries plugin**
measures the top-level blocks after each change (batched per animation frame) and fills pages greedily up to the
content height (page height − margins − header/footer), following the **same break rules the print CSS uses**:

| Rule | Print CSS | Editor plugin |
|---|---|---|
| Manual page break | `break-before: page` on `pageBreak` | Starts a new page |
| Headings stay with the next block | `break-after: avoid` | Moves a heading to the next page if its next block doesn't fit |
| Images and charts aren't split | `break-inside: avoid` | Moves the figure to the next page |
| Tables split between rows, header row repeats | `thead { display: table-header-group }`, `tr { break-inside: avoid }` | Splits at the row that overflows |
| Paragraphs split between lines, 2-line orphans/widows | `orphans: 2; widows: 2` | Splits at line boxes (`Range.getClientRects`) |

**Measured in M0:** the estimate matched the PDF exactly for a 4-page and a 23-page document. Long documents type
slowly because of the browser's layout of one very long editable element, not because of the measurement; CSS
`content-visibility: auto` on top-level blocks, with every block rendered once after opening (≈ 1 s for 76 pages, in
idle time), brings p50 from 22 to 13 ms while keeping the estimate exact (F6).

Boundaries are **decorations** (they never change the document): the grey gap, the footer of one sheet and the header
of the next, as in P3-03. The editor's count feeds the status bar and the list. Where the approximation and Chromium
disagree (rare: sub-pixel line heights, font hinting), **the PDF is the truth**, and the export dialog's preview is the
PDF itself. If users need exact pages while typing, revisit with the Pro extension or a custom reflow (backlog).

---

## 7. PDF pipeline (D32, D37)

### 7.1 Options compared

| Option | Output quality | Matches the editor | One-click download | Ops cost | Verdict |
|---|---|---|---|---|---|
| **Headless Chromium on our server** (`playwright-core` `page.pdf()`) | Vector text and SVG charts, links, bookmarks, tagged ⚠ | ✅ same HTML/CSS engine as the editor (Chrome users) | ✅ | Chromium binary (~60 MB compressed ⚠), 1–2 s per render | **Chosen** |
| Browser print (today's slide export) | Good in Chrome; varies by browser | ✅ in Chrome | ✗ print dialog, user picks "Save as PDF" | None | **Fallback** (Print… button) |
| Gotenberg (Chromium in a Docker service) | Same as Chromium | ✅ | ✅ | An extra service to run | Alternative host for the same approach |
| `@react-pdf/renderer` / pdfmake | Vector | ✗ a second layout engine: every node, table and chart re-implemented | ✅ | Low | Rejected: breaks "one renderer" |
| jsPDF + html2canvas | Raster screenshots, blurry, text not selectable | ~ | ✅ | Low | Rejected |
| Paged.js (polyfill) + print | Good paged preview | ✅ | ✗ still the print dialog | Low | Useful idea for the preview, not the file |
| WeasyPrint / Prince / DocRaptor | Excellent paged media | ✗ different engine (and no JS/SVG charts parity) | ✅ | Python service / licence / data leaves us | Rejected for now |

### 7.2 How an export runs *(revised in M0 for the background worker, D37/D39)*

```
Browser  Export PDF ─▶ flush pending saves ─▶ POST /api/documents/:id/pdf { options }
Web      requireUser · same-origin · rate limit (10 / 10 min) · INSERT pdf_exports (queued)   ─▶ 202 { exportId }
Browser  polls GET /api/pdf-exports/:id  (queued → running → succeeded | failed)
Worker   claim: UPDATE … WHERE id = (SELECT … FOR UPDATE SKIP LOCKED)  · heartbeat every 15 s
         token = HMAC(exportId.documentId.expiry)                       ← one document, 2 minutes
         context = browser.newContext()   (one Chromium per worker, a fresh context per export)
         context.route("**/*"): the app's origin → continue; anything else → abort    ← verified in M0
         page.goto(APP_INTERNAL_URL/documents/:id/print?token=…)   ← same renderer and stylesheet as the editor
         wait for window.__printReady (fonts loaded, charts drawn, images settled)
         page.pdf({ preferCSSPageSize, printBackground, outline: true, tagged: true })  ← both verified in M0
         INSERT pdf_export_files (kept 1 h) + UPDATE pdf_exports (succeeded, pages, bytes) in one transaction
Browser  GET /api/pdf-exports/:id/file ─▶ application/pdf, Content-Disposition: attachment; filename="…pdf"
```

Measured in M0: browser start ≈ 0.12 s; 4 pages ≈ 0.9 s; 23 pages ≈ 1.9 s; 68 pages ≈ 4.2 s; 169 pages with 150
charts ≈ 16 s; ≈ 290 MB per Chromium; ≈ 26 KB per page.

- **Header/footer and page numbers:** CSS `@page` margin boxes (`@bottom-right { content: "Page " counter(page) " of "
  counter(pages) }`, `@page :first { … }` for "not on first page"), **verified in M0** on Chromium 141 (needs 131+).
  User text is escaped into CSS strings (`cssString()`; a header with quotes, `}` and `</style>` printed as written).
- **Bookmarks and tagged PDF:** from the headings, via `page.pdf({ outline: true, tagged: true })`, **verified in M0**
  (bookmarks list every heading; the PDF has a structure tree).
- **Which version is exported:** the latest saved version (the dialog flushes first); the response carries it, and the
  dialog shows "v37 · saved 14:02".
- **Browser reuse:** one browser per process, a fresh context per export, restarted after 100 exports or a crash.
- **Where it runs (D37, review 1):** a background worker (`npm run pdf:worker`, like `npm run eval:worker`); in
  development `PDF_WORKER=inline` lets the web server do it. The worker takes `PDF_CHROMIUM_PATH`, so a host can use a
  distro or container Chromium (131+).

### 7.3 Tests

`npm run test:pdf` (its own Vitest config, needs Chromium, like `test:db` needs Postgres): render fixture documents,
then check with `pdfjs-dist` the page count, extracted text (incl. Hindi), link annotations, the outline, that charts
are vector (no image XObject for them), and that **no request left the page** (the route handler records every
attempt).

---

## 8. Accessibility

- The editor is a labelled `contenteditable` (ProseMirror) with `aria-multiline`; the toolbar is
  `role="toolbar"` with roving `tabindex`, **Alt+F10** to reach it, `aria-pressed` on toggles, and every control
  labelled with its shortcut. Node views (image, chart) are focusable and announce their type and alt text/title.
- Images need alt text unless marked decorative; charts need a title or caption (used as their accessible name).
- Theme colours meet WCAG AA contrast for text; highlight colours are checked against the text colour.
- The PDF is tagged with headings and bookmarks ⚠; link text is preserved.
- M7 runs axe on the list, the editor (with each panel open) and the export dialog, in light and dark mode, as in
  Phases 1–2.

---

## 9. Performance budget

| Measure | Budget | How |
|---|---|---|
| Typing latency | p95 < 16 ms up to ~30 pages; < 25 ms at 100 pages *(M0: short 18 ms; 76 pages 21 ms with containment)* | `content-visibility: auto` with warm-up; node views memoised; charts render only when visible |
| Page boundary measurement | < 8 ms per change | Measure only blocks after the change; cache heights |
| Open a 2 MB document | < 1.5 s to editable | One fetch; charts lazy; images `loading="lazy"` |
| List page | < 300 ms server time | Metadata + preview only; keyset paging; indexes in `sql/` |
| PDF, 20 pages with 5 charts and 5 images | < 5 s warm, < 10 s cold *(M0: 23 pages with 20 charts in 1.9 s)* | Browser reuse; origin-only requests |

---

## 10. Security

The checklist is in the plan ([10 §9](10-phase-3-plan.md#9-security-and-privacy-checklist-verified-in-m7)). The
design choices that make it hold:

1. **No HTML in storage** and no raw-HTML node: paste goes through the schema; the server validates again.
2. **Images are references to our own assets**, never URLs: the editor, thumbnails and PDF never load a third-party
   URL, and the schema has no `src` to abuse.
3. **The PDF worker can't reach beyond the app's origin** (verified in M0), and the print page runs only our own build,
   under a strict Content-Security-Policy, with a one-document print token.
4. **Uploads are sniffed, bounded and served inertly** (no SVG, `nosniff`, CSP).
5. **Ownership is enforced twice**: `user_id` in every query and composite keys in the database.
