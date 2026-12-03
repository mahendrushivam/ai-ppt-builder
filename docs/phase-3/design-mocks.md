# Design mocks: Phase 3 · documents (listing, Word-like editor, images, charts, PDF export)

Status: **draft for review** · Plan: [10](10-phase-3-plan.md) · Design: [11](11-editor-and-pdf-design.md) · All
Phase 3 screens in one file: [Phase3-design-mocks.pdf](../mocks/Phase3-design-mocks.pdf)

- Same tokens, chrome and slide renderer as Phases 1–2 (`src/screens_phase3.py` imports `parts.py`; new styles are
  scoped to new class names, so earlier renders are unchanged). HTML versions are in [`mocks/html/`](../mocks/html/)
  (`p3-*.html`): open them in a browser to zoom in.
- **Orange numbered circles are design notes, not UI.** Items tagged **BACKLOG**, **LATER** or **STRETCH** reserve a
  place in the layout; they are not in the Phase 3 scope (plan §2).
- The example document ("Q3 Business Review") continues the Phase 1 mocks' Q3 story. **Its numbers are illustrative
  content**, not data.
- Document pages are drawn at real A4 size (210 × 297 mm at 96 dpi) with Normal margins, so the editor mocks show
  true proportions.

| Id | Screen | Milestone |
|---|---|---|
| [P3-00a](../mocks/png/p3-00a-architecture.png) | Documents architecture (diagram) | all |
| [Milestones](../mocks/flow/p3-milestones.png) · [Timeline](../mocks/flow/p3-timeline.png) | Dependencies and a two-engineer timeline | all |
| [P3-01](../mocks/png/p3-01-documents-list.png) | Documents list | P3-M2 |
| [P3-02](../mocks/png/p3-02-editor-write.png) | Editor: write and style | P3-M3 |
| [P3-03](../mocks/png/p3-03-editor-chart.png) | Editor: charts | P3-M5 |
| [P3-04](../mocks/png/p3-04-insert-image.png) | Editor: insert an image | P3-M4 |
| [P3-05](../mocks/png/p3-05-tables-page-setup.png) | Editor: tables and page setup | P3-M3, P3-M4 |
| [P3-06](../mocks/png/p3-06-export-pdf.png) | Export PDF | P3-M6 |
| [P3-07](../mocks/png/p3-07-states.png) | States: new, empty, saving, paste, uploads, PDF, keyboard, small screens, selection, links, limits | P3-M2 … P3-M7 |

## P3-00 · Architecture

![P3-00a](../mocks/png/p3-00a-architecture.png)

Documents sit next to decks and reuse the shell, auth guard, sync engine (extracted, D35), themes, and the chart and
image components. Three things are new: the **editor engine** (TipTap, D29), the **asset store** (D31) and the
**server-side PDF renderer** (D32). The renderer receives static HTML from the same renderer the list thumbnails use,
runs no JavaScript, and has every request intercepted: images and fonts are served from our storage, everything else
is aborted. Details in [11](11-editor-and-pdf-design.md).

![Milestones](../mocks/flow/p3-milestones.png)

The thick-bordered milestones are the minimum usable product (write, style, tables, images, PDF). Charts (M5) and
the list (M2) run in parallel.

![Timeline](../mocks/flow/p3-timeline.png)

## P3-01 · Documents list
![P3-01](../mocks/png/p3-01-documents-list.png)

1. **Documents** in the sidebar, with its count, under Presentations. The sidebar title becomes neutral (*AI
   Workspace*, D38/Q33).
2. **New** becomes a menu: *New presentation*, *New document*, *From a template…* (P3-07 cell 1).
3. **Recents mix both kinds**, each with a type icon (slides or page). The live-generation dot of presentations is
   unchanged.
4. **New document** creates a blank A4 document and opens it with the cursor in the title.
5. **Import .docx** is shown as *backlog* to reserve its place (Q24).
6. **Search titles and text**, on the server (Postgres full-text with the `simple` configuration, so Hindi matches as
   typed). The list no longer holds whole documents (D34), so search can't be client-side like presentations.
7. **Filters:** *All*, *Owned by me*, *Shared* (later, Q28). **Contains** filters by images, charts or tables, from
   counts the server derives on save.
8. **Thumbnail:** the top of page 1, drawn by the **static renderer** from the preview the list API returns (the
   first blocks, ~6 KB) with the document's theme. Not a screenshot, so it is always current and costs no storage.
