# 01 — Competitor Analysis & UX Audit

Status: **reviewed** (its top UX bets were built in Phase 1) · [Docs index](../README.md) · *Phase 2 addendum (model choice and quality checks) in [§7](#7-phase-2-addendum-model-choice-and-quality-checks)*

> **Where this information comes from.** The environment this was written in had **no internet
> access**, so I couldn't run a live web review. The competitor findings come from product knowledge
> up to mid-2025. Feature sets in this category change every month, so every row marked **⚠ verify**
> should be checked on the live product before we make a decision based on it. I left out pricing
> numbers on purpose because they change too often to quote from memory. Before M0 closes (see
> [03-implementation-plan.md](03-implementation-plan.md)), we should spend about 2 hours on a
> hands-on check that walks through the same test prompt in the top 4 tools.

---

## 1. What we are comparing against

Our app is an **AI-first slide builder**: prompt → editable outline → slides streamed one by one →
refinement through chat (tool calls / targeted patches) or manual editing. Competitors fall into
four groups:

| Group | Products | Why they matter to us |
|---|---|---|
| **A. AI-native deck builders** | Gamma, Beautiful.ai, Pitch, Tome *(pivoted)*, Decktopus, Presentations.AI, Prezi AI | Same core loop; they set user expectations |
| **B. AI inside incumbent editors** | Microsoft Copilot in PowerPoint, Gemini in Google Slides, Canva (Magic Design / Magic Write) | Where most users already are; the "good enough" baseline |
| **C. Add-ons that generate into native formats** | Plus AI, SlidesAI, MagicSlides | Show that export and native-format output are often the real job |
| **D. Agentic "research → deck" tools** | Genspark AI Slides, Manus, Kimi slides ⚠ verify | Show the *execution steps* of the agent to the user, which is relevant to our DB/run-history work |

If we position this product as a **report builder** instead of a deck builder (see Decision D0 in
the plan), we also have to compare against Gamma *Docs*, Notion AI, Copilot in Word and ChatGPT Canvas.
§5 covers that briefly.

---

## 2. Competitor profiles (what to learn, not a feature dump)

### Gamma — the main reference product
- **Flow:** prompt / paste notes / import file → the user picks **card count, text density
  (brief / medium / detailed), tone, audience, language, image source (AI-generated, stock, none)**
  → **editable outline** (cards can be reordered) → **theme picked before generation** →
  cards stream in visually.
- **Refinement:** there's an AI-edit action on each card ("make this a table", "shorten",
  "add image"), global AI edits, and layout variations for a card.
- **Output:** PDF, PPTX, Google Slides; publish as a web page with view analytics ⚠ verify analytics tier.
- **Learn:** *Setting generation parameters before the outline* removes most follow-up chat.
  Quick actions scoped to a card are faster than a chat box for common edits.

### Beautiful.ai
- **"Smart Slides"**: layouts that re-flow automatically as content is added. The user can't break the design.
- DesignerBot generates a deck from a prompt, and team/brand controls (locked colors, fonts, logos) are included.
- **Learn:** Our layout-based model (columns + blocks, no free positioning) has the same philosophy.
  That's a **strength to lean into**, so we should add *layout suggestions* instead of free-form design.

### Pitch
- Collaboration first: live multiplayer, comments, slide status/assignees, and presentation analytics.
  Includes an AI deck generator with a style picker.
- **Learn:** After the first draft, the product's value moves to *review and sharing*. We have
  no share or present mode at all.

### Tome (pivoted away from general presentations, 2024–25 ⚠ verify timeline)
- It was an early leader in prompt → narrative deck, then pivoted to a vertical (sales) product.
- **Learn:** A plain "prompt → deck" is commoditised. To stand out, we need **quality of refinement,
  trust (no lost edits), grounding in the user's own data, and output formats people need**.

### Microsoft Copilot in PowerPoint
- Generates a presentation from a prompt **or from an existing document**. It can add slides,
  summarise and reorganise, and uses Designer for layout suggestions and the organisation's brand templates.
- **Learn:** "Create from my document" is the top enterprise use case. Corporate users need
  **PPTX that stays editable**.

