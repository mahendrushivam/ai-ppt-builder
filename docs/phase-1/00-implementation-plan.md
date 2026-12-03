# AI Presentation Builder — Implementation Plan & Architecture

Status: approved · Date: 2026-09-13 · LLM: Sarvam `sarvam-105b`

> **Phase 2 update (built on branch `phase-2`, see the [Phase 2 guide](../phase-2/README.md)).** The app supports **Sarvam, Groq and Gemini**
> with a user-chosen model (a model chooser, and provider settings per user), and an **evaluation pipeline** with 21
> quality cases and a dashboard that shows which model does best. (*Auto* routing and the in-editor quality analyser
> are designed and in the backlog.) The core principle below is unchanged: the AI still only produces
> `DeckOperation`s. Only the client under the agents changed (`sarvam-client.ts` became a provider-neutral client
> with one profile per provider). See
> [`phase-2/06-phase-2-plan.md`](../phase-2/06-phase-2-plan.md) (the time-boxed build, under 5 hours; the
> full proposal is kept as [`old-Plan.md`](../phase-2/old-Plan.md)),
> [`07-genai-stack-and-providers.md`](../phase-2/07-genai-stack-and-providers.md) (stack and providers) and
> [`08-evaluation-pipeline.md`](../phase-2/08-evaluation-pipeline.md) (quality analyser and eval cases).

---

## Final scope decisions (take precedence over the sections below)

- **Central design:** `DeckOperation → applyOperation → Deck` for every meaningful deck change.
- **Keep it practical:** no factories, repositories, adapters, managers, providers, wrapper components or one-function-per-file utilities.
- **P0:** multi-deck support · theme system · Deck/Slide/Block schema · DeckOperation system · editor · AI chat/refinement · Sarvam tool calling · streaming · localStorage persistence.
- **P1:** outline → review → slide generation · tables · charts · images · print/PDF · tests · deployment · README.
- **P2 (only once P0 + P1 are stable):** undo/redo · PPTX export · advanced context compaction · auth · collaboration · backend persistence.
- **Multi-deck:** create, switch, rename, delete; all decks persisted in localStorage; deck management kept separate from slide editing.
- **Themes:** 3–4 predefined, typed, data-driven themes (`features/deck/themes.ts` is the single source of tokens); `themeId` stored on each deck; no theme builder.
- **Generation:** sequential per-slide generation first; concurrency only if clearly worth it.
- **AI statuses:** never show raw model reasoning; show "Generating…", "Updating slides…", "Adding image…", "Applying changes…", "Done".
- **Editor:** `SlideRenderer` stays pure/read-only; editing controls wrap it.
- **Stack:** Next.js App Router, React, strict TypeScript, Zod, Zustand, Vitest, React Testing Library, MSW, npm. Other dependencies (drag-and-drop, charts) are decided in the phase that needs them.
- **Delivery:** in phases, each stopping for approval. Phase 1 = domain foundation (schemas, themes, operations, materialization, AI context serialization, tests).

---

## Ground rules — the `.claude` rule system (set up before any code)

The first commit of real work was not a feature: it was a set of rules checked into the
repository at `.claude/`. The brief was going to be built largely through an AI coding agent
across many sessions, and an agent has no memory between them. Anything not written down is
re-decided — differently — every time. So the conventions were written first and the code was
written against them.

`.claude/CLAUDE.md` is deliberately thin (20 lines). It holds no conventions of its own; it is a
router that tells the agent to read the relevant rule files, apply only those, and prefer an
existing project pattern when it is more specific than a generic rule. The substance lives in six
focused files:

| Rule file | Covers |
|---|---|
| `architecture.md` | layer responsibilities, feature folders, where external-system code lives |
| `coding-standards.md` | strict TypeScript, no `any`, no non-null assertions, discriminated unions, error handling |
| `nextjs-react.md` | App Router, Server Components by default, the client/server boundary, hooks discipline |
| `ai-presentation.md` | AI output as untrusted data, the seven-step pipeline, streaming, validation, security |
| `testing.md` | Vitest + RTL + MSW, `test()` over `it()`, behaviour over implementation details |
| `ui.md` | UX states, accessibility, reuse of design tokens and primitives |

**Why six files instead of one.** Only the rules relevant to the task get loaded, so context stays
spent on the problem rather than on conventions that don't apply. A schema change reads
`architecture.md` and `coding-standards.md`; it never pays for the UI rules.

**They are the spec, not suggestions.** The rules are the fixed point the rest of this document is
written against — §2 derives its pipeline separation from `ai-presentation.md`, §11 derives the
folder structure from `architecture.md`, and §16 justifies the test stack from `testing.md`. When
a rule and a convenient shortcut disagree, the rule wins; that is the whole point of writing them
down before there was any code to rationalise.

**They are versioned with the code.** Because `.claude/` is committed, every session and every
contributor gets the same constraints, and changing a convention is a reviewable diff rather than
a private preference.

---

## 0. Verified facts (spikes run before planning)

These were checked against the real services, not assumed from docs.