9. **Card details:** pages (the editor's measured count, exact after a PDF export), words, last edit; chips for the
   owner (attribution, as presentations) and what the document contains.
10. **On hover:** *Open*, a direct **PDF** download with the document's settings, and the menu.
11. **The menu:** Open, Rename, Duplicate, Download PDF, Delete (with the same confirm dialog as presentations).
    Duplicate shares images (assets are immutable) rather than copying them.
12. **Paging:** 12 per page, loaded from the server with a keyset cursor; sort by last edited, created or name; grid
    or list view.

## P3-02 · Editor: write and style
![P3-02](../mocks/png/p3-02-editor-write.png)

1. The editor uses the **collapsed rail**, like the deck editor; *Documents* is the current section.
2. **Save state**: the same indicator as decks (*Saving…*, *Saved*, *Offline · changes kept*, conflict), from the
   shared sync engine.
3. **Undo/redo** (Ctrl+Z, Ctrl+Shift+Z / Ctrl+Y): ProseMirror's history, kept while the document is open, as decks.
4. **Page setup** opens the right panel (P3-05).
5. **Export PDF** (P3-06).
6. **Outline**: Title and Headings 1–3; click to scroll; collapsible (P3-03 shows it collapsed). Footer: pages, words,
   reading time, paper.
7. **Style, font, size.** Fonts are a curated, self-hosted list (theme fonts, a serif, Noto Sans Devanagari and a
   few common families), so the editor and the PDF always use the same files. Sizes 8–72 pt.
8. **Character formatting:** bold, italic, underline, strikethrough, text colour (theme palette + custom) and
   highlight. Superscript, subscript and *Clear formatting* are under **…**.
9. **Paragraph formatting:** align left, centre, right, justify; line spacing (1.0, 1.15, 1.5, 2.0); bulleted,
   numbered and check lists; decrease/increase indent.
10. **Insert:** link (Ctrl+K), **Image** (P3-04), **Chart** (P3-03), **Table** (P3-05), page break (Ctrl+Enter).
    Horizontal rule and quote are under **…**. *Find* (Ctrl+F) searches inside the document.
11. **Paragraph styles** with a live preview and Word's shortcuts (Ctrl+Alt+0–3). Styles come from the document's
    **theme**, so changing the theme restyles the whole document without touching its content (D36).
12. **The page** at 100 %: A4 with real margins, content width and fonts identical to the PDF. Editing is continuous;
    page boundaries are drawn where the PDF will break (D33, P3-03 note 3).
13. A **highlight** applied to a sentence.
14. **Tables** flow with the text; *Table 1.* is a caption paragraph (the `caption` style). Automatic figure and
    table numbering is backlog.
15. **Status bar:** page *n* of *N*, word count, and spelling by the browser's own spellchecker (no custom dictionary
    in Phase 3).
16. **Zoom** 50–200 % and **Fit width**. Zoom never changes the document or the PDF.

## P3-03 · Editor: charts
![P3-03](../mocks/png/p3-03-editor-chart.png)