### Gemini in Google Slides
- A side panel that generates slides or images and rewrites text, working inside the native editor.
- **Learn:** The side-panel chat pattern (like ours) is becoming the norm. What sets products apart
  is the **contextual actions on the selection**.

### Canva (Magic Design for presentations, Magic Write, Brand Kit)
- Prompt → a designed deck drawn from a huge template and asset library. Brand Kit applies logos,
  colours and fonts everywhere.
- **Learn:** Visual quality and assets set the bar. Users will compare our themes to Canva's.
  A **brand kit** (colours, fonts, logo) is the cheapest way to close part of that gap.

### Plus AI / SlidesAI (add-ons)
- They generate straight into Google Slides or PowerPoint. Plus AI can "remix" a slide into another
  layout and generate from a document.
- **Learn:** Many users just want a *good first draft in the tool they already use*. That makes
  **PPTX / Google Slides export a must-have feature**.

### Genspark AI Slides / Manus (agentic) ⚠ verify
- The agent visibly **plans, researches (web search), then builds**, and shows a step log the user
  can expand while it works.
- **Learn:** When the agent's execution steps are visible, long generations feel trustworthy.
  That matches the **execution-step database** in [02-execution-data-model.md](02-execution-data-model.md):
  the same records that support debugging can support a user-facing activity timeline.

---

## 3. Feature matrix

Legend: ✅ strong · 🟡 partial/basic · ❌ absent · ⚠ verify on live product

| Capability | **Our app (today)** | Gamma | Beautiful.ai | Copilot PPT | Google Slides + Gemini | Canva | Pitch | Plus AI |
|---|---|---|---|---|---|---|---|---|
| Prompt → deck | ✅ | ✅ | ✅ | ✅ | 🟡 ⚠ | ✅ | ✅ | ✅ |
| Generate from doc / pasted notes / URL | ❌ (2,000-char prompt only) | ✅ | 🟡 ⚠ | ✅ | 🟡 ⚠ | 🟡 ⚠ | 🟡 ⚠ | ✅ |
| Pre-generation controls (tone, audience, density, language, images) | 🟡 slide count only | ✅ | 🟡 | 🟡 | 🟡 | 🟡 | 🟡 | ✅ |
| Editable outline before generation | ✅ (form-based) | ✅ (cards + drag) | 🟡 ⚠ | 🟡 ⚠ | ❌ ⚠ | ❌ ⚠ | 🟡 ⚠ | ✅ |
| Slides stream in visibly | 🟡 (thumbnails fill, canvas stays on slide 1) | ✅ | 🟡 | 🟡 | 🟡 | 🟡 | 🟡 | 🟡 |
| Chat-based refinement with targeted edits | ✅ (tools + revision guard) | ✅ | 🟡 | ✅ | ✅ | 🟡 | 🟡 | 🟡 |
| Contextual AI quick actions on a slide/block | ❌ | ✅ | 🟡 | ✅ | ✅ | ✅ | 🟡 | ✅ (remix) |
| Review / accept-reject AI changes | 🟡 (undo as one step; skipped-edit notices) | 🟡 | ❌ | 🟡 | 🟡 | ❌ | ❌ | ❌ |
| Layout suggestions / auto-design | 🟡 (5 layouts, manual switch) | ✅ | ✅ | ✅ (Designer) | 🟡 | ✅ | 🟡 | ✅ |
| Brand kit / custom theme | ❌ (4 fixed themes) | ✅ | ✅ | ✅ | 🟡 | ✅ | ✅ | 🟡 |
| Charts from real data (paste CSV / sheet) | ❌ (illustrative numbers) | 🟡 ⚠ | 🟡 | 🟡 | 🟡 | 🟡 | 🟡 | 🟡 |
| Images | 🟡 stock (Openverse) | ✅ AI + stock | ✅ | ✅ | ✅ | ✅ | ✅ | 🟡 |
| Present mode | ❌ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | (native) |
| PPTX / Google Slides export | ❌ (print-PDF, PNG) | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ |
| Share link / view analytics | ❌ | ✅ | ✅ | (M365) | (Drive) | ✅ | ✅ | (native) |
| Cloud sync / multi-device | ❌ (localStorage) | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ |
| Version history | 🟡 (session undo only) | ✅ | 🟡 | ✅ | ✅ | ✅ | ✅ | (native) |
| Visible agent steps / run history | 🟡 (phase label only) | 🟡 | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ |
| Manual edits never overwritten by AI | ✅ **(differentiator)** | 🟡 ⚠ | n/a | 🟡 ⚠ | 🟡 ⚠ | n/a | n/a | n/a |
| Keyboard / screen-reader support in editor | ✅ **(differentiator)** | 🟡 ⚠ | 🟡 ⚠ | ✅ | ✅ | 🟡 | 🟡 | (native) |