| Area | Finding | Design consequence |
|---|---|---|
| Sarvam tool calling | One request ("make slide 1 concise + add a pricing slide before the conclusion") returned **2 parallel tool calls** with correct arguments, `finish_reason: "tool_calls"`, ~8s | Agent loop with OpenAI-style `tools` is viable |
| Sarvam reasoning | Reasoning is on by default; a trivial edit used **~600–1000 completion tokens** of reasoning, `content` was empty | Budget `max_tokens` for reasoning; keep each call's output small |
| Sarvam streaming + tools | Streams `delta.reasoning_content` first, then OpenAI-style `delta.tool_calls` fragments (`index`, `id`+`name` on first chunk, `arguments` string fragments), then `finish_reason`, then `data: [DONE]` | Server can emit each slide as soon as its tool call completes |
| Sarvam limits | 128K context; max output 4096 tokens (Starter); 40 req/min on `sarvam-105b`; `stream_options`/`max_completion_tokens` unsupported | One slide per generation call; retry with backoff on 429/503 |
| Sarvam forced tool calls (checked 2026-09-14) | `tool_choice` naming a tool, and `"required"`, both returned the forced call with valid arguments in ~2–3s with reasoning off. With low reasoning the same outline request spent all 4096 output tokens reasoning (21s) and never called the tool | Generation calls force their tool with reasoning off |
| Images | Openverse `GET /v1/images/?q=` works **without a key**; returns `url`, `thumbnail`, `license`, `creator`, `attribution`. Checked again 2026-09-14: all image URLs https, ~1.6–2.1s per search, anonymous limits 20/min and 200/day, and `license_type=commercial` drops non-commercial licenses | Model supplies an image *query*, server resolves it to a real URL with a commercial-and-modification license filter and a per-query cache |
| Hosting | Vercel Hobby: 300s max function duration (includes streamed response), 4.5MB body limit | Generation must finish < 300s; set `maxDuration` |
| Next 16 | Route Handlers use Web `Request`/`Response`; POST handlers never cached; `maxDuration` route segment config exists | Streaming route handlers, no caching config needed |

---

## 1. Scope & priorities

**P0 — core loop (must work end-to-end first)**
- Slide schema + validation
- Deck operations (the diff model) shared by manual edits and AI edits
- Editor: render, edit text, add, delete, reorder
- Chat refinement via Sarvam tool calls with targeted patches
- Streaming updates to the UI
- localStorage persistence

**P1 — remaining must-haves**
- Two-phase generation (outline → slides), slides appearing one by one
- Rich content: tables, charts, images
- Export: clean print-to-PDF view
- Deployed on Vercel + README

**P2 — nice-to-haves (in cut order: last listed is cut first)**
1. Unified undo/redo (AI + manual)
2. Context window management (compact deck serialization + rolling chat summary)
3. Themes
4. PPTX export
5. Multi-deck dashboard

---

## 2. Architecture overview

### Core principle

> **Everything that changes a deck is a `DeckOperation`, applied by one pure function.**
> Manual edits, AI tool calls, undo/redo and tests all go through `applyOperation(deck, op)`.

This is what makes diff-based editing, coexistence of manual + AI edits, and unified history possible. The AI never returns "a deck"; it returns operations.

### Layered architecture

Responsibilities are split by *kind of work*, not by screen. Each layer may only depend on layers
below it, which is what keeps the domain testable without React and the renderer reusable outside
the editor.

| Layer | Responsibility | May depend on | Example |
|---|---|---|---|
| Domain | the schema, `DeckOperation`, `applyOperation` — no React, no Zustand, no browser APIs | nothing | `features/deck/` |
| Types | domain contracts shared across layers | domain | `features/*/types.ts` |
| Utilities | pure transformations and validation | domain, types | `features/ai/utils/`, `features/editor/utils/` |
| Services | everything that talks to an external system, grouped by system rather than by feature | domain, utils | `services/ai/`, `services/images/`, `services/localStorage/`, `services/indexedDb/` |
| Hooks | reusable client behaviour and state wiring | services, utils | `use-chat`, `use-generation`, `use-deck-history` |
| Components | rendering and user interaction only | hooks, design system | `features/editor/`, `features/ai/components/` |
| Design system | shared, feature-agnostic primitives and charts | nothing app-specific | `design-system/` |

Consequences worth stating explicitly, because they drove later decisions:

- **The domain layer has no framework.** `features/deck/` imports neither React nor Next.js, so the
  same `applyOperation` runs in the browser store, in the server's working copy during a chat turn,
  and directly in unit tests. One implementation, three callers, no mocks.
- **External systems are a folder, not a pattern.** No repositories, adapters or providers — a
  service is just the module that owns one external system. `server-only` marks the ones that must
  never reach the browser (the Sarvam client, the agents, the tool definitions, Openverse, env).
- **Rendering is pure.** `SlideRenderer` is read-only and takes a slide plus a theme. Editing
  controls, drop targets and resize handles are layers *over* it, which is why the canvas,
  thumbnails, print view and PNG export cannot drift apart.
- **State is separated by lifetime.** Persisted deck data (localStorage), temporary generation state
  (the chat/generation hooks) and editor/UI state (selection, drag preview) are distinct, so an
  in-flight AI request can never corrupt saved slides.
