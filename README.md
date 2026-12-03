# AI Presentation Builder

Describe a presentation, review the outline the AI proposes, and watch the slides appear one by one. Then refine the deck by chatting with the AI or by editing it directly — both work on the same slide data, so neither undoes the other.

**Live app:** https://ai-ppt-builder-five.vercel.app/

The project was built in two phases. **Phase 1:** accounts, saving to PostgreSQL, AI streaming with Sarvam, the storyboard and real-time updates. **Phase 2:** three AI providers (**Sarvam, Groq, Gemini**) with a model chooser, provider settings per user, and a **model evaluation pipeline** with 21 quality cases and a dashboard. **Phase 3:** **documents**, a Word-like editor with styles, tables, images and charts, page setup, and a one-click **PDF export** made by a background worker. The documentation is organised the same way: start at [`docs/README.md`](docs/README.md).

## Features

### Generate a deck from a prompt

- **A brief, not just a prompt.** Describe the deck, then set the **number of slides** (3 to 12), the **audience** (free text, with suggestions such as Leadership, Board, Clients or New joiners), the **tone** (Neutral, Formal, Friendly, Persuasive) and the **text per slide** (Brief, Balanced, Detailed). The brief shapes the outline, every slide the AI writes, and later chat edits, and it is saved with the presentation.
- **Review the outline as a storyboard.** The AI first drafts an **outline**: a title, key points and a planned visual for each slide. It is shown as a grid of draft slides, each laid out like its layout with a placeholder for its visual. Select a slide to change its title, **layout** and **visual** (None, Image, Chart, Table) from tiles, and to add, edit or remove key points. Move it earlier or later, add a slide after it, or remove it. The footer sums up the plan ("8 slides · 2 charts · 2 tables · 1 image") before a single slide is written.
- **Outline drafts are saved to your account.** As soon as the outline arrives, the presentation is saved as an **outline draft**: a storyboard with no slides yet. Every edit to it is saved too. You can leave and come back from any device: outline drafts are marked *Outline* in Recents, and show an *Outline draft* card with **Continue outline →** in All presentations (the *Drafts* filter). Pressing **Generate** turns the draft into the presentation. **Start over** discards the outline but keeps your prompt and brief. Before the outline arrives nothing is saved, and you can start a blank presentation instead.
- **Slide-by-slide streaming.** Approving the outline generates the slides one at a time, each streamed into the editor the moment it validates, so you watch the deck fill up instead of a spinner.
- **Progress, cancellation and retry.** The progress panel names the slide currently being written. Stopping keeps every slide generated so far, and a slide that fails can be retried on its own without regenerating the rest. The **Activity** tab shows every step as it happens.
- **Visuals are planned, not guessed.** Each outline item carries the kind of visual it wants (`none`, `image`, `chart` or `table`), so the slide writer knows what to produce; image blocks are filled from stock-photo search during generation.

### Refine by chatting

- **Targeted edits.** "Make slide 3 more concise", "add a pricing slide before the conclusion", "turn slide 5 into a two-column comparison". The AI works through five tools — `add_slide`, `update_slide`, `delete_slide`, `move_slide`, `change_layout` — so it changes only the slides it names.
- **Multi-step requests.** Up to 4 model rounds and 20 applied changes per message. The deck is re-serialized between rounds, so the model sees the result of its own earlier calls and can fix a rejected one.
- **Selection-aware.** The slide you have selected is sent as context, so "this slide" means what you think it means.
- **Your edits win.** Every AI change carries the slide revision it was prepared against. If you edited that slide while the AI was working, the change is skipped instead of overwriting you — and the chat tells you which slide it skipped and why.
- **Stop and retry.** Stopping mid-turn keeps the changes already applied. Errors distinguish rate limiting, a provider outage, a request the provider rejected, an empty response and a cut-off response, and the ones worth retrying show a Retry button.
- **Chat history** is saved per deck in the browser; the last 20 messages are sent with each request.

### Edit manually

- **Slides.** Add, delete and reorder slides; switch a slide between the five layouts (`title`, `section`, `content`, `two-column`, `comparison`) with existing content redistributed rather than discarded.
- **Content blocks.** Add, replace, move and resize blocks inside and between columns, up to 4 blocks per column.
- **Click-to-edit.** Clicking text on the canvas jumps to its field in the slide settings panel, so the slide itself is the navigation.
- **Per-type editors.** Dedicated editors for tables (add/remove rows and columns, edit cells), charts (type, categories, series, values) and images (search, upload, alt text), plus speaker notes on every slide.
- **Layout controls.** Text alignment (left or centre) and the column split (25–75%) are part of the slide data, so the AI and the editor change them the same way.

### Content types

| Block | Details |
| --- | --- |
| Bullets | Up to 8 per block, 220 characters each |
| Paragraph | Up to 800 characters |
| Table | Up to 6 columns × 8 rows, with a header row |
| Chart | 12 types: bar, stacked bar, line, stacked line, area, stacked area, pie, funnel, treemap, sunburst, sankey, scatter (Recharts) |
| Image | Openverse stock-photo search or your own upload, with alt text |

Every limit is declared once in `features/deck/utils/schema.ts` and enforced identically for saved decks, manual edits and AI output — a chart with a series shorter than its category list is rejected before it can reach the renderer.

### Direct manipulation and keyboard support

- Drag blocks within a column and between columns, drag slides in the slide list to reorder, and drag the gap between columns or blocks to resize them.
- All of it works from the keyboard too: `@dnd-kit` was chosen for its keyboard sensors and screen-reader announcements, and resizing uses `react-resizable-panels`.
- **Undo/redo** with `Cmd`/`Ctrl` + `Z` (add `Shift` to redo), covering manual and AI changes alike — an AI turn undoes as one step, not twenty.
- `Escape` clears the canvas selection; controls are labelled and focus order follows the layout.

