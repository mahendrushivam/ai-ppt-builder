# Phase 3 · M6–M7 — Page gaps, PDF export, hardening and hand-off: completion report

Status: **✅ complete, accepted (review 5)** · Branch: `phase-3` · Plan: [10, review 4 time box](../10-phase-3-plan.md#review-4-decisions-page-gaps-then-the-remaining-milestones)
Commits: `56336d5` M6a page gaps · `13bef0b` M6b print route and PDF worker · `95678c3` M6c export dialog ·
`304fd08` M7 end-to-end and accessibility tests · `c292762` M7 account deletion fix · and the M7 hand-off commit
(this report, README, `.env.example`, security tests, performance pass).

With this, **Phase 3 is feature-complete**: a documents list, a Word-like editor with styling, tables, images and
charts, and PDF export. The stretch goal **S1 (`.docx` open and save) was not started**; review 5 moved it to the next phase release.

## What you can do now (new in M6–M7)

1. **Pages with gaps, like Word** (review 4, decision B). Each page ends with its footer and page number, then a grey
   gap, then the next page starts with its running head. The last page is a full sheet. The status bar shows
   *Page 2 of 3*, and the outline panel shows *3 of 25 max*.
2. **Export PDF** in the editor: it saves your latest changes, makes the PDF on the server, and shows the exact
   file in the browser's PDF viewer, with its page count and size and the saved version it was made from. Then
   **Download PDF**. *Bookmarks from headings* is on by default. **Print…** opens the same pages in the browser's
   print dialog, and is also offered when an export fails.
3. **Download PDF** from any card's menu on the Documents list.
4. The PDF: **A4 (or Letter), the editor's exact pages**, selectable and searchable text (Hindi included), vector
   charts, clickable links, header and footer with page numbers (skipped on page 1 if asked), bookmarks, tagged
   for screen readers, titled with the document's name.

## Decisions made in M6

| # | Decision | Why |
|---|---|---|
| **D43** | **One pagination for the editor and the PDF** (`features/documents/render/paginate.ts`). A block that doesn't fit moves to the next page whole (like Word's *keep lines together*), and a heading goes with the block after it. Only a block taller than a page is split. The print page runs the same code on its own layout and sets `break-before: page` where the editor shows a gap | The page count and page starts match by construction, not by luck. Trade-off: a long paragraph never splits across pages (see known limits) |
| — | The export dialog shows the **real PDF in the browser's own viewer**, not thumbnails drawn with pdf.js | Time box (review 4). It is the exact file, with zoom, search and page navigation for free |
| — | The worker **stores the PDF for 1 hour** in `pdf_export_files`, then deletes it. The export log is kept 7 days (D4) | The worker is another process (D37), so the file has to reach the browser somehow. One hour allows a retry of the download |
| — | **Deferred** foreign key from `document_assets` to `assets` (checked at commit) | M7 finding 7 below: deleting an account failed when a document used an image |

## Checkpoints