- **Client components are the exception.** Everything is a Server Component until interactivity
  forces otherwise; `"use client"` appears in 7 modules, and a page is never converted wholesale
  because one child needs an event handler.

### System diagram

```mermaid
flowchart LR
  subgraph Browser
    UI[Editor UI<br/>slide list · canvas · toolbar]
    Chat[Chat panel<br/>messages · status · stop/retry]
    Store[(Deck store<br/>source of truth + history)]
    LS[(localStorage)]
    AIClient[AI API service<br/>fetch + NDJSON reader]
  end

  subgraph Shared["Shared domain (isomorphic, no React)"]
    Schema[Zod schemas<br/>Deck · Slide · Block]
    Ops[DeckOperation +<br/>applyOperation]
  end

  subgraph Server["Next.js Route Handlers (server-only)"]
    Routes[/api/ai/outline<br/>/api/ai/generate<br/>/api/ai/chat/]
    Agent[Agent orchestrator<br/>tool loop · guardrails]
    Tools[Tool registry<br/>zod → JSON schema]
    Sarvam[Sarvam client<br/>SSE parse · retry]
    Images[Image resolver<br/>Openverse]
  end

  UI -- manual ops --> Store
  Chat --> AIClient
  AIClient -- deck snapshot + message --> Routes
  Routes --> Agent --> Sarvam
  Agent --> Tools
  Agent --> Images
  Agent -- validated ops (NDJSON stream) --> AIClient
  AIClient -- AI ops --> Store
  Store <--> LS
  Store -. uses .-> Ops
  Agent -. uses .-> Ops
  Ops -. uses .-> Schema
```

### Pipeline separation (per `.claude/rules/ai-presentation.md`)

| Step | Where |
|---|---|
| 1. User input | `ChatPanel`, `PromptForm`, `OutlineReview` (validated with zod before send) |
| 2. Orchestration | `features/ai/services/agent.ts`, `generate-slides.ts` (server) |
| 3. Streaming / response handling | `sarvam-client.ts` (upstream SSE) · `ai-api.ts` (downstream NDJSON) |
| 4. Parsing | `tool-call-accumulator.ts` (assemble argument fragments → JSON) |
| 5. Validation | zod tool-input schemas → `materializeSlide` → `applyOperation` checks |
| 6. State update | deck store `apply()` with revision/conflict checks |
| 7. Rendering | `SlideRenderer` (pure, knows nothing about AI) |

### Why the server is stateless

The client owns the deck (localStorage is allowed by the brief). Each AI request sends a **deck snapshot**. The server keeps a *working copy* during the request so the model sees the results of its own earlier tool calls in multi-round loops, and streams the resulting operations back. No database, no session storage, nothing to sync.

---

## 3. Slide schema

Internal types (inferred from zod schemas in `features/deck/schema.ts`):

```ts
type SlideLayout = "title" | "section" | "content" | "two-column" | "comparison";

type Deck = {
  id: string;
  title: string;
  themeId: ThemeId;
  slides: Slide[];
  updatedAt: string;
};

type Slide = {
  id: string;            // generated by our code, never by the model
  revision: number;      // incremented on every applied change; used for conflict detection
  layout: SlideLayout;
  title: string;
  subtitle: string | null;
  columns: Column[];     // title/section: 0 · content: 1 · two-column/comparison: 2
  notes: string;         // speaker notes
  hints: LayoutHints;
};

type Column = {
  id: string;
  heading: string | null;  // used by "comparison" (e.g. "Before" / "After")
  blocks: Block[];
};

type LayoutHints = {
  align: "left" | "center";
  columnRatio: "1:1" | "2:1" | "1:2";
};

type Block =
  | { id: string; type: "bullets"; items: { id: string; text: string; level: 0 | 1 }[] }
  | { id: string; type: "paragraph"; text: string }
  | { id: string; type: "table"; header: string[]; rows: string[][] }
  | { id: string; type: "chart"; chartType: "bar" | "line" | "pie"; title: string | null;
      categories: string[]; series: { name: string; values: number[] }[] }
  | { id: string; type: "image"; query: string; alt: string; image: ResolvedImage | null };

type ResolvedImage = { src: string; width: number; height: number; attribution: string; sourceUrl: string };
```

### Why this shape

- **Uniform `columns` array instead of a per-layout union.** Every slide has the same fields, so `update_slide` patches, the editor, and layout changes don't need layout-specific code paths. Layout-specific rules (column count) are enforced by validation.
- **Stable ids on slides, columns, blocks and bullet items.** Needed for React keys, targeted edits, and conflict detection.
- **Plain text only, no HTML/markdown in content.** Nothing to sanitize; React escapes everything.
- **Images are queries, not URLs.** The model can't hallucinate or inject URLs; the server resolves the query via Openverse and records attribution.

### Validation rules (beyond types)

| Rule | Example limit |
|---|---|
| Column count matches layout | `content` → exactly 1 |
| Text lengths | title ≤ 120, bullet ≤ 220, paragraph ≤ 800, notes ≤ 2000 chars |
| Collection sizes | ≤ 8 bullets, ≤ 4 blocks per column, table ≤ 6 cols × 8 rows |
| Table integrity | every row length === header length |
| Chart integrity | 1–12 categories, 1–4 series, every `values.length === categories.length`, all numbers finite, pie → exactly 1 series with non-negative values |
| Deck size | ≤ 30 slides |