### Where we already win
1. **Trustworthy AI edits.** Revision-checked operations mean the AI never overwrites something the
   user is editing, and an AI turn undoes as one step. Few competitors make this promise
   explicitly, so we should **show it in the UI** (see UX-7).
2. **Structured, layout-safe content.** The same zod limits apply to AI and manual edits, so slides
   don't break visually.
3. **Accessibility.** dnd-kit keyboard dragging, labelled controls and a sensible focus order.

### Gaps users will notice first (most to least visible)
1. No **present mode**, no **PPTX export**, no **share link**.
2. **Getting started takes too many steps** (dashboard → blank deck → prompt).
3. **Too few inputs for generation** (no document or notes input, no tone/audience/density settings).
4. **No contextual AI actions**, so every edit goes through the chat box.
5. **Local-only storage.** Work is lost if site data is cleared, and there's no cross-device access.

---

## 4. UX audit of the current app (heuristic review against the code)

Each finding points to the code that causes it, so it can be checked.

| # | Finding | Evidence in code | Severity | Proposed fix |
|---|---|---|---|---|
| UX-1 | **"New presentation" creates an empty deck first**, and the prompt only appears inside the editor. Starting with AI takes three steps, and abandoned attempts leave "Untitled presentation" decks on the dashboard. | `DeckDashboard.createPresentation()` → `createDeck()` then navigates; `DeckEditor` shows `DeckGenerator` only when `slides.length === 0` | High | A **"Create with AI" prompt on the dashboard** (like Gamma's start page). Create the deck only when the outline is approved, or delete it automatically if it stays empty. |
| UX-2 | **AI generation only works on an empty deck.** You can't "add 3 slides about X from an outline" to an existing deck, even though the API supports `afterSlideId`. | `isPlanning` in `DeckEditor.tsx`; `generateRequestSchema.afterSlideId` | Medium | Add an "Add slides with AI" entry in `AddSlideMenu` that opens the outline flow anchored after the selected slide. |
| UX-3 | **Only one generation setting (slide count).** There's no tone, audience, text density, language or image preference, so users have to fix these afterwards in chat. | `PromptForm.tsx`, `outlineRequestSchema` | High | Add an optional "Advanced" row: audience, tone, density, language, image source. Pass these into the outline and slide prompts and store them on the run (see 02). |
| UX-4 | **No way to bring your own content** (paste notes, upload .docx/.pdf/.md, URL). The prompt limit is 2,000 characters. | `GENERATION_LIMITS.prompt = 2000` | High | A "Source material" input with paste first, file upload second, and a server-side summary step before the outline. |
| UX-5 | **While slides stream in, the canvas stays on slide 1**, so most of the "watch it build" effect is lost. | `selectedSlideId` isn't updated from `slide_progress` events | Medium | Follow the newest slide (with a "Follow" toggle), or show a **grid overview** during generation with skeleton placeholders for slides still pending. |
| UX-6 | **The outline review is a long form** (title, layout select, visual select, key-points textarea per slide) with up/down buttons. The rest of the app supports drag, but this screen doesn't. | `OutlineReview.tsx` | Medium | A compact card view: title inline, layout and visual as icon toggles, key points as a chip list. Add dnd-kit reorder (already a dependency) and a "Regenerate outline" option with feedback ("more technical", "fewer slides"). |
| UX-7 | **AI changes apply silently.** The chat shows a text reply, but there's no per-slide indication of *what* changed, and no per-change revert. | `use-chat.ts` applies operations straight to the store; the history groups them as one undo step | High | Show a **change summary card** in the chat ("Updated slide 3 · Added slide 5"), with a link to each slide, a ✨ marker on changed thumbnails, and a "Revert this change" button (driven by the history group id). Offer **preview-before-apply** as an option for big edits (Decision D6). |
| UX-8 | **Every AI edit has to be typed into the chat**, including common ones ("shorten", "make it a table", "add a chart"). | `ChatPanel.tsx` example prompts only | High | **Contextual quick actions** on the canvas toolbar and slide menu: Shorten · Expand · Rewrite tone · Turn into table/chart · Regenerate slide · Suggest layout. Each action sends a structured chat turn through the tools we already have. |
| UX-9 | **No present mode.** | No fullscreen or present code found in the repo | High | A fullscreen presenter with arrow keys, speaker notes on a second screen or below, and a slide counter. Reuses `SlideRenderer`. |
| UX-10 | **Export is limited to print-PDF and single-slide PNG.** | `ExportMenu.tsx`; README "No PPTX export" | High | PPTX export (e.g. `pptxgenjs`), mapping our block model to native text, tables and charts where possible. |
| UX-11 | **Data is stored only in the browser.** Clearing site data loses everything, and there's no cross-device access. Outline drafts live only in React state, so a reload loses them. | `services/localStorage/*`; `useGeneration` state | High | The backend DB in 02. Phase 1 persists runs and outlines; phase 2 persists decks. |
| UX-12 | **Long AI waits have only one status line.** Sarvam calls take about 3–20 s each, and the chat shows one phase label. | `PHASE_LABELS` in `ChatPanel.tsx` | Medium | A step timeline ("Reading deck → Updating slide 3 → Finding image → Writing reply"). Per-step events already exist in the stream, and the DB makes them available to replay later. |
| UX-13 | **Charts use made-up numbers** unless the prompt includes data. | README known issues; slide prompt rules | Medium | Paste a table/CSV into the chart editor or the chat. Show an "Illustrative data" badge on AI-invented charts until a user edits them. |
| UX-14 | **Themes are fixed** (4 options). There's no logo, brand colour or font. | `features/themes/utils/themes.ts` | Medium | A brand kit that derives a theme from 1–2 brand colours plus a font and a logo slot. Theme tokens are already data, so this is cheap to add. |
| UX-15 | **Failed or stopped generations can't be found after you leave the editor** (state lives in the hook). | `useGeneration` is `useState` only | Medium | With the runs table: a "Resume generation" banner on reopen, and run history per deck. |
| UX-16 | **No per-user cost or rate guard on a public URL** (the README calls this a risk). | `ImplementationPlan.md §17` | Medium (ops) | Per-owner quotas read from `ai_runs` (see 02 §7). |
| UX-17 | **The image cache is in memory on a serverless host**, so it's rarely reused across invocations, and Openverse's anonymous limit is 200 searches a day. | `completedSearches` Map in `openverse.ts` | Medium (reliability) | The `image_search_cache` table in 02. |

---

## 5. If this is a *report* builder rather than a *deck* builder

The brief said "report builder". The code is a **presentation** builder. If the product direction is
reports (long-form documents with sections, charts and tables), the main references change:

| Product | Pattern to learn |
|---|---|
| Gamma (Docs/Webpages mode) | The same outline → cards engine renders as a scrolling document. Our block schema (paragraph, bullets, table, chart, image) already fits that. |
| Notion AI | AI inside a block editor, with slash commands and selection actions |
| Microsoft Copilot in Word | "Draft from files", with grounded citations back to the source documents |
| ChatGPT Canvas / Claude Artifacts | A side-by-side document and chat, with inline targeted edits |

**Implication:** Our `Deck → Slide → Column → Block` model could support a `Report → Section → Block`
view with a second renderer and without changing the AI pipeline. That's a big product decision (D0),
so we should settle it before M1.

---

## 6. Top UX bets, ranked by impact per effort

| Rank | Bet | Addresses | Effort | Depends on DB? |
|---|---|---|---|---|
| 1 | "Create with AI" on the dashboard and no empty-deck clutter | UX-1 | S | No |
| 2 | Contextual AI quick actions | UX-8 | M | No |
| 3 | Change summary cards, changed-slide markers, per-change revert | UX-7 | M | No (better with DB) |
| 4 | Generation settings and source material | UX-3, UX-4 | M | Stores parameters on runs |
| 5 | Follow or grid view while streaming, skeleton slides | UX-5, UX-12 | S | No |
| 6 | Present mode | UX-9 | S–M | No |
| 7 | Execution DB, run history, resumable generation | UX-11, UX-12, UX-15, UX-16, UX-17 | L | **Yes** |
| 8 | PPTX export | UX-10 | M–L | No |
| 9 | Brand kit | UX-14 | M | Yes, if shared across devices |
| 10 | Real-data charts | UX-13 | M | No |

These bets are turned into milestones in [03-implementation-plan.md](03-implementation-plan.md).

---

## 7. Phase 2 addendum: model choice and quality checks

Added 2026-11-17 for the [Phase 2 plan](../phase-2/06-phase-2-plan.md). The same caveat applies: **no live web access**, so
every ⚠ row must be checked hands-on (in P2-M0) before a decision depends on it.

### 7.1 What the market does

| Pattern | Where it shows up | What we take from it |
|---|---|---|
| **Model choice with an automatic default** | General AI assistants and coding tools let users pick a model, usually with an automatic option that picks for them ⚠ verify which products and how it's labelled | **Auto (recommended)** is the default, and always says which model it picked. Choosing a model is one click, never required |
| **Deck builders mostly hide the text model** | Most AI deck builders in §3 don't let users pick the text model; some offer a choice of image style or image model ⚠ verify | Model choice is a **differentiator** for power users and for decks in Indian languages, but it must not add a step for everyone else: it's one chip in the composer |
| **Design and writing feedback** | Layout suggestions in incumbent editors (Designer in PowerPoint, §2), layouts that can't break (Beautiful.ai, §2), and writing assistants that point at specific sentences ⚠ verify current feature names | A **Quality tab** that lists **specific, fixable issues per slide** with *Fix with AI*, not just a grade |
| **Indian-language models** | Sarvam's own SDK describes `sarvam-105b` as tuned for Indian languages (checked in the `sarvamai` npm package, 2026-11-17) | An *Indian languages* tag and a language hint, backed by quality case QC-10 rather than by the vendor's claim |

### 7.2 New UX findings (code evidence, as in §4)

| # | Finding | Evidence in code | Severity | Proposed fix |
|---|---|---|---|---|
| UX-18 | **Users can't see or choose which AI model writes their deck**, and a provider outage or rate limit stops all AI features. | One hard-wired model and URL: `MODEL = "sarvam-105b"` and `SARVAM_CHAT_URL` in `services/ai/api/sarvam-client.ts`; no model in the UI or the run log | High | Provider-neutral client, model catalog, *Auto (recommended)* with fallback, model picker, model in Activity ([07](../phase-2/07-genai-stack-and-providers.md), mocks P2-01, P2-02, P2-04, P2-07) |
| UX-19 | **Nothing tells the user how good a finished deck is.** Validation checks that the AI's output has the right shape, not whether it fits the brief, repeats itself or invents numbers. | `requestToolInput` + `checkAgainstOutline` validate structure only; no code scores a deck | Medium | Quality analyser (rules + AI review) with a Quality tab and *Fix with AI* ([08](../phase-2/08-evaluation-pipeline.md), mock P2-03) |
| UX-20 | **Prompt and model changes can't be compared.** Whether a change made slides better is judged by eye on a few examples. | Tests use recorded and mock responses (`testing/recordings/`, `services/ai/mock/`), which check parsing and flow, not output quality | Medium (engineering) | Evaluation pipeline with 14 numbered quality cases, tiers and a scorecard ([08](../phase-2/08-evaluation-pipeline.md), mocks P2-05, P2-06) |
