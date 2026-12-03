# Phase 3 · M0 — Spikes & decisions: completion report

Status: **✅ complete** · Branch: `phase-3` · *The spike code was removed in M7 once M6 replaced it; it is in commit `b9f190f` (`git show b9f190f --stat`).* · Plan:
[10 §4](../10-phase-3-plan.md#4-milestones) · Evidence: `spikes/p3-m0/` (in commit `b9f190f`),
[`p3-m0/results.json`](p3-m0/results.json), screenshots below

M0 answered the questions that are expensive to get wrong later by building throwaway versions of the risky parts:

- the editor, with the planned schema;
- the print route, with a worker-style Chromium that makes PDFs;
- paste from Word and Google Docs;
- `.docx` export and import.

Every measurement could be re-run with `npm run spike:p3` (see `spikes/p3-m0/README.md` in commit `b9f190f`; to run it
again: `git checkout b9f190f -- spikes app/spikes vitest.spike.config.mts`).

## Checkpoint A

| Criterion | Result | Evidence |
|---|---|---|
| A throwaway page edits a document with a chart | ✅ | `/spikes/p3-m0/editor` (screenshots 1–2): TipTap 3.35 with the planned schema. Charts are React node views using the slide chart components. Insert and undo work |
| The same document becomes a PDF on the target host in < 10 s | ✅ *worker-style process in this sandbox* | 4 pages in **0.8–0.9 s** warm (1.1 s first), 23 pages in 1.9 s, 68 pages in 4.2 s (screenshot 3). The real production host is still to be named (question 1) |
| Licences of every package verified | ✅ | All MIT / Apache-2.0 / BSD-2 / OFL-1.1 (§4). TipTap's paid packages aren't on the public registry; none are used |
| Decision table updated and reviewed | ✅ updated · ⏳ **your review** | §2, and plan [10](../10-phase-3-plan.md) / design [11](../11-editor-and-pdf-design.md) revised |
| Baseline before any change | ✅ | `npm test` 78 files / 458 tests · `npm run test:db` 9 / 78 · typecheck · lint · build, all green. One caveat: `test:db` only passes with the uploaded `.env` moved aside (finding F14) |
| Gates after M0 | ✅ | The same suites pass. The spike routes answer **404** unless `SPIKES=1`. `npm run spike:p3`: 9 spike files pass |

## 1. Screenshots

| # | Screen |
|---|---|
| 1 | [Editor spike](p3-m0/1-editor-reference.png): the schema's marks and blocks (title, quote, checklist, sub/superscript, colour, size, Hindi, lists, table) |
| 2 | [Page boundaries](p3-m0/2-editor-page-boundaries.png): the orange line is where the PDF will break. The editor estimated 23 pages; the PDF has 23 |
| 3 | [PDF pages](p3-m0/3-pdf-pages.png): pages 1–2 of the reference document, then pages 8–11 of the 23-page one. Shows the running head skipped on page 1, "Page n of N", the merged cell, and vector charts (bar, line, pie, funnel, treemap) |
| 4 | [`.docx` in LibreOffice](p3-m0/4-docx-in-libreoffice.png): the exported Word file, opened by another program, with the running head, page numbers, highlight, table, charts as pictures and Hindi |

## 2. Decisions after M0

| # | Decision | Status | What M0 showed |
|---|---|---|---|
| D29 | TipTap | ✅ **confirmed**, with a rule | All `@tiptap/*` packages pin each other to the **exact** same version. Three extensions stopped at 3.31.3, so they can't be installed next to 3.35 (F5). **Rule:** pin every TipTap package to one exact version and upgrade them together. Subscript and superscript become two small marks of our own |
| D32 | PDF engine | ✅ Chromium · **revised how** | **The static, JavaScript-free print page doesn't work with our charts:** Recharts 3 draws nothing outside a browser (F1). The worker's Chromium therefore opens **the app's own print route** (same build, real fonts, real layout). Everything beyond the app's origin is still blocked (verified). Access is by a short-lived **print token** (D39). The print route and the *Print…* fallback become one page |
| D33 | Pages while editing | ✅ **confirmed** | The editor's page estimate matched the PDF **exactly**: 4 = 4 and 23 = 23 pages (F7). Long documents need CSS containment for typing speed (F6) |
| D36 | Themes and fonts | ✅ extended | Documents use **static font files** (Geist, non-variable; Noto Serif; Noto Sans Devanagari), self-hosted, in the editor and the PDF. The app's variable Geist is embedded in PDFs as Type 3 glyphs (F3) |
| D37 | Background worker | ✅ (review 1) · **hand-off designed** | An export is a queued job. The worker claims it, renders it and stores the file for **at most 1 hour**, and the browser downloads it. Tested DDL in [`sql/`](../sql/): `pdf_exports` is now a queue and `pdf_export_files` is new. 41 constraint checks, 2 cascade checks (3 since M7) |
| **D39** *(new)* | Print token | Proposed | HMAC-SHA256 over `exportId.documentId.expiry`, valid 2 minutes, for one document only. The print route accepts a session **or** a valid token. The worker reaches the app at `APP_INTERNAL_URL` |
| **D40** *(new)* | Paste normaliser | Proposed | Pasted HTML passes through a normaliser before the schema parses it (F8). It rebuilds Word's and Google Docs' lists, removes fonts and sizes (the theme decides those), keeps colours and highlights, and lists what was dropped. **If it fails, the raw paste is used** (F8: a bug in it once swallowed a whole paste) |
| **D41** *(new)* | Limits | Proposed | PDF ≤ 300 pages. The render timeout is **30 s + 0.15 s per page, at most 90 s**; a flat 30 s is too short near the cap (F10). The other limits are unchanged (plan §9) |
| S1 | `.docx` open/save | ✅ **feasible**, ≈ 4 ed (2 ed export only) | Export with `docx` opens in LibreOffice with page setup, header/footer and page numbers. A round trip keeps headings, lists, checklists, quotes, tables with merged cells, links, highlight, bold/italic/strike/sub/superscript, title/subtitle and Hindi (F9) |

## 3. Findings

| # | Finding | Evidence | Consequence |
|---|---|---|---|
| **F1** | **Recharts 3 draws nothing on the server**: 0 shapes for all 12 chart types, even with a fixed size injected. It lays charts out in effects, which static rendering doesn't run. A simulated DOM (jsdom + effects) draws 7–8 of 12 types; cartesian charts collapse because legend and text measurements are fake | Spikes 2a–2c; `chartsServerRender*`, `chartsJsdom` in results | D32 revised: charts are drawn by the worker's real browser. The spikes stay as guards: if a Recharts upgrade changes this, they fail and we revisit |
| **F2** | Chromium first lays a page out at the **screen** width and reflows to paper only when printing. Charts that measured themselves keep their screen size; treemap and sankey overflowed into the text | Screenshot 3 (after the fix) | The print page is laid out at the page's **content width** (e.g. 159.2 mm for A4 with Normal margins) before printing |
| **F3** | The app's **variable** Geist font is embedded as **Type 3** glyphs. Page margin boxes (header/footer) inherit fonts from the root element, not from the document | `pdffonts`: every Geist run was a Type 3 font before; **0 Type 3 fonts after** | Static font instances (`geist/font/sans-non-variable`). The font family is written into the `@page` rules explicitly |
| **F4** | The app's Tailwind reset removes list bullets and numbers | Screenshot 3 (after the fix) | The document stylesheet restores list styles per level |
| **F5** | TipTap packages pin each other exactly. `@tiptap/extension-subscript`, `-superscript` and `-typography` exist only up to 3.31.3 | `npm install` resolution error | D29 rule. Our own sub/superscript marks (≈ 5 lines each). Typography isn't needed |
| **F6** | **Typing latency.** Short document: p50 **8 ms**, p95 18 ms. A **76–115-page** document: p50 22–30 ms, p95 25–35 ms. The cost is the browser's layout of a very long editable page, not our code: charts add ≈ 3 ms, and page-boundary measurement doesn't change the result (it's within noise). **CSS `content-visibility: auto`** with every block rendered once (≈ 1 s warm-up for 76 pages) gives p50 **13 ms**, p95 **21 ms**, and the page estimate stays exact | Spikes 4, 4b (CPU profile), 4c (ablation) | M3 adds containment with an idle-time warm-up. Budget proposal: **p95 < 16 ms up to ~30 pages, < 25 ms at 100 pages** (question 4) |
| **F7** | The editor's **page estimate matches the PDF** for the reference document (4) and the 20-section document (23). The greedy rules are the print CSS rules: breaks, figures kept whole, headings kept with what follows | Spike 4, screenshot 2 | D33 stands. M3 refines splitting inside lists and paragraphs to line level (the spike splits a list approximately) |
| **F8** | **Paste without clean-up is poor**, and with the normaliser it's clean. **Word raw:** lists lost (no list nodes), 6 stray "·", "o" and "[1]" markers, 14 font/size marks, a broken `file:///` image. **Word normalised:** one nested bulleted list and a separate numbered list, 0 stray markers, 0 font noise, footnote and image reported as dropped. **Google Docs raw:** nested list flattened, 24 font/colour marks, highlight and superscript lost. **Normalised:** nesting restored, highlight and superscript kept, 0 noise, the web image reported. A normaliser bug once produced an **empty paste** | Spike 4 (`paste_*` in results) | D40. M3 also needs unit tests of the normaliser, the raw-paste fallback, web images copied into the account, and **real files** (question 2): the fixtures are recreated from those programs' clipboard formats |
| **F9** | **`.docx`.** Export takes ≈ 0.2–0.26 s for 4 pages (61 KB). It opens in LibreOffice with 4 pages, like our PDF, and the running head is skipped on page 1. The round trip keeps the document's structure. **What doesn't survive:** charts become pictures; page breaks and horizontal rules are lost (mammoth ignores them); colours and fonts are dropped on import (mammoth's design); figure captions come back as caption paragraphs. **Quirks:** `tableHeader: false` made every row a header row for mammoth, so only write it when true; Subtitle and Quote styles must be defined; the `docx` library takes no WebP images; fonts are substituted where Geist isn't installed | Spike 5, screenshot 4 | S1 is feasible at ≈ 4 ed. It should embed fonts or use Word-safe ones (question 6), keep captions with their figures, and use PNG copies of WebP uploads. **Still to check in Word itself** (only LibreOffice was available) |
| **F10** | **PDF speed is ≈ 75–140 ms per page** warm. 169 pages with 150 charts took 16 s. The browser starts in ≈ 0.12 s; a render uses ≈ 290 MB of Chromium memory; output ≈ 26 KB per page | Spike 3b, `pdfScale` | D41 timeout. The 50-chart limit keeps real documents faster than the test |
| **F11** | **No request leaves the app's origin.** A document referencing `https://example.com/tracking.png` produced exactly one attempt, which was blocked. Every other request went to the app | Spike 3 (`outbound`) | D32's security property holds with JavaScript on: even injected script can't send anything anywhere |
| **F12** | A header like `Running head: "Q3" review } </style>` is **escaped safely** in the `@page` rules and printed as written | Spike 3 (page-2 text) | Keep `cssString()` (with unit tests in M6) |
| **F13** | Hindi and ligatures **extract correctly** with poppler ("Confidential", "fixture", the Devanagari sentence). pdf.js splits them into display fragments, which is not an extraction failure | Spike 3 | Tests check text with poppler, not by joining pdf.js fragments |
| **F14** | `npm run test:db` **fails with the uploaded `.env`**: its `EVAL_JUDGE_MODEL` overrides the default a test expects. With the file aside, all 78 tests pass | Baseline run | Small fix in M1: the DB test config shouldn't read `.env`, or the test should set its judges explicitly |
| **F15** | The uploaded `.env` contains **real-looking provider keys** (Sarvam, Groq, Gemini) and `AI_KEYS_SECRET`. It is git-ignored, but it travelled in the zip | — | **Rotate them** if the zip was shared. M0 never used them: no AI calls |
| **F16** | This sandbox can't download Playwright's browsers (only the npm registry is reachable) | `playwright install` | The worker takes **`PDF_CHROMIUM_PATH`**, so a host can use a distro or container Chromium (131+ for page margin boxes) |

## 4. Packages (added in M0)

| Package | Version | Licence | Use |
|---|---|---|---|
| `@tiptap/core`, `react`, `pm`, `starter-kit`, `extension-text-style`, `-highlight`, `-text-align`, `-list`, `-table`, `extensions`, `html`, `static-renderer` | **3.35.0 exactly** | MIT | Editor, schema, static renderer, server-side HTML → JSON |
| `playwright-core` | 1.65.1 | Apache-2.0 | The PDF worker (runtime). It supports `outline` (bookmarks) and `tagged` PDFs; both were verified |
| `pdfjs-dist` *(dev)* | 6.5.438 | Apache-2.0 | Reading PDFs in tests; dialog thumbnails later |
| `mammoth`, `docx` *(dev for now)* | 1.13.0, 9.15.2 | BSD-2, MIT | `.docx` import / export (S1). `@tiptap/html/server` needs `happy-dom` (MIT) at runtime if S1 ships |
| `@fontsource/noto-serif`, `@fontsource/noto-sans-devanagari` *(dev for now)* | 5.3.0 | OFL-1.1 | Self-hosted document fonts (runtime from M3) |

## 5. Effect on the plan

| Milestone | Was | Now | Why |
|---|---|---|---|
| M3 Editor core | 5 ed | **6 ed** | Containment with warm-up (F6); the paste normaliser with tests and fallback (F8); line-level page splits (F7) |
| M5 Charts | 3 ed | **2.5 ed** | The fixed-size server render path isn't needed any more (F1, F2) |
| M6a Print renderer & PDF service | 4 ed | **5 ed** | Queue, worker process, print token, file hand-off, static fonts (D37, D39) |
| Others | — | unchanged | — |
| **Total** | 33 ed + buffer | **34.5 ed + buffer** (M0 now done: 30.5 ed remain) | With two engineers the calendar is unchanged (≈ 4½ weeks); the extra work is off the critical path except M3's day |

New configuration (documented in the plan and README when built, M6): `PDF_WORKER=inline|external` (inline for development, like `EVAL_WORKER`),
`PDF_CHROMIUM_PATH`, `APP_INTERNAL_URL` and `PDF_PRINT_TOKEN_SECRET` (32+ characters).

## 6. Questions for the review

*Answered in review 2* (see [plan 10, review 2](../10-phase-3-plan.md#review-2-decisions-after-m0)): 1 a separate worker with Chromium 131+ on its own network route to the app · 2 we generate the test samples at run time · 3 yes · 4 budget accepted, virtualisation later, a limit of 25 for Phase 3 (what it counts: Q34) · 5 Word's standard fonts in `.docx` · 6 noted.

1. **Where will the background worker run in production** (container or VM, and which base image)? It needs
   Chromium 131+ (≈ 320 MB on disk), ≈ 300 MB of memory per instance, and a private network route to the app.
2. **A few real files**, please: 2–3 typical Word documents and Google Docs you'd paste or import. The M0 fixtures are
   recreated, not captured.
3. Do you accept **JavaScript on the print page** (D32 revised)? The safeguards: a strict content policy, requests
   only to the app's origin (F11), and a token for one document, valid 2 minutes.
4. Do you accept the **typing-latency budget** (F6): p95 < 16 ms up to ~30 pages and < 25 ms at 100 pages? A faster
   100-page target would need editor virtualisation (backlog).
5. Should exported **`.docx` files embed our fonts** (bigger files, same look) or switch to Word-safe fonts such as
   Calibri/Cambria (smaller, a slightly different look)?
6. **Rotate the keys** in the uploaded `.env` if the zip left your machine (F15).

## 7. What M0 did not prove

- The **production host** (question 1). The numbers come from a 4-vCPU sandbox without a GPU. A run of all spikes at
  once was up to ~2× slower than the isolated runs reported here; the ratios held.
- **Word itself** opening our `.docx` (only LibreOffice was available), and **real** Word and Google Docs clipboards
  (question 2).
- The **print token**, the **queue** and the **CSP** of the print route exist as designs and tested DDL, not as
  code. They are built in M6.
- Browsers other than Chromium for the editor (M7 runs the end-to-end tests in Chromium, Firefox and WebKit).

## 8. Files

| Path | What |
|---|---|
| `spikes/p3-m0/` | The spikes, fixtures, and the throwaway document module (extensions, static renderer, stylesheet, page CSS, paste normaliser, PDF worker, `.docx` export/import). Rewritten with tests in M1–M6 and deleted in M7 (commit `b9f190f` has them) |
| `app/spikes/p3-m0/` | The spike routes (editor, print, asset). They answered 404 unless `SPIKES=1`. Deleted in M7 |
| `vitest.spike.config.mts`, `npm run spike:p3` | Ran the spikes (not part of `npm test`). Deleted in M7 |
| `docs/phase-3/sql/` | The schema proposal with the export queue and file hand-off: 41 constraint checks, 2 cascade checks (3 since M7) |
| `docs/phase-3/milestones/p3-m0/` | Screenshots and `results.json` (every number in this report) |