1. With a panel open, the **outline collapses** so the page keeps its full width.
2. **Chart** inserts a bar chart with sample data at the cursor and opens its panel.
3. **A page boundary:** the end of page 1 (footer), a gap labelled *Page 2*, and page 2's header. Boundaries are
   decorations computed by measuring the content with the same break rules as the PDF; they are never saved in the
   document ([11 §6](11-editor-and-pdf-design.md#6-pages-in-the-editor-d33)).
4. **The chart panel** docks on the right. It is the slide **ChartEditor**, refactored in M5 to take chart data
   instead of a deck block, so slides and documents share one editor.
5. **The 12 chart types** from slides, with the same rules (`CHART_RULES`): pie, funnel and treemap take one series,
   scatter two, sizes and flows can't be negative.
6. **Title inside the chart** (off here, because the figure has a caption).
7. **Data grid:** edit cells, add categories and series up to the shared limits (12 × 4), or **paste from a
   spreadsheet** (tab-separated). An invalid edit keeps the last valid chart and says why, as on slides.
8. **Colours** come from the document theme's chart palette.
9. **Footer with page numbers**, drawn in the editor exactly as in the PDF ("Page 1 of 4").
10. **The chart's floating toolbar:** *Edit data*, type, width (25–100 %), alignment, *Caption*, duplicate, delete.
    A chart is one block: arrow keys move past it, Delete removes it, undo brings it back.
11. **Width and legend**, and the shared-rules notice.
12. **The chart on the page** is rendered by the same components as slide charts (`design-system/charts`). Handles
    resize its width in steps; its height follows a fixed aspect ratio so the PDF can draw it at a known size.

## P3-04 · Editor: insert an image
![P3-04](../mocks/png/p3-04-insert-image.png)

1. **Image** in the toolbar opens this dialog. Pasting or dropping an image into the page skips it and inserts at
   the cursor (P3-07 cell 6).
2. **Upload:** PNG, JPEG, WebP or GIF up to 5 MB. The server checks the real type from the file's bytes, not its
   name; SVG and HEIC are refused with a clear message.
3. **Search photos:** Openverse, the same search slides use, showing only results whose licence allows reuse.
4. **Paste or drop:** explains the shortcut; same checks and storage.
5. **Preview** of the selected photo.
6. **Results** in a grid, keyboard-navigable with arrow keys; the selection is marked.
7. **Attribution:** creator, licence (linked) and size, saved with the image.
8. **Alt text** is required unless the image is marked *decorative*; it's used by screen readers and in the tagged
   PDF.
9. **Caption with credit**, on by default for Openverse photos so the licence is honoured in print.
10. **Width** (25/50/75/100 %) and **position**. Text wrap around images is backlog.
11. **The image is copied to your account** (the asset store, D31). The document then opens and prints the same on
    any device, and the PDF renderer never fetches from the internet. The server does the copy from an Openverse
    result id through an SSRF guard (plan §9).

## P3-05 · Editor: tables and page setup
![P3-05](../mocks/png/p3-05-tables-page-setup.png)

1. **The table toolbar** appears above a table when the cursor is in it: insert rows above/below and columns
   left/right.
2. **Resize columns** by dragging a border. Widths are stored in % of the table, so they survive a change of paper
   size or orientation.
3. **Select cells** by dragging or Shift+arrows, then **Merge cells** or **Split**; toggle the **header row** (it
   repeats on every PDF page the table spans); cell colour from the theme palette; delete the table. Tab moves to the
   next cell; Tab in the last cell adds a row.
4. **Page setup** opens this panel (it replaces the outline while open).
5. **Paper size:** A4 (default, Q25) or Letter.
6. **Orientation:** portrait or landscape.
7. **Margins:** Normal, Narrow, Wide. Custom margins are backlog.
8. **Header:** left and right text, and **not on the first page** (for a cover).
9. **Footer:** text and page numbers (*none*, *1*, *Page 1 of 4*).
10. **Theme:** *Report* (new, the Phase 1 report mock's look), *Paper*, *Editorial*, *Sunset*. A theme sets fonts,
    heading colour and chart colours; *Midnight* isn't offered because dark pages don't print (D36).
11. **Table** in the toolbar inserts a table from a size grid (up to 10 × 10; tables can grow to 20 columns × 500
    rows).

## P3-06 · Export PDF
![P3-06](../mocks/png/p3-06-export-pdf.png)

1. **Export PDF** saves any pending change first, then opens this dialog and starts the render.
2. **"Preview is the exact PDF"**: the thumbnails are drawn from the file the server made (with `pdfjs-dist`), with
   its page count and size. If the thumbnails are cut (plan §5.2), the browser's built-in PDF viewer shows the file
   instead.
3. **Pages** of the real PDF; selecting one enlarges it.
4. **What the PDF keeps:** same page size, fonts and styles as the editor; selectable and searchable text; vector
   charts; clickable links.
5. **File name** from the title (`q3-business-review.pdf`), using the slide export's file-name rules.
6. **Pages:** all, the current page, or a range.
7. **Include:** header and footer, page numbers, **bookmarks from headings**; a contents page is later.
8. **PDF details:** embedded fonts (incl. Devanagari), bookmarks, images from the account, vector charts, **the
   document version exported**, metadata (title, author).
9. **Paper** summary with a link to Page setup; the dialog doesn't duplicate those settings.
10. **Print…** opens the same print HTML in the browser's print dialog: the fallback, and what users of today's slide
    export already know.
11. **Status:** *Ready · made in 2.1 s*; while rendering, progress by page (P3-07 cell 7).
12. **Download PDF.**

## P3-07 · States
![P3-07](../mocks/png/p3-07-states.png)

1. **New document** from the sidebar's New menu (Ctrl/⌘ + Shift + D).
2. **Templates** *(stretch, Q32)*: Blank plus starters. Each is a normal document JSON, validated like any other.
3. **Empty state** of the Documents page.
4. **Saving and conflicts:** the decks' indicator and conflict choice, shared through the extracted sync engine.
5. **Paste from Word / Google Docs:** structure the schema knows (headings, lists, tables, links, bold, italic…) is
   kept; the notice names what was dropped and offers *Undo paste* and *Paste as plain text*. Pasted images are
   uploaded to the asset store.
6. **Images:** drop target, upload progress (the image shows at once; the save waits for the upload), and the
   messages for a wrong type or a file over 5 MB.
7. **PDF export:** progress by page, the busy queue (2 renders at a time), and a failure with *Try again* and
   *Print instead*. Editing continues while the PDF is made from the saved version.
8. **Keyboard:** Word-compatible shortcuts, Alt+F10 to reach the toolbar, Ctrl+/ for the full list.
9. **Small screens:** under 768 px a document opens read-only, fit to width, with *Download PDF*. Mobile editing is
   backlog.
10. **Selection toolbar:** appears above (never over) a selection with the common commands. Comments and *Ask AI*
    are reserved slots for later phases (Q26, Q28).
11. **Links:** only `https:`, `http:` and `mailto:` are accepted, in the editor and again by the server's schema, so
    a pasted or hand-crafted link can't carry script.
12. **Limits (proposed):** 2 MB of content (~300 pages of text), 5 MB per image and 200 per document, 50 charts,
    tables up to 20 × 500, PDFs up to 300 pages and 30 s; a warning appears near the size limit.

## Rebuild

```bash
python3 docs/mocks/src/build.py p3             # render the Phase 3 screens (needs Playwright Chromium)
mmdc -i docs/mocks/flow/p3-milestones.mmd -o docs/mocks/flow/p3-milestones.png -w 1600 -b white
mmdc -i docs/mocks/flow/p3-timeline.mmd -o docs/mocks/flow/p3-timeline.png -w 1600 -b white
python3 docs/mocks/src/build_phase3_pdf.py     # the Phase 3 PDF
```