### Model-facing input schemas

The model never sees or supplies `id`, `revision`, or `image`. Separate zod schemas (`SlideInput`, `BlockInput`) describe what the model may send; `materializeSlide(input)` assigns ids and defaults. Tool parameter JSON Schemas are **generated from these zod schemas** (`z.toJSONSchema`, Zod 4 — verify at install) so there is one source of truth.

---

## 4. Deck operations (the diff model)

```ts
type DeckOperation =
  | { type: "slide.add"; slide: Slide; afterSlideId: string | null }        // null = first
  | { type: "slide.update"; slideId: string; baseRevision: number; patch: SlidePatch }
  | { type: "slide.delete"; slideId: string; baseRevision: number }
  | { type: "slide.move"; slideId: string; afterSlideId: string | null }
  | { type: "slide.changeLayout"; slideId: string; baseRevision: number; layout: SlideLayout; columns: Column[] }
  | { type: "deck.rename"; title: string }
  | { type: "deck.setTheme"; themeId: ThemeId };

type SlidePatch = Partial<Pick<Slide, "title" | "subtitle" | "columns" | "notes" | "hints">>;

function applyOperation(deck: Deck, op: DeckOperation): OperationResult;
// OperationResult = { ok: true; deck: Deck } | { ok: false; reason: "not_found" | "conflict" | "invalid" }
```

- **Pure and immutable** — untouched slides keep object identity (cheap snapshots, minimal re-renders).
- **Anchors, not indexes** (`afterSlideId`) — a concurrent manual reorder can't make an AI insert land in the wrong spot. Missing anchor → append at end.
- **Targeted by construction** — `slide.update` only replaces the fields in `patch` on one slide. There is no "replace deck" operation available to the AI.

### Manual edits vs AI edits (conflict policy)

1. The AI request snapshot contains each slide's `revision`.
2. AI `update`/`delete`/`changeLayout` operations carry that as `baseRevision`.
3. Client applies an AI op only if the slide's current `revision === baseRevision`.
4. If the user edited that slide meanwhile, the op is **skipped, not merged**, and the chat shows: *"Skipped the change to slide 3 because you edited it while I was working. Retry?"*

Deterministic, never silently overwrites a user edit, easy to explain and test.

---

## 5. AI tools

| Tool | Parameters (model-facing) | Server behaviour |
|---|---|---|
| `add_slide` | `afterSlideId: string \| null`, `slide: SlideInput` | materialize ids → resolve images → `slide.add` |
| `update_slide` | `slideId`, any of `title`, `subtitle`, `columns`, `notes`, `hints` | validate → `slide.update` with snapshot revision |
| `delete_slide` | `slideId` | `slide.delete` |
| `reorder_slides` | `slideIds: string[]` (full new order) | validate it's a permutation → convert to minimal `slide.move` ops |
| `change_layout` | `slideId`, `layout`, optional `columns` | if `columns` omitted, deterministic conversion (split/merge columns) |
| `create_outline` | `deckTitle`, `slides: OutlineItem[]` | phase 1 only |

**Tool results are fed back to the model.** Success → short summary (`"Updated slide 3 (s_ab12)"`). Validation failure → the zod error message, so the model can correct itself in the next round. This is the "agentic" part: the model chooses tools, sees results, and can fix mistakes.

**Deck context given to the model** (compact, token-efficient): numbered slides with ids, layout, title, and a text summary of blocks. Users say "slide 3"; the model must answer with an id, so both are shown: `3. [s_ab12] content — "Pricing" — bullets: ...`.

---

## 6. Two-phase generation

