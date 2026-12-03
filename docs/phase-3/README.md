# Phase 3 guide: documents — a Word-like editor with images, charts and PDF export

Status: **✅ M0–M7 done**: documents list, editor, tables, images, charts ([M0](milestones/P3-M0-completion.md), [M1–M5](milestones/P3-M1-M5-completion.md)); page gaps, PDF export, hardening and hand-off ([M6–M7](milestones/P3-M6-M7-completion.md)). **Accepted in review 5**; `.docx` (S1) planned for the next phase release · Before this: [Phase 2](../phase-2/README.md)

## 1. The brief and how the plan meets it

| You asked for | Planned |
|---|---|
| **Listing of documents** | A **Documents** page with live page-1 thumbnails, full-text search (incl. Hindi), filters, sort, paging and the usual actions; documents in the sidebar's Recents and a **New → document** menu ([P3-01](design-mocks.md#p3-01--documents-list)) |
| An **online editor like Word** where users **style their documents interactively** | A page-based editor on TipTap/ProseMirror: paragraph styles, fonts, sizes, colours, highlight, alignment, spacing, lists, indents, links, page breaks, page setup, header/footer, page numbers, themes, Word shortcuts, outline, autosave ([P3-02](design-mocks.md#p3-02--editor-write-and-style), [P3-05](design-mocks.md#p3-05--editor-tables-and-page-setup)) |
| **Add images or charts** | Images by upload, paste, drop or free-photo search, stored in the account; the **same 12 chart types and rules as slides**; tables with merge and resize ([P3-03](design-mocks.md#p3-03--editor-charts), [P3-04](design-mocks.md#p3-04--editor-insert-an-image)) |
| **Export in PDF** | A one-click **server-rendered PDF** (headless Chromium) from the same renderer and stylesheet as the editor: selectable text, vector charts, links, header/footer, page numbers, bookmarks; browser print as fallback ([P3-06](design-mocks.md#p3-06--export-pdf)) |
| A **milestone-based approach** | Milestones **P3-M0 … P3-M7** with checkpoints, reuse map, dependencies, a two-engineer timeline, cut-lines and a time-boxed variant ([10 §4–6](10-phase-3-plan.md#4-milestones)) |
| **Design mocks for further analysis** | Architecture diagram, 6 annotated screens and a board of 12 states ([design-mocks.md](design-mocks.md), [PDF](../mocks/Phase3-design-mocks.pdf)) |

## 2. Reading order

| # | Document | Read it for |
|---|---|---|
| 10 | [**Phase 3 plan**](10-phase-3-plan.md) | Brief, scope, **decisions D28–D38 to confirm**, milestones and checkpoints, cut-lines, time-boxed variant, data model summary, hand-off check, security checklist, backlog, risks, **open questions Q24–Q33** |
| 11 | [Editor, document model & PDF pipeline](11-editor-and-pdf-design.md) | Editor engines compared, the document JSON and its allowlist, storage and API, one stylesheet for editor/thumbnail/PDF, how pages work, PDF options compared and how an export runs, accessibility, performance budget |
| — | [**Design mocks**](design-mocks.md) | Annotated screens P3-00 … P3-07 |
| — | [`sql/`](sql/) | The tested DDL of the proposed tables (`documents`, `assets`, `document_assets`, `pdf_exports`, `pdf_export_files`) |
| — | [Milestone reports](milestones/) | [P3-M0](milestones/P3-M0-completion.md): spikes, findings F1–F16 · [P3-M1–M5](milestones/P3-M1-M5-completion.md): what's built, tests, screenshots, known limits · [**P3-M6–M7**](milestones/P3-M6-M7-completion.md): page gaps, PDF export, bugs found, security checklist, performance, hand-off check |

## 3. Reviews

| Review | Decision |
|---|---|
| 1 | **TipTap** (D29) · PDFs on a **background worker** (D37) · `.docx` open/save **wanted, not mandatory** (M0 spike, stretch S1) · **no AI** in documents until the next release · sharing **only through export**, collaboration next phase |
| M0 | [Spikes & decisions](milestones/P3-M0-completion.md): D29, D33 confirmed; **D32 revised** (the worker's Chromium opens the app's print route: charts can't be drawn without a browser); new D39 print token, D40 paste normaliser, D41 limits; `.docx` feasible; 6 questions for the next review |
| 2 | Worker: Chromium 131+ on a **separate network route** to the app · test samples **generated at run time** · **JavaScript on the print page** approved · typing budget accepted, **virtualisation later**, a **limit of 25** for Phase 3 (Q34: documents or pages?) · **Word's standard fonts** in `.docx` |
| 3 | **25 pages per document** (D42) · **A4** default · **keep the product name** · images **in the database** · **M1–M5 as one time box** → [M1–M5 report](milestones/P3-M1-M5-completion.md) |
| 4 | **Real page gaps in the editor** (decision B, D43: one pagination for the editor and the PDF) · **M6 and M7** as planned, `.docx` only if time is left → [M6–M7 report](milestones/P3-M6-M7-completion.md) |
| 5 | Test flows verified by the team, including the [cross-browser run](milestones/P3-M6-M7-completion.md#cross-browser-run-before-the-final-commit) (Chromium, Firefox, WebKit) · **Phase 3 accepted** for the final commit · **`.docx` open and save (S1) planned for the next phase release** |

## 4. Verify the schema proposal

```bash
PGHOST=localhost PGPORT=5435 PGUSER=app docs/phase-3/sql/run-tests.sh
# ✔ app migrations 0000–0006  ✔ Phase 3 proposal applies  ✔ example data
# ✔ queries (list, search incl. Hindi, optimistic save, asset list, quota, retention, export queue: claim → file → download)
# ✔ 41 constraint checks  ✔ 3 cascade checks
```

The tests found two issues while this proposal was written, both now fixed and covered: a `CHECK` that passed when
its column was NULL (an export marked *succeeded* without a page count, and a document without a `title` key), and
that full-text search of Hindi needs a **UTF-8 database** (the test database is now created as UTF-8 explicitly, and
M1's `db:check` will assert it).

## 5. Where the Phase 3 code is

| Area | Planned location |
|---|---|
| Document schema, derive (plain text, counts, assets), templates | `features/documents/schema.ts`, `features/documents/utils/` |
| Editor, extensions, node views, toolbar, panels | `features/documents/editor/` |
| Static renderer and the shared stylesheet | `features/documents/render/`, `features/documents/styles/document.css` |
| List page | `app/(app)/documents/page.tsx`, `features/documents/components/` |
| Editor page and print route | `app/(app)/documents/[documentId]/page.tsx`, `app/print/documents/[documentId]/page.tsx` |
| API | `app/api/documents/…`, `app/api/assets/…`, `app/api/pdf-exports/…`; clients in `services/documents/` |
| Storage | `services/db/schema.ts` (+ migrations `0007`–`0009`), `services/db/{documents,assets,pdf-exports}-store.ts`, `services/assets/` |
| PDF | `services/pdf/` (renderer, worker, print tokens), `workers/pdf-worker.run.ts` (`npm run pdf:worker`) |
| Saving | `features/documents/utils/document-sync.ts` (its own small sync; extracting a shared one with decks, D35, is in the backlog) |
| End-to-end tests | `e2e/` (`npm run test:e2e`), `playwright.config.ts` |
| Milestone reports | `docs/phase-3/milestones/P3-Mx-completion.md` |

Naming note: `services/db/documents.ts` already existed and means "validating stored JSON documents". The rename to
`services/db/stored-json.ts` was cut from the M1 time box; the new feature's storage is `services/db/documents-store.ts`.