### Themes and appearance

- Four slide themes — **Paper**, **Midnight**, **Editorial** and **Sunset** — each a set of design tokens (fonts, colours, chart palette) applied by the renderer, so switching a theme never touches slide content.
- Light and dark mode for the app itself, independent of the slide theme.

### Choose the AI model (Phase 2)

- **Three providers:** Sarvam (`sarvam-105b`), Groq (`openai/gpt-oss-120b` by default; more models, e.g. Kimi K2, can be listed) and Gemini (`gemini-3.8-flash` by default). A provider is available when its API key is set on the server, or when a user saves their own key.
- **A model chooser** in the prompt form (Home and the editor's generator) and a compact one in the chat. The chosen model writes the outline, every slide and chat edits. Each model shows its latest evaluation result (*16/21 cases · judge 4.3*), with a link to the comparison.
- **AI provider settings per user** (sidebar → **AI providers**, `/settings/ai`): your own API key per provider (encrypted, only the last 4 characters are ever shown, *Test connection*), your model lists and fallback models, and your default model. Without them, the server's configuration applies.
- **When a model's quota is used up** (429 after retries), the run continues on the next fallback model **of the same provider** and tells you; it never switches provider.

### Evaluate the models (Phase 2)

- **21 quality cases** (EC-01 … EC-21): outline structure, planned visuals, text length, honest numbers, Hindi, prompt injection, targeted and multi-step chat edits, tables and charts from given data, and seven requests the app **can't** do (video, animations, fonts, PowerPoint export, AI illustrations, three columns, rotation), where the AI must say so instead of claiming it. Each output is checked by rules and scored by an **AI judge** from another provider (J1–J7).
- **`npm run eval`** runs them from a terminal; **Model evaluation** in the sidebar (`/evals`) shows every run to every signed-in user: model cards with the change since the previous run, a case × model matrix, and each cell's checks, judge reasons, reply and slides.
- **Run an evaluation** from the page: it is queued and runs in the background with the server's keys (at most 3 at once, one per user).

### Presentations and storage

- Presentations are saved **to your account** (PostgreSQL) and open on any device you sign in on. See *Saving (Phase 1)* below.
- **Home** has the prompt and your 3 most recent presentations. **All presentations** is a card grid with search and filters: *Drafts / With slides*, **Created by** and **Last edited by** (you, the AI, or another person), and **Audience**. There are also sorting options. Cards show a live thumbnail, *Created with AI*, and the **audience** and **tone** of presentations started from a prompt.
- Chat history is saved in the browser (`localStorage`) and uploaded images in IndexedDB.

### Export

- **Print or save as PDF** — a dedicated print route renders every slide at 1280×720, one per page.
- **Download a slide as PNG** — the slide is re-rendered off screen at export size, so the file never depends on your window width.

### Documents (Phase 3)

- **Documents list** (`/documents`, *Documents* in the sidebar): cards with a live thumbnail of page 1, pages, words and last edit, and chips for charts, tables and images. Search titles **and text** (Hindi included), sort by last edited, created or name, 12 at a time. Rename, duplicate, delete (with confirmation) and **Download PDF** from each card. **New document** is in the sidebar.
- **A Word-like editor** on real pages (A4 by default, or Letter; portrait or landscape; three margin presets), with **gaps between pages like Word**. What you see is what the PDF prints: the editor and the PDF use one pagination, one stylesheet and the same fonts.
  - Paragraph styles (Normal, Title, Subtitle, Headings 1–3, Quote, Caption), fonts, sizes 8–72 pt, bold, italic, underline, strikethrough, subscript, superscript, text colour and highlight
  - Alignment, line spacing, bulleted, numbered and check lists, indent, links (web and e-mail only), horizontal lines, and page breaks (`Ctrl+Enter`, like Word)
  - A header and footer with page numbers (optionally not on the first page), an outline of the headings, word count, reading time and zoom
  - Word's keyboard shortcuts, undo and redo, and a toolbar you can use with the keyboard
- **Tables** (rows, columns, merge and split, header row, column widths), **images** (upload, paste, drop, or free-photo search; alt text required unless decorative; caption, width, position) and **charts** (the same 12 types, editor and rules as slides).
- **Paste from Word and Google Docs** keeps headings, lists, tables, links and formatting, and says what it left out (with *Undo paste*).
- **Autosave** to your account, with *Saving… / Saved / Offline* and the same conflict choice as presentations. Images are stored in your account too, so a document opens the same on any device.
- **Export PDF:** one click makes the exact PDF on the server (headless Chromium) and shows it before you download it: selectable text, vector charts, clickable links, header and footer, page numbers, bookmarks from headings, tagged for screen readers. **Print…** opens the same pages in the browser's print dialog as a fallback.
- **Limits:** 25 pages per document (saving pauses past it; nothing is lost), images up to 5 MB (PNG, JPEG, WebP, GIF; 200 MB per account), 200 images and 50 charts per document, 10 PDF exports per 10 minutes.

## Setup

Requirements: Node.js 20.9 or later, npm, PostgreSQL 16+ for the local database (through Docker with Compose v2, or installed locally), and an API key for at least one AI provider: [Sarvam](https://www.sarvam.ai/), [Groq](https://console.groq.com/) or [Gemini](https://aistudio.google.com/) (none needed with `AI_MODE=mock`).

```bash
npm install
```

Create `.env.local` from the template and fill it in:

```bash
cp .env.example .env.local   # then set SARVAM_API_KEY, GROQ_API_KEY and/or GEMINI_API_KEY (and DATABASE_URL if you changed the port)
```

Keys are only read on the server (`lib/env.ts`, `services/ai/providers/config.ts`) and are never sent to the browser. Set `AI_KEYS_SECRET` (32+ characters) to let users save their own keys in the app. `.env.local` is ignored by git; only `.env.example` is committed. If the key is missing, the app still starts and AI requests report the problem.

```bash
npm run db:up && npm run db:migrate   # local PostgreSQL (see "Local database" below)
npm run dev                           # http://localhost:3000, then create an account
AI_MODE=mock npm run dev              # the whole app without a Sarvam key (see "AI mode")
```

| Command                       | What it does                      |
| ----------------------------- | --------------------------------- |
| `npm run dev`                 | Development server                |
| `npm run build` / `npm start` | Production build and server       |
| `npm test`                    | Unit and component tests (Vitest) |
| `npm run test:db`             | Database integration tests (needs `npm run db:up`) |
| `npm run typecheck`           | TypeScript check                  |
| `npm run lint`                | ESLint                            |
| `npm run eval`                | Model evaluation: 21 cases × the configured models, judged, saved for the dashboard (Phase 2) |
| `npm run eval:worker`         | Runs evaluations queued from the dashboard when `EVAL_WORKER=external` (Phase 2) |
| `npm run pdf:worker`          | Makes the PDFs queued by the app when `PDF_WORKER=external` (Phase 3) |
| `npm run test:e2e`            | End-to-end and accessibility tests in a real browser, against a running app (Phase 3) |
| `npm run test:e2e:webdriver`  | The same flows over WebDriver, for Safari (`safaridriver`) and other WebDriver browsers (Phase 3) |
| `npm run db:retention`        | Deletes expired data now: AI logs, unused images, expired PDFs |

### Local database (Phase 1)

The database is PostgreSQL 16. `npm run db:up` uses **Docker** (`docker-compose.yml`) when it is available. Without Docker (for example in a sandbox or CI container) it starts a **locally installed PostgreSQL 16+** with the same settings (port 5435, role `app`, database `ai_ppt_builder`), keeping its data in `.pgdata/`. Set `DB_MODE=docker` or `DB_MODE=native` to choose explicitly.

| Command | What it does |
| --- | --- |
| `npm run db:up` | Starts PostgreSQL (Docker, or a local install without Docker) and waits until it is ready |
| `npm run db:migrate` | Applies the migrations in `drizzle/` (run after `db:up`, and after pulling new migrations) |
| `npm run db:check` | Checks that `DATABASE_URL` reaches PostgreSQL 16+ |
| `npm run db:generate` | Creates a migration after changing `services/db/schema.ts` |
| `npm run db:reset` | Empties the **local** database and re-applies all migrations (refuses non-local hosts) |
| `npm run db:retention` | Deletes expired AI data and sessions now (the app also does this at most once an hour) |
| `npm run db:psql` | Opens `psql` on the database |
| `npm run db:logs` / `npm run db:down` | Shows the logs / stops the database (data is kept: Docker volume `db-data`, or `.pgdata/`) |
| `npm run test:db` | Database integration tests, against a separate `ai_ppt_builder_test` database rebuilt on every run |

First run: `npm run db:up && npm run db:migrate`.

**Data rules:** decks and AI data are stored as JSON and validated with zod on every read (`services/db/documents.ts`). AI runs and steps are kept for **at most 7 days**, and the database itself rejects anything longer (`ai_runs_retention_max`). Presentations are kept until their owner deletes them.

The database is published on **host port 5435** (not 5432), so it can run next to a PostgreSQL installed on your machine (Homebrew, Postgres.app), which usually owns 5432. If 5435 is taken too, run `DB_PORT=5436 npm run db:up` and use that port in `DATABASE_URL` (`.env.local`) and `TEST_DATABASE_URL` (`.env.test.local`).

If a command says *"role "app" does not exist"*, a different PostgreSQL answered on that port. The error message shows how to check (`lsof -nP -iTCP:5435 -sTCP:LISTEN`) and fix it.

### Accounts and sign-in (Phase 1)

Every page and API route needs a signed-in user. Open the app, choose **Create account** (name, email, a password of at least 10 characters), and you are signed in.

- **Sessions** are an `HttpOnly`, `SameSite=Lax` cookie named `session` holding a random token; only its SHA-256 hash is stored (`sessions` table). *Keep me signed in* gives a 7-day session, otherwise the session ends with the browser (and after 24 hours at most). `Secure` is added in production.
- **Passwords** are hashed with scrypt (`services/auth/password.ts`). A wrong password and an unknown email get the same answer, in the same time.
- **Protection:** `proxy.ts` sends visitors without a cookie to `/sign-in?next=…`; the signed-in layout (`app/(app)/layout.tsx`) and every API route (`requireUser`) check the session in the database. API routes answer 401 without a session and 403 to cross-site browser requests.
- Not in Phase 1: password reset (needs an email service) and sign-in lockout.

### Navigation (Phase 1)

A collapsible sidebar (like Claude's) is on every signed-in page: **New presentation** (starts from the prompt on Home), **Home**, **All presentations**, **Search** (`⌘K` / `Ctrl+K`), **Recents** (the 10 latest) and your account (appearance, sign out) at the bottom.

- `⌘\` / `Ctrl+\` collapses it to a rail of icons; the choice is remembered (cookie). In the editor, and on screens narrower than 1024px, it is a rail that opens over the page, so the slide canvas never resizes.
- **Home** shows the prompt and your **3 most recent** presentations. **All presentations** has search, a Drafts / With slides filter, sorting, and a card grid, 12 at a time.
- *Phase 2:* **Model evaluation** (`/evals`) and **AI providers** (`/settings/ai`) are in the sidebar too.

### Saving (Phase 1)

Presentations are saved **to your account** in PostgreSQL, shortly after every change (manual edits, AI changes, renames, undo and redo), and load on any device you sign in on. The editor header shows **Saving… / Saved / Not saved**.

- Each save is the whole deck, validated with the same `deckSchema` as everything else, plus the version it was based on (`PUT /api/decks/:id`). Decks are only ever visible to their owner.
- **If the same presentation was saved in another tab or on another device** since this tab loaded it, nothing is overwritten: the editor asks whether to **Load latest** or **Keep my version**.
- Failed saves keep your changes and are retried; leaving the page with unsaved changes asks first.
- Still in the browser only: chat history and uploaded images. Presentations saved in the browser before Phase 1 are not imported.

### Storyboard and presentation brief (Phase 1, M6)

- **Where the brief lives:** `deck.brief` (`{ audience, tone, length }`, `deckBriefSchema` in `features/deck/utils/schema.ts`) in the deck document. Like `deck.plan`, it is optional, so blank decks and decks saved before M6 are unchanged and no deck migration is needed. A deck started blank that is later generated gets its brief through the `deck.setBrief` operation, like every other change. Labels live in `features/deck/utils/labels.ts`.
- **How it reaches the AI:** `POST /api/ai/outline` and `POST /api/ai/generate` take a `brief`; older requests get the default (general audience, neutral, balanced). `features/ai/utils/brief-guidance.ts` turns the brief into prompt lines shared by the outline agent (including how many key points per slide), the slide writer (including bullets per block and words per bullet) and the chat (through the deck description). The mock AI follows it too. For example, *Brief* keeps bullets short and the title slide says *Prepared for Leadership*.
- **Storyboard:** `features/ai/components/Storyboard.tsx` (grid + the selected slide's plan) and `OutlineSlidePreview.tsx` (the draft slide, also used as the card thumbnail of an outline draft). The editor shows it full width (`PlanningView`, with the *Describe → Review outline → Generate* steps).
- **Outline drafts:** the outline under review is the deck's `plan` (`deckPlanSchema`: prompt, slide count, brief and the editable outline, where blank titles are allowed). It is saved and synced like any deck change, through the `deck.setPlan` operation, which also keeps the deck title equal to the outline title. `features/ai/hooks/outline-drafts.ts` drafts outlines in a queue that doesn't depend on the editor being open. Home picks the new presentation's id and starts drafting, and the outline is saved as a new deck with the plan when it arrives, even if the editor was closed. **Generate** removes the plan, sets the title and brief, and writes the slides as one undoable run.
- **Activity for a new presentation:** the outline's AI run records the planned id (`ai_runs.planned_deck_id`, migration `0003_planned_deck`), so it appears in the presentation's **Activity** and is linked to it when the deck is first saved. Run `npm run db:migrate` after pulling.

### AI activity (Phase 1)

Every AI request (drafting an outline, writing slides, a chat turn) is a **run** made of **steps**: one per slide, per image search, per chat round and per change the AI makes. The editor's **Activity** tab shows them as they happen (it opens by itself when slides are being written) and keeps the earlier runs of the presentation below. Each step says whether it worked, was **fixed automatically** (the AI's first answer was invalid and it corrected itself), was skipped or failed, and how long it took. In the chat, each answer has a one-line summary (*Done in 2.2 s · 4 steps*) that opens the same list. A presentation the AI is working on has a pulsing dot in Recents.

- The browser picks the run id (`x-run-id` header) and names the presentation (`x-deck-id`); steps are streamed as `step` events in the same NDJSON stream as the slides.
- The server saves each run (`ai_runs`) and step (`ai_steps`) in PostgreSQL, each step with the model's **structured response** for it (the raw tool arguments, whether they passed validation and the errors), the operation it produced, and its timing. Runs are kept **7 days**; `GET /api/decks/:id/runs` lists them without the raw model output.
- Logging is best-effort: if the database is unavailable, the AI still answers; only the history is missing.

### AI providers and models (Phase 2)

Everything is configured in the environment (`.env.example` has every variable with comments); users can override keys and model lists for their own account in **AI providers**.

| Variable | Meaning | Default |
| --- | --- | --- |
| `SARVAM_API_KEY`, `GROQ_API_KEY`, `GEMINI_API_KEY` | A provider is enabled when its key is set | — |
| `SARVAM_MODELS`, `GROQ_MODELS`, `GEMINI_MODELS` | Models offered in the chooser, comma-separated; the first is that provider's default | `sarvam-105b`, `openai/gpt-oss-120b`, `gemini-3.8-flash` |
| `<PROVIDER>_FALLBACK_MODELS` | Same-provider models used only when a model's quota is used up | Gemini: `gemini-3.7-flash,gemini-3.5-flash` |
| `AI_DEFAULT_MODEL` | The model used when nobody chose one (`provider:model`) | `sarvam:sarvam-105b` |
| `AI_KEYS_SECRET` | Encrypts users' own keys (AES-256-GCM); without it users can't save keys | — |

How it works: one provider-neutral client (`services/ai/providers/client.ts`) with a plain-data profile per provider (`profiles.ts`: URL, auth header, reasoning and token settings), a tolerant stream parser for the three wire formats (`features/ai/utils/chat-stream.ts`), and model keys checked on the server for every request (`models.ts`). The agents, tools and validation are unchanged from Phase 1.

### Evaluating models (Phase 2)

```bash
npm run eval                                  # every configured model × 21 cases, judged, saved
EVAL_MODELS=groq:moonshotai/kimi-k2-instruct-0905,gemini:gemini-3.5-flash EVAL_CASES=EC-08,EC-09 npm run eval
```

| Variable | Meaning | Default |
| --- | --- | --- |
| `EVAL_JUDGE_MODEL` / `EVAL_ALT_JUDGE_MODEL` | The judge, and the judge for the first judge's own provider (never self-judged) | `gemini:gemini-3.8-flash` / `groq:openai/gpt-oss-120b` |
| `EVAL_MODELS`, `EVAL_CASES`, `EVAL_REPEATS` | Models under test, a subset of cases, 1–3 repeats | every configured model, all cases, 1 |
| `EVAL_DASHBOARD_RUNS` | `off` hides *Run an evaluation* on `/evals` | `on` |
| `EVAL_WORKER` | `inline`: the web server runs queued evaluations; `external`: `npm run eval:worker` does (serverless hosting) | `inline` |

Cases are in `evals/cases/`, fixtures in `evals/fixtures/`, rule checks in `evals/checks.ts`, the judge in `evals/judge.ts`. Runs are saved in `eval_runs` and in `evals/out/<time>/results.json` (git-ignored). Evaluations always use the server's keys, never fall back to another model, and mark a case *not run* (not failed) when a quota is used up. The cases and how to read the results: [`docs/phase-2/08-evaluation-pipeline.md`](docs/phase-2/08-evaluation-pipeline.md) and [`docs/phase-2/09-evaluation-case-study.md`](docs/phase-2/09-evaluation-case-study.md).

### Documents and PDF export (Phase 3)

Run `npm run db:migrate` after pulling (migrations `0007`–`0009`). The editor needs nothing else. PDFs are printed by headless **Chromium 131 or later** (for page margin boxes: headers, footers, page numbers):

```bash
npx playwright install chromium    # or point PDF_CHROMIUM_PATH at any Chromium 131+
```

| Variable | Meaning | Default |
| --- | --- | --- |
| `PDF_WORKER` | `inline`: the web server makes queued PDFs itself (one long-running server). `external`: it only queues them, and `npm run pdf:worker` makes them | `inline` |
| `PDF_CHROMIUM_PATH` | The Chromium to print with | Playwright's |
| `APP_INTERNAL_URL` | Where the worker reaches the app's print pages | the app's address (inline), `http://localhost:3000` (worker) |
| `PDF_PRINT_TOKEN_SECRET` | Signs the 2-minute print tokens (32+ characters). **Required and identical on the app and the worker** with `external` | random per start (inline only) |

**How an export runs:** *Export PDF* saves the document, then `POST /api/documents/:id/pdf` queues an export (202). The worker claims it, signs a print token for that one document, and opens `APP_INTERNAL_URL/print/documents/:id?token=…` in a fresh Chromium context in which **every request outside the app is blocked**. It waits until fonts, images, charts and pagination are ready, prints a tagged PDF with bookmarks, and stores it for **1 hour**. The browser polls `GET /api/pdf-exports/:id` and downloads `…/file`.

**Production:** run the worker as its own process or container (`PDF_WORKER=external` on the app, `npm run pdf:worker` with the same `DATABASE_URL` and `PDF_PRINT_TOKEN_SECRET`), on a network route to the app that doesn't go through the public internet (review 2). Each worker prints 2 exports at once; add workers to print more (they share the queue). If a worker stops mid-print, its export fails after a minute with a message and can be started again; queued exports wait for any worker.

### AI mode: live or mock

`AI_MODE` in `.env.local` chooses what the server talks to:

| `AI_MODE` | What happens | Needs |
| --- | --- | --- |
| `live` (default) | The real providers (Sarvam, Groq, Gemini) whose keys are set | At least one provider key |
| `mock` | Canned responses for **every** configured model and the evaluation judge, in Sarvam's streaming format, from `services/ai/mock/mock-model.ts`. The agents, validation, tool loop and streaming all run for real; only the model is replaced. A **"Mock AI" badge** shows in the corner | Nothing; no key, no network |

Mock mode drafts outlines of any length (1–12 slides) with a mix of layouts and charts, tables and images, writes every slide to match its outline, and understands a few chat requests: *add a slide about …*, *delete / move slide N*, *make slide N more concise*, *change slide N to two columns*, *rename slide N to …*. For anything else it says it is the mock. Responses start after `AI_MOCK_LATENCY_MS` (default 600 ms), so streaming is visible. The server refuses to start with an invalid `AI_MODE`, or with `mock` when `NODE_ENV=production`.

```bash
AI_MODE=mock npm run dev    # try the whole app without a Sarvam key
```

### Deploying to Vercel

Import the repository in Vercel, add `DATABASE_URL` and the provider keys (`SARVAM_API_KEY`, `GROQ_API_KEY`, `GEMINI_API_KEY`, plus `AI_KEYS_SECRET` for users' own keys) under Settings → Environment Variables, and deploy. The AI routes set their own `maxDuration` (up to 300 seconds for deck generation). Evaluations started from the dashboard can't run inside a serverless function: set `EVAL_WORKER=external` and run `npm run eval:worker` on a machine with the same environment (or set `EVAL_DASHBOARD_RUNS=off`). The same goes for PDFs (Phase 3): set `PDF_WORKER=external` and `PDF_PRINT_TOKEN_SECRET`, and run `npm run pdf:worker` with Chromium on a machine that can reach the app (`APP_INTERNAL_URL`).

### Troubleshooting

- **"Sign-in is unavailable right now"** in development: the message ends with *[Development: …]* naming the cause (wrong port, no tables yet, …). `npm run db:check` checks the same things.
- **The dev server stops with a Turbopack panic** (`turbo-tasks … internal panic`), usually after a dev server was killed while compiling: the `.next` cache is corrupted. Stop the server, run `rm -rf .next`, and start it again.

## Architecture

### The core idea

Every change to a deck — typing in the editor, dragging a block, an AI tool call — is a **`DeckOperation`** applied by one pure function, `applyOperation(deck, operation)` in `features/deck/utils/operations.ts`. Operations are validated against the same zod schema as saved decks, and operations that edit a slide carry the slide's `revision`: if the slide changed since the operation was prepared (for example you edited it while the AI was working), the operation is rejected instead of overwriting your edit.

This is what makes AI edits targeted: the model never returns a whole deck, only operations for the slides it changes.

### Data flow

```mermaid
flowchart LR
  subgraph Browser
    Editor[Editor<br/>slide list · canvas · slide settings]
    Chat[AI chat · generation]
    Store[(Zustand deck store<br/>+ undo history)]
    Storage[(localStorage · IndexedDB<br/>chat · images)]
    Client[AI API client<br/>NDJSON reader]
  end

  subgraph Server["Next.js route handlers"]
    Routes[/api/ai/outline<br/>/api/ai/generate<br/>/api/ai/chat/]
    Agents[Agents<br/>tool loop · validation]
    Sarvam[Provider client<br/>Sarvam · Groq · Gemini]
    Images[/api/images/search<br/>Openverse/]
    Decks[/api/decks<br/>/api/decks/:id/runs/]
    DB[(PostgreSQL<br/>users · sessions · decks<br/>ai_runs · ai_steps<br/>user_ai_settings · eval_runs)]
  end

  Editor -- manual operations --> Store
  Chat --> Client -- deck snapshot + brief + request --> Routes --> Agents --> Sarvam
  Agents --> Images
  Agents -- validated operations and steps, streamed --> Client -- AI operations --> Store
  Store <--> Storage
  Store -- deck snapshots (sync) --> Decks --> DB
  Agents -- run log --> DB
```

The browser edits the deck and saves it to the server shortly after every change (Phase 1). Each AI request sends a snapshot of the deck. During a chat request the server applies the model's operations to a working copy, so the model sees the result of its own earlier tool calls, and streams each operation back as it is accepted.

### Documents and PDF export (Phase 3)

```mermaid
flowchart LR
  subgraph Browser
    Ed[Document editor<br/>TipTap · pages · toolbar]
    List[Documents list]
  end
  subgraph App["Next.js app"]
    DocsAPI[/api/documents<br/>/api/assets/]
    PdfAPI[/api/documents/:id/pdf<br/>/api/pdf-exports/:id/]
    Print[/print/documents/:id<br/>same renderer and CSS/]
  end
  DB[(PostgreSQL<br/>documents · assets · document_assets<br/>pdf_exports · pdf_export_files)]
  Worker[PDF worker<br/>headless Chromium]
  Ed -- whole-document saves, optimistic versions --> DocsAPI --> DB
  List --> DocsAPI
  Ed -- Export PDF --> PdfAPI -- queue --> DB
  Worker -- claim job / store PDF --> DB
  Worker -- print token; nothing outside the app --> Print
  PdfAPI -- PDF, 1 hour --> Ed
```

A document is ProseMirror JSON (`features/documents/schema.ts`), validated on the server on every save against the editor's own schema plus an allowlist of attributes and limits. One pagination (`features/documents/render/paginate.ts`) decides where pages break, both for the editor's page gaps and for the print page, so the editor and the PDF always have the same pages. Images are stored in PostgreSQL (`assets`), deduplicated per user, and `document_assets` records which documents use which images (a document can only use its owner's images). Design: [`docs/phase-3/11-editor-and-pdf-design.md`](docs/phase-3/11-editor-and-pdf-design.md).

### AI pipeline

| Step          | Where                                                                                                                                                                                                               |
| ------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Input         | `features/ai/components` (chat panel, prompt and outline review), validated with zod before sending                                                                                                                 |
| Orchestration | `services/ai/agents`: `chat-agent.ts` (tool loop, up to 4 rounds), `outline-agent.ts`, `slide-generator.ts`                                                                                                         |
| Tools         | `services/ai/tools`: chat tools `add_slide`, `update_slide`, `delete_slide`, `move_slide`, `change_layout`; generation tools `create_outline`, `create_slide`. Tool parameters are JSON Schemas generated from zod. |
| Model         | `services/ai/providers/client.ts` (Phase 2): the chosen model of Sarvam, Groq or Gemini, streamed, retried on network and provider errors, same-provider fallback on an exhausted quota                              |
| Streaming     | Upstream: Sarvam's SSE stream. Downstream: NDJSON events (`features/ai/utils/stream-protocol.ts`), read by `services/ai/api/api.ts`                                                                                 |
| Validation    | Model input schemas (`features/ai/utils/slide-input.ts`) → domain objects with ids → `applyOperation` checks                                                                                                        |
| Context       | `features/ai/utils/deck-context.ts` describes the deck in compact text: numbered slides with ids, layouts, sizes and block content                                                                                  |
| State update  | Deck store, with the same revision checks as manual edits                                                                                                                                                           |
| Rendering     | `SlideRenderer`, which knows nothing about AI                                                                                                                                                                       |
| Run log       | `services/ai/steps.ts` (steps streamed and saved), `services/ai/run-log.ts` (runs in PostgreSQL, best-effort), `services/ai/run-history.ts` (the Activity list)                                                      |

**Two-phase generation:** `/api/ai/outline` returns an outline (titles, key points and a planned visual per slide), written for the brief's audience, tone and text length, that you review as a storyboard. `/api/ai/generate` then creates the slides one at a time, each with a forced `create_slide` tool call, and streams each slide into the deck as soon as it is valid. A failed slide can be retried on its own; stopping keeps the slides already generated.

### Folders

| Folder               | Contents                                                                                                                         |
| -------------------- | -------------------------------------------------------------------------------------------------------------------------------- |
| `app/`               | Routes: `/` (presentations), `/decks/[deckId]` (editor), `/decks/[deckId]/print`, and the API route handlers                     |
| `features/deck/`     | Slide schema (zod), types, `DeckOperation` and `applyOperation`                                                                  |
| `features/decks/`    | Presentation list, Zustand store, saving                                                                                         |
| `features/editor/`   | Editor: slide list, canvas with toolbar, drag and resize handles, slide settings, undo history                                   |
| `features/renderer/` | Pure, read-only `SlideRenderer`, shared by the canvas, thumbnails, print view and PNG export                                     |
| `features/ai/`       | Chat and generation UI, stream protocol, model input schemas, deck context                                                       |
| `features/export/`   | Print view and PNG export                                                                                                        |
| `features/themes/`   | Slide themes (design tokens) and theme picker                                                                                    |
| `services/`          | External systems: AI providers and agents (`ai/`), Openverse image search (`images/`), browser storage (`localStorage/`, `indexedDb/`) |
| `design-system/`     | Shared UI components and charts (Recharts)                                                                                       |
| `lib/`               | Server environment, request parsing                                                                                              |
| `testing/`           | Test setup, fixtures, MSW handlers                                                                                               |
| `features/evals/`    | *Phase 2:* the evaluation dashboard (`/evals`): result schema, run comparison, components                                          |
| `features/settings/` | *Phase 2:* AI provider settings page (`/settings/ai`)                                                                            |
| `services/ai/providers/` | *Phase 2:* provider-neutral client, provider profiles, configuration, users' encrypted keys                                   |
| `services/evals/`    | *Phase 2:* starting, queueing and running evaluations from the dashboard (background worker)                                     |
| `evals/`             | *Phase 2:* the evaluation cases, fixtures, checks, judge and runner (`npm run eval`)                                             |
| `features/documents/` | *Phase 3:* document schema and limits, the editor (`editor/`), the static renderer and pagination (`render/`), the list, the stylesheet |
| `app/print/`         | *Phase 3:* the print page the PDF worker opens (and *Print…*)                                                                     |
| `services/documents/`, `services/assets/`, `services/pdf/` | *Phase 3:* API routes and clients, image checks and free-photo import, the PDF renderer, worker and print tokens |
| `workers/`, `e2e/`   | *Phase 3:* `npm run pdf:worker`; the Playwright end-to-end and accessibility tests                                                |

### The slide schema

A deck has slides; a slide has a layout (`title`, `section`, `content`, `two-column`, `comparison`), a title and subtitle, 0–2 columns of content blocks, speaker notes and layout hints (alignment, column split). Blocks are bullets, paragraph, table, chart or image, and each may have a height share. Limits (slides per deck, blocks per column, text lengths, chart shapes) live in `features/deck/utils/schema.ts` and apply equally to saved data, manual edits and AI output.

## Key decisions

- **Sarvam `sarvam-105b`** with OpenAI-style tool calling. Generation forces its tool with reasoning off, which was faster and more reliable than letting the model decide.
- **Export is print-to-PDF and PNG, not PPTX.** The print view renders every slide at 1280×720, one per page, and the browser's "Save as PDF" makes the file. This covers the brief's export requirement without a PPTX library.
- **Accounts and server-side saving (Phase 1).** Decks are saved per user in PostgreSQL as whole-deck JSON snapshots with an optimistic version, and AI runs are logged for 7 days. Chat history and uploaded images stay in the browser. (Before Phase 1 everything lived in `localStorage` with no backend.)
- **One renderer for everything.** Editing controls (toolbar, drop targets, resize handles) are layers over the renderer, so the canvas, thumbnails, print view and PNG export always match.
- **Layout-based editing, not free-form positioning.** Blocks live in columns; moving and resizing change their order, the column split and height shares. This keeps AI edits and manual edits on the same simple structure.
- **Drag and drop and resizing** use `@dnd-kit/core` / `@dnd-kit/sortable` and `react-resizable-panels`, chosen for keyboard support and screen reader announcements.
- **Generation is sequential**, one slide per model call, so each slide can be streamed and retried individually and a deck of up to 12 slides fits in Vercel's 300-second limit.

- *Phase 2:* **no AI framework.** A thin provider-neutral client with one plain-data profile per provider, so the agents, tools and validation stay as they are ([`docs/phase-2/07-genai-stack-and-providers.md`](docs/phase-2/07-genai-stack-and-providers.md) compares the options).
- *Phase 2:* **evaluation with the real agents**, rule checks plus a cross-provider AI judge, saved in the app database and shown to every user; runs from the dashboard use a Postgres-backed queue, no new service.

- *Phase 3:* **TipTap (ProseMirror)** for the editor, **server-made PDFs** in headless Chromium from the app's own print page (not a PDF library), so the PDF is drawn by the same code and CSS as the editor. **One pagination** for the editor and the PDF. A **background worker** with a Postgres queue, and images **stored in the database** for now.

A longer write-up of the design is in [`docs/phase-1/00-implementation-plan.md`](docs/phase-1/00-implementation-plan.md) (Phase 1), [`docs/phase-2/README.md`](docs/phase-2/README.md) (Phase 2) and [`docs/phase-3/README.md`](docs/phase-3/README.md) (Phase 3).

## Known issues and limitations

- **Chat history and uploaded images stay in one browser** (`localStorage`, IndexedDB); presentations sync through your account.
- **The brief can't be changed after drafting.** To change the audience, tone or text length, use **Start over** on the storyboard (your prompt and brief are kept), or ask the chat to rewrite slides.
- **No PPTX export** (see Key decisions).
- **Long chats:** only the last 20 messages are sent to the model, with the current deck. Older messages aren't summarized, so the AI can lose track of requests made much earlier in a long conversation.
- **Print page size** is set to 1280×720 with CSS `@page`. It was tested in Chrome; browsers that ignore it print on their own paper size, with slides scaled to the page width.
- **Undo history** is kept only while the presentation is open and is cleared on reload.
- **AI speed:** each model call takes several seconds, so a 12-slide deck takes a while to generate. Charts use illustrative numbers unless your prompt includes data; the speaker notes say so.
- **Canvas toolbar:** when a block has no free space around it, the floating toolbar covers the part of the slide with the least content.
- *Phase 2:* **evaluation results depend on quotas.** Free-tier limits can make cases *not run*; Sarvam's 4,096-token output cap can cut off long slides (the case then says which slide failed and why). Three dashboard runs on one provider at once can hit its rate limit.
- *Phase 2:* **dashboard evaluations need a long-running process** (see *Deploying to Vercel*), and after a restart a stopped run shows *running* for up to 90 seconds before it becomes *interrupted*.
- *Phase 3:* **no `.docx` import or export yet** (planned for the next phase release; the M0 spike showed it works). No AI in documents, no sharing except by exporting, no collaboration (review 1).
- *Phase 3:* **a paragraph never splits across pages**; it moves to the next page whole, in the editor and the PDF alike (one pagination). Only a block taller than a page (a long table) is split. Very long paragraphs can leave space at the bottom of a page.
- *Phase 3:* **25 pages per document**; documents aren't virtualised, so typing slows down towards the limit on slow machines.
- *Phase 3:* **the export dialog shows the PDF with the browser's own viewer**; a browser without one (some mobile browsers) shows a *Download* message instead.
- *Phase 3:* **free-photo search (Openverse)** was not reachable from the development sandbox; it is covered by tests with recorded responses.
- **Test coverage:** logic, API routes and editor flows are covered by Vitest tests. Drag and drop and resizing depend on real layout, which jsdom doesn't have, so they were verified in a browser rather than in unit tests.

## Tests

```bash
npm test
```

Vitest with React Testing Library. MSW mocks the app's AI routes and Sarvam (including a recorded Sarvam stream), and any unmocked network request fails the test run, so tests never call the real Sarvam or Openverse APIs.

```bash
npm run test:db
```

Database tests (`*.db.test.ts`, `vitest.db.config.mts`) run the API routes and data functions against a real PostgreSQL database, `ai_ppt_builder_test`, rebuilt from the migrations on every run. They cover accounts and sessions, deck saving and conflicts, attribution, AI run logging (including the best-effort path), retention and the database constraints; in Phase 2 also users' AI settings and keys, and evaluation runs (queue limits, cancelling, interrupted runs, a dashboard run end to end on the mock AI).

*Phase 2:* provider calls are mocked with MSW in each provider's wire format, with dummy keys from `.env.test` (so every "provider configured" path runs without a real key); unmocked requests still fail the run. `npm run eval` is not a test: it calls the real providers with the keys in `.env.local`.

Before each milestone was committed, `npm test`, `npm run test:db`, `npm run typecheck`, `npm run lint` and `npm run build` all passed. The app was also checked in a browser (Playwright): the hand-off smoke test, and an axe accessibility scan of the main screens in light and dark mode. See [`docs/phase-1/milestones/M7-completion.md`](docs/phase-1/milestones/M7-completion.md) (Phase 1) and [`docs/phase-2/milestones/P2-M7-completion.md`](docs/phase-2/milestones/P2-M7-completion.md) (Phase 2).

*Phase 3:* `npm test` also covers the document schema and its validation, paste from Word and Google Docs, page breaks, pagination, link rendering and the PDF renderer's blocking of requests outside the app (this one needs Chromium and is skipped without it). `npm run test:db` covers documents, images (limits, sniffing, sharing between users, retention), PDF exports (queue, rate limit, print tokens, expiry) and account deletion. The end-to-end tests run in a real browser against a running app:

```bash
npm run build && PDF_WORKER=inline npm start             # in one terminal
E2E_BASE_URL=http://localhost:3000 npm run test:e2e      # in another; E2E_BROWSERS=chromium,firefox,webkit for all three
```

They write and style a document, paste from Word (a real copy and paste), add tables, images and charts, check the page gaps and the 25-page limit, export a PDF (and check it has the editor's pages), open every screen of Phases 1–2, and scan the Phase 3 screens with axe in light and dark mode. `E2E_FIREFOX_PATH=/path/to/firefox` uses an installed Firefox (143+) instead of Playwright's.

**Safari:** the same flows run over WebDriver with `safaridriver` (Playwright can't drive Safari itself):

```bash
safaridriver --enable && safaridriver -p 4444 &                                           # on a Mac
WEBDRIVER_BROWSER=safari E2E_BASE_URL=http://localhost:3000 npm run test:e2e:webdriver   # against `npm run dev`
```

Production session cookies are `Secure`, which Safari refuses over plain-http `localhost`: test `npm run dev`, or a production build behind HTTPS. See [`docs/phase-3/milestones/P3-M6-M7-completion.md`](docs/phase-3/milestones/P3-M6-M7-completion.md).

## Documentation

Start at [`docs/README.md`](docs/README.md): what to read first, and the documents of **Phase 1** ([`docs/phase-1/`](docs/phase-1/README.md)), **Phase 2** ([`docs/phase-2/`](docs/phase-2/README.md)) and **Phase 3** ([`docs/phase-3/`](docs/phase-3/README.md)) kept separately, each with its plan, design, milestone reports and screenshots.