> Assumption: "two-phase generation" (mentioned in the brief's must-haves but not defined) means **outline first, then slides**. This matches how Gamma works and directly addresses Sarvam's 4096-token output cap.

### Phase 1 — Outline (`POST /api/ai/outline`)

- Input: `{ prompt, slideCount? }`
- Model is asked to call `create_outline` → `{ deckTitle, slides: [{ title, layout, keyPoints[], visual: "none" | "image" | "chart" | "table" }] }`
- UI shows an **editable outline**: rename, reorder, remove, add items, then "Generate slides".
- Cheap (one call), and lets the user fix structure before spending tokens on content.

### Phase 2 — Slides (`POST /api/ai/generate`, streaming)

```mermaid
sequenceDiagram
  participant U as Browser
  participant R as /api/ai/generate
  participant S as Sarvam
  participant O as Openverse
  U->>R: outline + theme
  par concurrency = 2
    R->>S: add_slide for item 1 (full outline for coherence)
    R->>S: add_slide for item 2
  end
  S-->>R: tool call (item 2 finishes first)
  R->>O: resolve image query
  R-->>U: {"type":"operation", slide.add ...}
  S-->>R: tool call (item 1)
  R-->>U: {"type":"operation", slide.add ...}
  Note over R,U: ...continues for remaining items...
  R-->>U: {"type":"done"}
```

- **One Sarvam call per slide, sequential** (per final scope decisions; concurrency only if clearly beneficial), each given the full outline so slides stay coherent and don't repeat each other.
- Slides are placed by outline position; the UI shows placeholders ("Generating slide 4 of 8…") that fill in as slides arrive.
- **Per-slide failure isolation:** invalid output → one retry with the validation error → still invalid → `slide_failed` event with a Retry button for just that slide. Valid slides are kept.
- Estimated time: 8 slides × ~8–15s ÷ 2 ≈ 40–60s, well under Vercel's 300s.

**Why not one call for the whole deck:** it would exceed the 4096 output cap (reasoning included), give no per-slide progress, and one malformed slide would fail everything.

---

## 7. Chat refinement (agent loop)

`POST /api/ai/chat` — body: `{ deck, messages (recent window), summary?, selectedSlideId? }`

```
for round in 1..MAX_ROUNDS (4):
  stream Sarvam completion with tools, tool_choice "auto"
  while streaming:
    reasoning deltas  → emit status "Thinking…" (throttled; raw reasoning not shown)
    tool-call deltas  → accumulate by index
    call complete     → parse JSON → zod validate → applyOperation(workingDeck)
                        → emit {"type":"operation"} → record tool result
  if finish_reason == "tool_calls": append assistant msg + tool results, continue
  else: emit {"type":"message", text}, break
emit {"type":"done"}
```

**Guardrails:** `MAX_ROUNDS = 4`, max 20 operations per turn, `max_tokens` sized for reasoning + output, request body validated with zod (deck ≤ 30 slides, message ≤ 4000 chars), upstream 429/503 retried with exponential backoff (max 2 retries).

**Cancellation:** Stop button → `AbortController` → `request.signal` is passed to the upstream Sarvam `fetch`, so the model call is actually cancelled. Operations already applied stay (each is atomic and valid) and are reported as "Stopped after updating slides 2 and 3".

**Interrupted connection:** stream ends without `done` → chat shows "Connection lost. Changes received so far were kept." with Retry.

---

## 8. Stream protocol (server → browser)

Transport: **NDJSON over `fetch`** (`Content-Type: application/x-ndjson`), one JSON event per line.
Chosen over SSE/`EventSource` because requests are POST with a deck body (EventSource is GET-only), and one self-contained line per event is trivial to parse and test.

```ts
type AiStreamEvent =
  | { type: "status"; phase: "thinking" | "applying" | "resolving_images"; message: string }
  | { type: "outline"; outline: Outline }
  | { type: "slide_progress"; outlineIndex: number; status: "generating" | "done" | "failed"; error?: string }
  | { type: "operation"; operation: DeckOperation }
  | { type: "message"; text: string }
  | { type: "warning"; message: string }            // e.g. an invalid tool call was dropped
  | { type: "error"; code: AiErrorCode; message: string; retryable: boolean }
  | { type: "done" };
```

The client validates every event with zod too — the network is also an untrusted boundary.

---

## 9. Client state

Three kinds of state, kept separate (per rules):

| State | Lives in | Persisted |
|---|---|---|
| **Deck** (slides, theme, title) + history | `features/editor/store/deck-store.ts` | localStorage (debounced, validated on load) |
| **AI session** (chat messages, request status, generation progress, abort controller) | `features/ai/store/ai-session-store.ts` | chat messages only |
| **Editor UI** (selected slide, focused field, open menus) | component state | no |

**Store library: Zustand.** Needed so typing in one slide doesn't re-render every slide and the chat panel (selector-based subscriptions). A Context + `useReducer` would re-render all consumers on every keystroke.

**Loading persisted data:** parsed with the same zod schema; invalid/corrupt data → start with an empty deck and show a notice (never crash).

**Undo/redo (P2):** history of deck snapshots per transaction (cheap thanks to structural sharing). A transaction is one manual action (text typing coalesced per field focus) or one AI turn's operations. Keyboard: ⌘Z / ⇧⌘Z.

---

## 10. UI

```
┌───────────────────────────────────────────────────────────────────────────┐
│ Deck title          [Theme ▾]  [↶ ↷]                     [Export / Print] │
├────────────┬───────────────────────────────────────┬──────────────────────┤
│ Slide list │  Slide canvas (16:9, editable)        │  Chat                │
│  1 ▢       │                                       │  messages            │
│  2 ▢  ⋮    │   Title                               │  "Updated slide 3"   │
│  3 ▢       │   • bullet                            │  status: Thinking…   │
│  + Add     │   • bullet                            │  [Stop]              │
│            │   Speaker notes ▾                     │  [ message input ]   │
└────────────┴───────────────────────────────────────┴──────────────────────┘
```

- **Empty state:** prompt box with example prompts and slide count → outline review → generation progress.
- **Slide list:** drag to reorder + keyboard alternative (Move up/down in a menu), add, delete (with undo toast; destructive action is explicit).
- **Canvas:** inline editing via auto-sizing textareas styled as slide text (no rich-text editor; content is plain text by design). Tables editable cell by cell; charts edited via a small data grid.
- **`SlideRenderer`** is one pure component used by the canvas (editable), thumbnails (scaled, read-only), and print view.
- **Charts:** Recharts (SVG output prints cleanly).
- **Images:** plain `<img>` with attribution caption. `next/image` isn't used because Openverse images come from arbitrary hosts that can't be listed in `remotePatterns`.
- **Accessibility:** labelled controls, keyboard reorder, visible focus, status text (not color alone), `aria-live` region for generation progress.

---

## 11. Folder structure

```
app/
  layout.tsx
  page.tsx                          thin: renders <Workspace />
  decks/[deckId]/print/page.tsx     export view: print-to-PDF and slide PNGs
  api/ai/outline/route.ts
  api/ai/generate/route.ts          export const maxDuration = 300
  api/ai/chat/route.ts

Follows `.claude/rules/architecture.md`: `features/<feature>/{components,hooks,utils}/` + `types.ts`, with code that talks to external systems in the top-level `services/` folder.
Folders are only created when a phase needs them. The tree below shows the target shape.

features/
  deck/                             domain — no React, Zustand, Next.js or browser-only APIs
    types.ts                        Deck, Slide, Block, Column, DeckOperation, OperationResult
    utils/
      schema.ts                     all zod validation, incl. the operation schema
      operations.ts                 applyOperation (+ layout redistribution)
      create.ts                     createDeck, createBlankSlide, createColumn, createId

  themes/
    types.ts                        Theme, ThemeId
    utils/themes.ts                 theme tokens (single source of truth)
    components/                     ThemeSelector (Phase 2)

  decks/                            deck management (kept separate from slide editing)
    components/                     DeckList, CreateDeckButton, RenameDeckDialog
    hooks/                          useDecksStore (Zustand: all decks + active deck id)

  editor/
    components/                     Workspace, SlideList, SlideCanvas, SlideRenderer (pure),
                                    blocks/{Bullets,Paragraph,Table,Chart,Image}, Toolbar
    hooks/                          useDeckActions (dispatch DeckOperations)

  ai/
    types.ts                        SlideInput, SlidePatchInput, AiStreamEvent
    utils/
      slide-input.ts                model-facing schemas + materialize*   (Phase 1)
      deck-context.ts               serializeDeckForModel                  (Phase 1)
      tool-call-accumulator.ts      streamed tool-call fragments → complete calls
      stream-protocol.ts            AiStreamEvent schema + NDJSON line parsing
    hooks/                          useChat, useGeneration
    components/                     ChatPanel, PromptForm, OutlineReview, GenerationProgress

  export/
    components/PrintDeck.tsx        all slides at export size, print + per-slide PNG
    components/ExportMenu.tsx       editor menu: print view, selected slide as PNG
    utils/slide-export.ts           wait for images/charts, html-to-image capture, download

services/                           external systems, shared across features
  ai/
    agents/chat-agent.ts            server-only: chat tool loop + prompts
    agents/generate-slides.ts       server-only: outline + sequential per-slide generation (planned)
    tools/slide-tools.ts            server-only: tool definitions generated from zod
    api/sarvam-client.ts            server-only: fetch, retries with backoff, abort
    api/api.ts                      browser: POST + NDJSON stream reader
  images/openverse.ts               server-only: Openverse image resolver (planned)
  localStorage/
    decks.ts                        decks read/write + validation
    chat.ts                         chat history per deck

design-system/components/<name>/index.tsx   only genuinely shared primitives (button, field, notice, …)
theme/color-mode-menu/index.tsx     app light/dark/system switch (slide themes stay in features/themes)
lib/env.ts                          server env validation (SARVAM_API_KEY)
testing/                            vitest setup, MSW server + handlers, recorded Sarvam fixtures
```

Tests live next to the code they test (`*.test.ts(x)`).

---

## 12. Validation & error handling

| Boundary | Validated with | On failure |
|---|---|---|
| Request body → route handler | zod | 400 with message; UI shows error |
| Sarvam HTTP errors | status code | 429/503 → backoff retry; 401 → "API key invalid" (logged server-side, generic to user); other → `error` event, retryable |
| Tool-call arguments | `JSON.parse` + zod | error fed back to model as tool result (self-correction); dropped after retry → `warning` event |
| Unknown tool name / unknown slide id | tool registry / `applyOperation` | error fed back to model |
| Empty response (no tools, no text) | agent loop | `error` event "The AI returned nothing, try rephrasing", retryable |
| Truncated (`finish_reason: "length"`) | agent loop | partial tool call discarded (never applied), `warning` |
| Stream events → browser | zod | event ignored + logged; stream without `done` → interrupted state |
| AI op vs. edited slide | `baseRevision` | op skipped, user notified, retry offered |
| Persisted localStorage | zod | fresh deck + notice |
| Rendering a block | schema guarantees + per-block error boundary | "This block couldn't be displayed" instead of crashing the slide |

---

## 13. Security & cost control

- `SARVAM_API_KEY` read only in `lib/env.ts`, imported only by `server-only` modules; never `NEXT_PUBLIC_`.
- No HTML/markdown rendering of AI content; no execution of AI output.
- Image URLs come only from Openverse API responses (https), never from the model.
- Cost caps for the public deployment: slide count ≤ 12 per generation, deck ≤ 30 slides, `MAX_ROUNDS`, `max_tokens` per call, message length limit.

---

## 14. Testing strategy

Stack: Vitest, React Testing Library, user-event, MSW, jsdom. `test()` not `it()`.

| Area | Tests |
|---|---|
| Schema | valid decks; malformed AI outputs (missing fields, wrong column count, ragged tables, chart length mismatch, NaN, oversized text) |
| `applyOperation` | each op; anchors; not-found; revision conflict; untouched slides keep identity |
| `convert-layout` | content ↔ two-column ↔ comparison round trips |
| SSE parsing + tool-call accumulator | chunks split mid-line and mid-JSON; multiple parallel calls; `[DONE]`; truncated stream |
| Agent loop (MSW mocking Sarvam, using the recorded real stream format) | tool calls → ops; invalid args → error fed back → corrected; max rounds; abort |
| NDJSON client | partial lines across chunks; missing `done` → interrupted |
| Editor (RTL) | edit title/bullet; add, delete, reorder (keyboard); persistence reload |
| Chat flow (RTL + MSW) | message → streamed ops appear on slides; stop; error + retry; conflict skip notice |
| Generation flow | outline review → slides appear progressively; one failed slide shows retry, others kept |

---

## 15. Milestones (2-day budget)

### Day 1 — core loop, deployed

| # | Milestone | Done when | Est. |
|---|---|---|---|
| M0 | Setup: deps, Vitest + MSW, `lib/env.ts`, remove template page | `npm test` and `npm run lint` pass | 0.5h |
| M1 | Domain: schema, operations, materialize, convert-layout + tests | domain tests green | 2h |
| M2 | Editor with a seeded deck: renderer, text editing, add/delete/reorder, persistence | usable without AI | 3h |
| M3 | Sarvam client, accumulator, tools, chat agent loop, NDJSON protocol, ChatPanel | "make slide 2 more concise" updates only slide 2 live | 3h |
| — | Deploy to Vercel | public URL works | 0.5h |

### Day 2 — must-haves, then polish

| # | Milestone | Done when | Est. |
|---|---|---|---|
| M4 | Two-phase generation: outline + review UI + parallel slide stream + progress/stop/retry | prompt → outline → slides appear one by one | 3h |
| M5 | Rich content: table, chart, image (Openverse) blocks — render, edit, AI tools | AI can add a comparison table and a bar chart | 2h |
| M6 | Export: print-to-PDF view + slide PNG download | clean one-slide-per-page PDF from browser print; any slide saved as a 2× PNG | 1.5h |
| M7 | Direct manipulation: drag blocks within and between columns, resize the column split and block heights, undo/redo | see *M7 — Direct manipulation* below | 3–4h |
| M8 | P2 in order: context management → themes | as time allows | 1–2h |
| M9 | README (setup, architecture, decisions, known issues), final deploy, transcripts | deliverables complete | 1h |

**If behind schedule:** cut P2 items from the bottom of the list, never P0/P1. Document what was cut in the README.

### M6 — Export (decisions)

- **PDF:** `/decks/[deckId]/print` renders every slide at a fixed 1280×720 with `@page { size: 1280px 720px; margin: 0 }`, one slide per page. The browser's print dialog saves the PDF, so no PDF library is needed. Printing is enabled only after uploads are read, images load and charts measure themselves (10s cap).
- **PNG:** `html-to-image` draws a slide at 2×. The editor's Export menu draws the selected slide off screen at export size; the print view has a download button per slide. Openverse image hosts send `Access-Control-Allow-Origin: *`, so photos are copied directly; an image whose host doesn't is drawn as a transparent area rather than failing the export. Uploaded images are `blob:` URLs and always work.

### M7 — Direct manipulation (decisions)

Editing stays inside the layout system: slides keep their layouts, AI generation keeps working unchanged, and there is no free-form positioning.

- **Libraries:** `@dnd-kit/core` + `@dnd-kit/sortable` (classic API) for drag and drop, `react-resizable-panels` for resizing. `@dnd-kit/react` was considered: it is actively released but still 0.x; the classic packages are stable and work with React 19.
- **Drag and drop:**
  - *Slide list:* sortable thumbnails. Pointer drags start anywhere on a thumbnail (after 4px, so clicks still select); keyboard drags start from a grip handle. The move up/down buttons remain.
  - *Slide settings:* block cards are sortable within a column and across both columns. The block under the pointer wins over the column around it; dropping below a column's blocks appends.
  - *Canvas:* the floating toolbar has a "Move" handle. Starting a drag measures the drawn blocks and lays invisible drop regions over the gaps between them (one region per gap, meeting at block middles). Arrow keys step through the gaps in order during a keyboard drag. The renderer is not changed.
  - Screen reader announcements use slide and block names instead of ids.
- **Resizing:** an editor-only overlay of `react-resizable-panels` groups laid over the canvas, because the library needs its own flex container and the renderer (shared with thumbnails, print and PNG export) uses CSS grid. Only the separators take pointer events; they are focusable and resize with arrow keys.
  - *Column split:* `hints.columnSplit`, the first column's width in percent (25–75). It replaces the three `columnRatio` presets; drags snap to ⅓, ½ and ⅔ within 2 points. The Column widths select keeps the presets as a non-drag alternative.
  - *Block heights:* optional `size` on each block, its share of the column height in percent (min 10). The renderer only uses heights when every block in a column has one; otherwise blocks take their content height, as before. "Reset block heights" in slide settings removes them.
  - While dragging, the canvas previews the sizes; the preview belongs to the slide revision it was made on, so any saved change replaces it.
- **Storage:** decks are saved as version 2. Version 1 decks are migrated on load (`1:1` → 50, `2:1` → 66.67, `1:2` → 33.33).
- **Operations:** `block.move` (block id → target column id and index counted without the block) and `slide.resize` (column split and/or heights for every block of a column; `null` clears a height), with the same revision checks as other operations. The AI context shows `columnSplit` and block heights, and the model's block input accepts `size`, so AI rewrites can keep manual sizing.
- **Undo/redo:** a per-deck history in the editor (not persisted), up to 50 steps, with ↶ ↷ header buttons and Cmd/Ctrl+Z, Shift+Cmd/Ctrl+Z (not while a text field has focus). Every deck change is recorded from the store as before/after snapshots:
  - quick edits to the same fields (typing) merge into one step while they keep coming (1s);
  - every change of one AI chat turn, or one generation run including its deck rename, is one step;
  - undo and redo only put back slides that still look as the step left them; slides changed since (for example by an AI edit) are kept, with a message. Restored slides get a new revision, so stale AI edits are still rejected.
- **Tests:** operation tests for moves, resizes and the migration; history tests (grouping, limits, conflicts, add/delete); drop, drop-slot and resize value tests; an editor test for undo/redo buttons and shortcuts. Pointer and keyboard drags and resizes are checked in headless Chrome, since jsdom has no layout.

---

## 16. Dependencies to add

| Package | Why | Alternative considered |
|---|---|---|
| `zod` (v4) | schemas, validation, tool JSON Schema generation | hand-written validators — duplicated logic |
| `zustand` | selector-based store to avoid re-rendering every slide on keystroke | Context + useReducer — re-renders all consumers |
| `@dnd-kit/core`, `@dnd-kit/sortable`, `@dnd-kit/utilities` | accessible drag-and-drop reorder (keyboard support built in) | native HTML5 DnD — poor keyboard/a11y; `@dnd-kit/react` — still 0.x; Pragmatic drag and drop — no keyboard dragging |
| `react-resizable-panels` | accessible resize handles (keyboard, ARIA separator) for the column split and block heights | hand-written handles; `react-rnd` — free-form pixel boxes, no keyboard support |
| `recharts` | bar/line/pie charts as SVG | hand-rolled SVG — axes/labels/legend take real time |
| `server-only` | build-time guard against importing server modules in client code | convention only |
| dev: `vitest`, `@vitejs/plugin-react`, `jsdom`, `@testing-library/react`, `@testing-library/user-event`, `@testing-library/jest-dom`, `msw` | testing stack from `.claude/rules/testing.md` | — |

No Sarvam SDK: the HTTP API is small, and a thin typed client keeps the tool loop fully visible and explainable. React 19 compatibility of each package is checked at install time.

*Phase 2:* the same reasoning applies to Groq and Gemini. All three offer OpenAI-compatible chat completions, so the
thin client gains provider profiles instead of three SDKs; the Vercel AI SDK is the documented alternative, with
switch triggers ([07 §3](../phase-2/07-genai-stack-and-providers.md#3-the-agentic-flow-tech-stack-compared)).
The eval runner reuses Vitest. No new runtime dependency is planned.

---

## 17. Risks

| Risk | Mitigation |
|---|---|
| Model ignores schema / produces invalid args | zod validation + error fed back + one retry + graceful skip |
| Reasoning consumes the output budget | size `max_tokens` per call; test `reasoning_effort: "low"` vs default in M3 |
| Forcing a specific tool via `tool_choice` unverified on Sarvam | verify in M3; fallback: `auto` + prompt + validation (reject non-matching calls) |
| ~8–15s latency per call | streaming status, per-slide progress, concurrency 2 in generation |
| Public URL drains API credit | request caps (§13) |
| Openverse image relevance varies | user can change the image query or remove the image; missing image never breaks a slide |
| Vercel 300s limit | per-slide calls with concurrency; cap slide count |
| Single AI provider (rate limits, outages) | *Phase 2:* Groq and Gemini alongside Sarvam, with Auto falling back to another provider ([07 §5.3](../phase-2/07-genai-stack-and-providers.md#53-fallback-decision-d19)) |
| AI quality is judged by eye, per change | *Phase 2:* a quality analyser and 14 evaluation cases run on every candidate model before a prompt or model changes ([08](../phase-2/08-evaluation-pipeline.md)) |

---

## 18. Open decisions (need confirmation)

1. **Two-phase = outline review step, then slide generation.** (Assumption, §6.)
2. **Dependencies in §16.** Especially Zustand, dnd-kit, Recharts.
3. **Single deck for P0/P1**, multi-deck dashboard only if time allows.
4. **Export = print-to-PDF** for P1; PPTX only as P2.