| Milestone | Checkpoint | Result | Evidence |
|---|---|---|---|
| M6a | Page gaps where the PDF breaks; footer, page number and running head in each gap; no oscillation while typing | ✅ | e2e *page gaps like Word*; 6 pagination and page-geometry unit tests (`paste-and-pages.test.ts`) and 4 page-break tests; screenshot 1 |
| M6b (G) | A document with every node type becomes a PDF whose **text is extractable**, whose **charts are vector** and whose **page count matches the editor** | ✅ | e2e *Export PDF*: editor pages = PDF pages, downloads `q3-business-review.pdf`, the link is a clickable `/URI`, headings are bookmarks (`/Outlines`). On the downloaded file: `pdftotext` finds the Hindi and the headings; the only embedded image is the photo (charts are vector); `pdffonts`: embedded TrueType subsets with Unicode maps, no Type 3; screenshot 4 |
| M6b (G) | A document can't make the worker fetch anything outside the app | ✅ | `services/pdf/__tests__/render.test.ts`: a page that tries a stylesheet, image, iframe, `fetch` and `sendBeacon` to another origin. All are blocked, and the other server receives **nothing**. The test fails if the filter is removed (checked). Documents can't hold image URLs anyway, only the owner's asset ids |
| M6b (G) | A render that takes too long is stopped and logged | ✅ | Same file: a print page that never becomes ready is stopped at the limit. The worker marks the export *failed* with "took too long" (30 s + 0.15 s per page, at most 90 s; D41) |
| M6b | Queue, rate limit, print token, expiry, owner-only download | ✅ | 5 DB tests (`app/api/pdf-exports/__tests__`); 4 token and timeout unit tests |
| M6c (H) | The reference document's PDF matches the editor page for page | ✅ | 3 = 3 (screenshots 1 and 4), 4 = 4 in M6b's check, 25 = 25 at the limit (performance pass) |
| M6c (H) | Failure and busy states; keyboard-operable | ✅ | *Try again* and *Print instead* on failure, the rate-limit message, *Waiting for the PDF worker…* while queued; a native `<dialog>` (focus trapped, Esc closes); axe scan of the dialog |
| M7 | End-to-end tests in a real browser | ✅ | `npm run test:e2e`: **7 tests pass** (write and style → autosave → reopen identical → listed; Word paste; tables, images and charts; page gaps and the 25-page limit; Export PDF) |
| M7 | axe scan of the new screens, light and dark | ✅ | List, editor, page setup, chart panel, insert image, export dialog: **no serious or critical violations** in either mode |
| M7 | Security checklist (plan §9) | ✅ | Table below: every item with its evidence |
| M7 | Performance pass | ✅ with a note | Table below |
| M7 | Spike code removed | ✅ | `spikes/`, `app/spikes/` and `npm run spike:p3` removed; they are in commit `b9f190f` |
| M7 | README, `.env.example`, hand-off check | ✅ | README: *Documents (Phase 3)*, *Documents and PDF export*, architecture, tests, limits. `.env.example`: the Phase 3 block. Hand-off check below |
| Gates | typecheck · lint · `npm test` · `npm run test:db` · `npm run build` · e2e | ✅ | **506 unit tests** (+16 since M1–M5), **94 DB and API tests** (+5), e2e in **Chromium, Firefox and WebKit** (see [the cross-browser run](#cross-browser-run-before-the-final-commit)), 0 lint problems, build ✅; the SQL proposal: 41 constraint and 3 cascade checks |

## Bugs found and fixed in M6–M7

The end-to-end and privacy tests found seven real bugs, all fixed and covered by tests. The cross-browser run found
five more ([bugs 8–12](#what-the-cross-browser-run-found-all-fixed-in-every-browser)).

| # | Bug | Found by | Fix |
|---|---|---|---|
| 1 | **Saving failed for some documents**: ProseMirror attributes have a null prototype, which the JSON column rejected | Building the print route | Validated content is converted to plain JSON |
| 2 | The PDF's **title was the app's name**, not the document's | Checking the PDF's metadata | The print page sets the document's title |
| 3 | **Several page breaks in a row** added only every other page | e2e (page gaps) | Pagination counts each break; unit test |
| 4 | After the 25-page pause ended, **every keystroke saved at once** (no debounce) | e2e (25-page limit) | Resuming goes back to the normal debounce |
| 5 | A save that was in flight when saving paused **replaced the *paused* status** with *Saved* | e2e (25-page limit) | The paused status wins until it's lifted |
| 6 | Inserting an image, chart or table while a figure was selected **replaced the figure** | e2e (tables, images and charts) | Inserts go after the selected figure (`insertBlocks`) |
| 7 | **Deleting an account failed when one of its documents used an image.** PostgreSQL cascades to `assets` before `documents → document_assets`, and the `RESTRICT` key refused it part-way | A new privacy DB test | Migration `0009`: the key is `DEFERRABLE INITIALLY DEFERRED` (checked at commit), so the account, its documents, links and images go together, and deleting an image a document still uses on its own is **still refused** (tested). The SQL proposal and its cascade tests were updated the same way |

Bug 7 is worth noting: the SQL proposal's own cascade test had passed, because there the tables were created in a
different order and PostgreSQL happened to cascade in a safe order. The app's migrations created them in another
order. Testing through the real migrations caught it.

## Cross-browser run (before the final commit)

Requested after the manual test of the existing flows: the end-to-end, unit and API tests, and the flows in Firefox
and Safari as well. Everything was run on the final production build (`npm run build && npm start`), with the PDF
worker inline.

| Suite | Chromium 141 (headless shell) | **Firefox 159** | **WebKit** (WebKitGTK 2.52, Safari's engine) |
|---|---|---|---|
| Write and style → autosave → reopen identical → listed | ✅ | ✅ | ✅ |
| Paste from Word (a **real** copy and Ctrl/Cmd+V) | ✅ | ✅ | ✅ |
| Tables (merge), images (real file chooser), charts, reload | ✅ | ✅ | ✅ |
| Page gaps (same pages at 75 %, 100 %, 150 % zoom), and the 25-page limit pauses and resumes saving | ✅ | ✅ | ✅ |
| Export PDF: editor pages = PDF pages; file, name, link, bookmarks | ✅ | ✅ | ✅ |
| **Existing screens (Phases 1–2)**: create an account through the form, a blank presentation, every screen in the sidebar, no page errors | ✅ | ✅ | ✅ |
| axe: no serious or critical violations (list, editor, page setup, chart panel, image dialog, export dialog) | ✅ light and dark | ✅ light and dark | ✅ light |
| **Total** | **8 / 8** | **8 / 8** | **7 / 7** |

| Other suites | Result |
|---|---|
| `npm test` (unit and component) | **506 passed** |
| `npm run test:db` (API routes and data, against PostgreSQL) | **94 passed** |
| typecheck · lint · build | ✅ · 0 problems · ✅ |

**How each browser was driven.**

- Chromium and Firefox: Playwright (`npm run test:e2e`). Firefox is Mozilla's own release build, driven over
  WebDriver BiDi (`E2E_BROWSERS=chromium,firefox E2E_FIREFOX_PATH=/path/to/firefox`), because Playwright's patched
  Firefox couldn't be downloaded in the sandbox.
- WebKit: Playwright's WebKit build couldn't be downloaded either. So the same flows were written once more over
  W3C WebDriver (`e2e/webdriver/documents.wd.test.ts`, `npm run test:e2e:webdriver`), which **runs unchanged against
  Safari** with `safaridriver`. Here it ran against WebKitGTK's `WebKitWebDriver`.

**To run it in Safari on a Mac:**

```bash
safaridriver --enable                     # once (admin password)
safaridriver -p 4444 &
WEBDRIVER_BROWSER=safari E2E_BASE_URL=http://localhost:3000 npm run test:e2e:webdriver   # against `npm run dev`
```

Use `npm run dev` for Safari, or the production build over HTTPS. Production session cookies are `Secure`, and
WebKit, unlike Chromium and Firefox, refuses them over plain-http `localhost`, so you could not sign in. This is
expected, and already noted in `services/auth/sessions.ts`. Here the production build was tested through a local
HTTPS proxy (`WEBDRIVER_ACCEPT_INSECURE_CERTS=1`).

### What the cross-browser run found (all fixed, in every browser)

| # | Found in | Bug | Fix |
|---|---|---|---|
| 8 | **Firefox** | **The editor could show 4 pages where the PDF has 3.** A chart fitted its page by half a pixel. Block positions were measured in whole pixels (`offsetTop`), and the rounding changed with where the gaps were. So the pages flipped between 3 and 4 until the guard against endless re-measuring stopped them, sometimes on the wrong count | `measureFlow` measures fractional positions (`getBoundingClientRect`, corrected for zoom), so they no longer depend on the gaps. Gap sizes are rounded to half a pixel, so the pages settle in one pass. Checked: 3 = 3 in all three browsers, and the 25-page document still matches |
| 9 | **Firefox** (axe) | **A link inside the card thumbnail**: the thumbnail is a link to the document, and a link in the document text became a link inside a link. That is invalid HTML, and keyboard users could still Tab to it | Thumbnails show links as styled text (`plainLinks`); unit test |
| 10 | **Firefox** (axe) | The page number and footer text in the editor's page gaps (#8a8f98 on white, 3.3 : 1) was **below the 4.5 : 1 contrast** needed | #6b7280 (4.8 : 1) in the editor and the PDF alike |
| 11 | **Firefox** | At 1440 px the formatting toolbar **wrapped its last button onto a second row** (Firefox's text is 1–2 px wider, and the toolbar was 2 px from full) | Tighter separators and padding: 24 px to spare. Narrower windows still wrap, as intended |
| 12 | **All three** (found while checking fix 8) | **At 75 % zoom the editor showed 4 pages instead of 3.** CSS `zoom` lays the page out again at the new size, and table borders round differently (a table 1 px taller), which moved a page break | Zoom now **scales the drawn sheet** (`transform: scale`) and never its layout, like Word: text wraps and pages break exactly as at 100 % and in the PDF. The e2e tests now switch to 75 % and 150 % and expect the same pages, and check that a click at 150 % still lands where it points |

Chromium's axe run had passed over 9 and 10. It marked the overlapping footer text as *incomplete*, not failed, and
the earlier scans ran before the test document had a link.

### Gaps in the tools, worked around in the tests (not app bugs)

- **Firefox over WebDriver BiDi:**
  - A scripted paste event arrives with an empty clipboard, so the tests now copy and paste with the real keyboard in
    every browser.
  - `fill()` doesn't trigger React's change event, so fields are typed instead.
  - Downloads aren't reported, and clicking inside a page that shows a PDF in Firefox's own viewer hangs the driver.
    So the file the Download button saves is fetched directly, and the dialog is closed with Esc.
  - A waiting `toBeVisible()` sometimes missed the change, so the PDF badge is polled instead.
  - Firefox's PDF viewer itself shows the exported file in the dialog (screenshot 7).
- **WebKitWebDriver:**
  - Modifier keys aren't applied to mouse clicks, so table cells are selected by dragging.
  - Element handles to the page gaps go stale while pages settle, so gaps are counted in the page.

Screenshots: [Firefox editor](p3-m6-m7/5-firefox-editor.png) · [WebKit editor](p3-m6-m7/6-webkit-editor.png) ·
[Firefox export dialog with its PDF viewer](p3-m6-m7/7-firefox-export-dialog.png). These were taken before fix 10;
the footer colour in them is the old one.

## Security and privacy checklist (plan §9)

| Item | Status | Evidence |
|---|---|---|
| Every saved document is validated on the server; unknown nodes, marks and attributes are refused; sizes are bounded | ✅ | `features/documents/schema.ts` (the editor's own ProseMirror schema plus an attribute allowlist and `DOCUMENT_LIMITS`: 2 MB, 200 images, 50 charts, tables 20 × 500, 25 pages). 11 unit tests and the DB test *validates on the server*. Stored JSON is validated again when read |
| Links: `https:`, `http:`, `mailto:` only, in the editor and the schema; rendered with `rel="noopener noreferrer"` | ✅ | `ALLOWED_LINK` used by the editor's link extension, the toolbar and the schema (`javascript:`, `data:`, `file:`, `vbscript:` refused: unit test). **New:** `render-links.test.tsx` checks the rendered `rel` and that a `javascript:` link that got past validation is not rendered as a link |
| Uploads: type from the bytes; PNG/JPEG/WebP/GIF only (no SVG); ≤ 5 MB; dimensions checked; served inertly | ✅ | `services/assets/sniff.ts`; DB tests: a PNG named `.jpg` is a PNG, SVG and HEIC are refused, 5 MB limit, dedupe; responses have the stored type, `nosniff`, `Content-Disposition: inline` and `CSP: default-src 'none'` (tested) |
| Free-photo import (SSRF): the client sends a result id, never a URL; https only; private, loopback, link-local and metadata addresses refused at connect time, after redirects too (max 3); 10 s; 5 MB | ✅ | `services/assets/fetch-public.ts` (the check is in the DNS lookup, so a name can't be re-pointed after the check); unit tests for the address ranges, `http:`, credentials, private literals and DNS rebinding; redirects go through the same checks in the same loop (code review: a redirect test would need a local HTTPS server); DB test *imports an Openverse photo by its id* with a recorded response |
| PDF worker: only the app's print route, with a 2-minute one-document print token; every request outside the app blocked; a strict CSP on the print page; a fresh browser context per export; timeout by size; 2 at once per worker; 10 per user per 10 minutes | ✅ | `services/pdf/render.ts`, `token.ts`, `worker.ts`; **new** `render.test.ts` (blocking and timeout, with real Chromium); token tests (expiry, a changed payload, signature or secret); DB tests (rate limit; the token opens only that document's images); CSP in `next.config.ts` for `/print/*` |
| The page limit is a PDF limit too | ✅ | 25 pages (D42) is enforced on save, so the worker never sees more (the plan's earlier "300 pages" predates D42) |
| Authorisation: every query scoped by user; another user's documents, images and exports answer 404; composite keys in `document_assets`; same-site check on every change | ✅ | `requireUser` on every new route; DB tests: *another user's document is indistinguishable from a missing one*, foreign images refused on save, another user can't download an export; *requires a session and a same-site request* |
| Privacy: PDFs are kept **1 hour** (revised from "not stored": D37 needs a hand-off); export logs 7 days; deleting an account deletes its documents, images, export log and files | ✅ | `npm run db:retention` deletes expired files and logs and unused images (DB test). **New** DB test: deleting one account removes everything it owns and nothing of another account's (this found bug 7) |

## Performance pass

`E2E_PERF=1 npm run test:e2e -- e2e/perf.spec.ts` (new, not part of the normal run). Production build, headless
Chromium, on the 4-core development sandbox. The median of the 2nd and 3rd runs is shown; the raw output of the last
run is in [`p3-m6-m7/perf.json`](p3-m6-m7/perf.json).

| Measure | Short (2 pages, 2 charts) | **At the limit: 25 pages, 50 charts** | Budget (11 §9) |
|---|---|---|---|
| Open to editable | 0.7–0.8 s | **1.1–1.5 s** | < 1.5 s ✅ |
| Keystroke: keydown → the change in the page and laid out, p50 / p95 | 2.5 / 4 ms | **4.4 / 6.2 ms** | p95 < 16 ms ✅ |
| Page measuring in the next frame (includes the browser's layout), p50 / p95 | 3–7 / 11–16 ms | **9–12 / 18–20 ms** | < 8 ms per change ⚠ |
| Export PDF, click → PDF shown | 1.0–2.1 s | **2.3–3.2 s** | < 5 s warm ✅ |
| Editor pages = PDF pages | 2 = 2 | **25 = 25** | equal ✅ |

**Change made:** the word count walked the whole document in every frame; it now runs when typing pauses (300 ms).
That took the page-measuring frame at 25 pages from p50 14.5 / p95 22 ms down to the figures above. Measured again
after fix 8 (fractional measuring): the same within noise, and still 25 = 25 pages.

**Note:** at 25 pages the frame after a keystroke can still take ~18 ms at p95, so an occasional frame is dropped
while typing fast in a long document. Most of it is the browser laying out the long page, which would happen anyway.
The fix from M0 (CSS containment, `content-visibility: auto`) is **not applied**. It changes how heights are measured,
and exact pagination (editor = PDF) matters more. It goes to the backlog with virtualisation (review 2).

## Screenshots

| # | Screen |
|---|---|
| 1 | [Page gap](p3-m6-m7/1-page-gap.png): page 1 ends with its footer (*Confidential · Page 1 of 3*), a grey gap, and page 2 starts with its running head; the outline and *3 of 25 max* |
| 2 | [Export dialog](p3-m6-m7/2-export-dialog.png): *The exact PDF · 3 pages · 95 KB*, the saved version, bookmarks, Print… and Download PDF. Headless Chromium has no PDF viewer, so the fallback message shows where a desktop browser shows the PDF |
| 3 | [Documents list](p3-m6-m7/3-documents-list.png): a card's menu with **Download PDF** |
| 4 | [The PDF](p3-m6-m7/4-pdf-pages.png): the downloaded file's 3 pages. Compare with the editor (1): same page starts, running head skipped on page 1, footer on every page |

## Hand-off check (plan §8, to run yourself)

```bash
git checkout phase-3 && npm ci && npm run db:up && npm run db:migrate
npx playwright install chromium          # the PDF worker's browser, once (or set PDF_CHROMIUM_PATH)
npm run dev                              # PDF_WORKER=inline by default: the web server makes PDFs too
```

1. **New document** (sidebar). Write a title, two headings, a highlighted sentence and a numbered list. Reload in
   another browser: identical.
2. Paste a section from a real Word file: headings, lists, a table and a link survive, and the notice lists what
   didn't.
3. Insert a free photo with alt text and a caption, a pasted screenshot, and a bar chart.
4. Page setup: Letter, landscape, a footer with page numbers, header not on the first page. The gaps move.
5. **Export PDF**: the page count matches the editor's; text is selectable; links work; bookmarks are there; the
   chart stays sharp at 400 %. Open the PDF offline: everything is there.
6. Documents list: search a word from the body; duplicate; **Download PDF** from the card; delete.
7. Open the same document in two tabs and edit both: the second save offers *Load the saved copy* or *Keep mine*;
   nothing is lost.
8. *(Production set-up)* `PDF_WORKER=external` and a `PDF_PRINT_TOKEN_SECRET` on the app; `npm run pdf:worker` with
   the same secret and `APP_INTERNAL_URL`. Exports wait as *Waiting for the PDF worker…* until the worker runs.

The automated version of 1–6: `npm run build && PDF_WORKER=inline npm start`, then
`E2E_BASE_URL=http://localhost:3000 npm run test:e2e`.

## Known limits

- **No `.docx`** open or save. S1 was a stretch goal and wasn't started; review 5 moved it to the next phase release.
  The M0 spike showed it is feasible
  (≈ 4 days).
- **A paragraph never splits across pages** (D43). It moves to the next page whole, in the editor and the PDF alike,
  so a very long paragraph can leave space at the bottom of a page. Only blocks taller than a page (a long table) are
  split. Splitting paragraphs by line, like Word's default *widow/orphan control*, would need line-level
  pagination. That goes to the backlog.
- **Typing in a 25-page document** can drop an occasional frame (performance pass). Containment and virtualisation
  are in the backlog.
- **The export dialog uses the browser's PDF viewer.** Browsers without one (some mobile browsers, headless
  Chromium) show a message and the Download button instead. Thumbnails drawn with pdf.js, page ranges and a contents
  page were cut for the time box.
- **WebKit was tested as WebKitGTK 2.52 on Linux, not Safari on macOS.** It is the same engine (WebCore,
  JavaScriptCore), but not Safari's own build. Run `npm run test:e2e:webdriver` with `safaridriver` on a Mac
  before release ([how](#cross-browser-run-before-the-final-commit)).
- **Free-photo search (Openverse)** couldn't be reached from the sandbox. It is tested with recorded responses, not
  live.
- **Narrow screens (< 768 px)** get the same editor, not a read-only view (cut for the time box).
- Not in Phase 3 by decision (review 1): AI in documents, sharing other than by export, collaboration.

## Next

**Review 5:** the test flows were verified by the team (including the cross-browser run), Phase 3 is accepted for the
final commit, and **`.docx` open and save (S1) is planned for the next phase release** (≈ 4 days; the design and the
working spike are in M0: `docx` for export with Word's standard fonts, `mammoth` for import).

1. Next phase: `.docx` open and save, with AI in documents and collaboration (backlog in [10 §10](../10-phase-3-plan.md#10-backlog-phase-4-candidates)).
2. Before release: run the WebDriver suite in Safari on a Mac (`safaridriver`), and try free-photo search against the
   live Openverse.
