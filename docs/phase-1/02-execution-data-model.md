# 02 — Backend Database for Execution Steps & Schema Responses

Status: **reviewed; built in a simplified form** (Phase 1 M1 and M5: `ai_runs`, `ai_steps`, see [04 §1](04-phase-1-plan.md#1-decisions-recorded-from-the-review)) · §10: Phase 2 additions as built · [Docs index](../README.md)
> **Phase 1 update:** after review, Phase 1 stores AI step data as **JSON dumps with a 7-day expiry** and validates every read (see [04 §1](04-phase-1-plan.md#effect-on-the-earlier-database-design-02)). The normalised design below stays as the later target.
> **Phase 2 update (2026-11-17):** the multi-provider, quality and evaluation tables are proposed in [§10](#10-phase-2-additions-multi-provider-and-evaluation). They extend the **built** Phase 1 schema (`drizzle/0000–0003`), not the normalised design, and are tested on PostgreSQL 16 in [`sql/phase-2/`](../phase-2/sql/).

DDL: [`sql/001_execution_schema.sql`](sql/001_execution_schema.sql) (PostgreSQL 16, **tested**: see §9)

---

## 1. What we are storing, in this codebase's terms

Today the server keeps no state. Each AI request runs an agent, streams NDJSON events to the browser
and forgets everything. When something goes wrong ("why did slide 3 fail?", "why did the AI skip
my edit?") we only have `console.error`. The UX features we want (run history, resuming
generation, a step timeline, per-change revert, quotas) all need the same missing piece:
**a durable record of every execution step and of the structured responses the model returned
at each step.**

| Term | Meaning here | Where it lives in code today |
|---|---|---|
| **Run** | One user-started AI request: an outline draft, a generation (or retry/resume) run, or a chat turn | `app/api/ai/{outline,generate,chat}/route.ts` |
| **Step** | One unit of work inside a run: drafting the outline, generating outline item *n*, a chat round, one tool call, one image lookup | loops in `slide-generator.ts`, `chat-agent.ts`; `resolveColumnImages` |
| **Model call** | One HTTP request to Sarvam. A forced tool step makes **≤ 2** (initial + correction); a chat round makes 1 | `streamCompletion` ← `requestToolInput` / `runRounds` |
| **Schema response** (step output) | The tool-call arguments the model produced, stored **raw** (exact string), **parsed** (zod output), with the **validation verdict**, the **materialized** domain object and the **`DeckOperation`** it became | `checkInput`, `executeToolCall`, `materializeSlide` |
| **Outcome** | What happened to the operation: emitted by the server, then **applied or skipped** by the browser (revision conflict) | `use-chat.ts → applyAiOperation`, `use-generation.ts` |

---

## 2. How the current pipeline maps onto rows

```
POST /api/ai/outline ─► ai_runs(kind=outline)
                          └─ ai_steps(outline_draft)
                               ├─ ai_model_calls(attempt 1) ─► ai_step_outputs(create_outline, rule_rejected: "must have exactly 4 slides")
                               └─ ai_model_calls(attempt 2, correction) ─► ai_step_outputs(valid, is_final)
                        ─► outlines(v1, origin=ai_draft) + outline_items
User edits outline ─────► outlines(v2, origin=user_edit, parent=v1)   ← same item_key per item ⇒ diffable
POST /api/ai/generate ─► ai_runs(kind=generate, outline_id=v2)
                          ├─ ai_steps(slide_generate, outline_index=0) ─► model_call ─► output(valid → slide.add emitted)
                          ├─ ai_steps(slide_generate, outline_index=1)
                          │    └─ ai_steps(image_resolve, detail={query, cacheHit})
                          └─ ai_steps(slide_generate, outline_index=2, failed) ─► 2 calls ─► 2 outputs (schema_invalid, rule_rejected)
Retry slide 3 ───────────► ai_runs(kind=generate, trigger=retry, parent_run_id=…)
POST /api/ai/chat ─────► ai_runs(kind=chat, deck_context_sha256, selected_slide_id)
                          ├─ ai_steps(chat_round, round=1) ─► model_call(reasoning=low)
                          │    ├─ ai_steps(tool_call) ─► output(update_slide, valid, emitted, client_outcome=skipped_conflict)
                          │    └─ ai_steps(tool_call) ─► output(update_slide, valid, emitted, client_outcome=applied)
                          └─ ai_steps(chat_round, round=2) ─► model_call(reasoning=off, finish=stop, reply_text)
Every NDJSON event ─────► ai_run_events(seq, type, payload)  (except message_delta — see D5)
```

Every failure branch in the current code has a matching `validation_status`:

| Code path | `validation_status` |
|---|---|
| `JSON.parse` fails (`checkInput`, `executeToolCall`) | `invalid_json` |
| zod `safeParse` fails | `schema_invalid` |
| Unknown tool name in chat | `unknown_tool` |
| `validate()` rejects: wrong slide count, layout ≠ outline, planned visual missing | `rule_rejected` |
| Slide id not in deck (`findSlide`) | `not_found` |
| Valid, but would change nothing (`needsCorrection: false`) | `no_change` |
| `applyOperation` refuses the result | `apply_rejected` |
| `MAX_OPERATIONS_PER_TURN` reached | `limit_reached` |
| Model call didn't return a tool call or was cut off (`finish_reason` null / `length`) | *no output row*; recorded on `ai_model_calls.finish_reason` |

---

## 3. Entity-relationship diagram

```mermaid
erDiagram
  owners ||--o{ decks : owns
  owners ||--o{ ai_runs : starts
  decks ||--o{ ai_runs : "has"
  decks ||--o{ outlines : "planned by"
  outlines ||--|{ outline_items : contains
  outlines ||--o{ ai_runs : "generated from (generate runs)"
  ai_runs ||--o{ outlines : "drafts (outline runs)"
  ai_runs ||--o{ ai_runs : "retry / resume (parent_run_id)"
  ai_runs ||--|{ ai_steps : "executes"
  ai_steps ||--o{ ai_steps : "children (tool_call, image_resolve)"
  ai_steps ||--o{ ai_model_calls : "calls model"
  ai_steps ||--o{ ai_step_outputs : "produces"
  ai_model_calls ||--o{ ai_step_outputs : "returned"
  schema_versions ||--o{ ai_step_outputs : "validated against"
  prompt_versions ||--o{ ai_model_calls : "prompted with"
  content_blobs ||--o{ ai_model_calls : "messages"
  content_blobs ||--o{ ai_runs : "deck context"
  ai_runs ||--o{ ai_run_events : "streamed"
  decks ||--o{ deck_operations : "op log (phase 2)"
  ai_step_outputs ||--o| deck_operations : "became"
  decks ||--o{ deck_snapshots : "versions (phase 2)"
  decks ||--o{ chat_messages : "conversation"
  decks ||--o{ chat_summaries : "context mgmt"
  ai_runs ||--o{ ai_feedback : "rated"
```

---

## 4. Tables

Tables are grouped by **when we need them**. The milestones in [03](03-implementation-plan.md)
adopt them in this order.

### Tier 1: the execution log (milestone M2, browser still owns the deck)

| Table | Purpose | Key columns / constraints |
|---|---|---|
| `owners` | Who started a run. In phase 1 this is an anonymous signed cookie (D2) | `kind ∈ {anonymous, user}` |
| `decks` | **Registry row only** in phase 1 (`storage_mode='client'`, `snapshot NULL`), so runs have a foreign key | id matches `createId("deck")` format: `^deck_[a-z0-9]{12}$` |
| `ai_runs` | One row per AI request | `kind`, `trigger` (user/retry/resume/quick_action/regenerate), `parent_run_id`, `status` (running → succeeded/partial/failed/cancelled/abandoned), `request` (body **without** the deck), `generation_settings`, `heartbeat_at`, roll-up counters. Checks: *running ⇔ no finished_at*; *generate ⇒ outline_id*; *failed ⇒ error_code* |
| `ai_steps` | Ordered tree of steps | `(run_id, seq)` unique; `parent_step_id` for tool_call/image_resolve (enforced); `round ≤ 4` (`MAX_ROUNDS`); `outline_index ≤ 11`; `detail jsonb` for kind-specific data |
| `ai_model_calls` | Each Sarvam request | `attempt`, `purpose` (initial/correction/repeat_after_cutoff), `tool_choice`, `reasoning_effort`, `http_attempts` (backoff retries), `finish_reason`, TTFB and latency, `prompt_version_id`, `messages_sha256` |
| **`ai_step_outputs`** | **The schema responses.** One row per tool call the model made | `raw_arguments` (exact), `parsed` (zod), `schema_name@schema_version` (FK to registry), `validation_status`, `validation_errors[]`, `feedback_to_model`, `materialized`, `operation`, `server_outcome`, `client_outcome`. **At most one `is_final` per step** (partial unique index). Consistency checks: valid ⇒ parsed and no errors; invalid_json/schema_invalid ⇒ no parsed; operation ⇔ emitted; client outcome ⇒ operation |
| `ai_run_events` | The NDJSON stream as sent, for replaying the activity timeline | `(run_id, seq)`, `type` mirrors `AiStreamEventType` |
| `outlines`, `outline_items` | Versioned outlines: AI draft v1, the user's edits v2… | `lineage_id + version` unique; **`item_key` stays the same across versions**, so we can measure what users change (UX-6) and link `slide_generate` steps to items even after reordering |
| `schema_versions` | Registry of every zod schema version whose output we store, with the generated JSON Schema | CI fails if the JSON Schema hash changes without a version bump (§6.2) |
| `prompt_versions` | Versioned system prompts (`outline.system@3`) | Lets us compare quality before and after prompt changes (Q5 per prompt version) |
| `content_blobs` | Content-addressed large text (system prompts, deck context, full message arrays) | `sha256` primary key, so the same deck context or prompt is stored once |
| `image_search_cache` | Replaces the per-instance in-memory `Map` in `openverse.ts`, which rarely hits on serverless | `expires_at`, `hit_count`; *found ⇔ result* |
| `ai_feedback` | 👍/👎 with a reason per run, step or slide | one rating per owner per run/step |

### Tier 2: server-owned decks (milestone M5, needs D1-B + D2 auth)

| Table | Purpose |
|---|---|
| `decks.snapshot` (+ `storage_mode='server'`) | The deck becomes authoritative on the server. A check enforces *server ⇒ snapshot present* |
| `deck_operations` | Append-only log of **every `DeckOperation`** (manual and AI) with `source`, `run_id`, `step_output_id`, `change_group_id`. This is the existing architecture persisted: `snapshot = fold(applyOperation, ops)`. AI ops must carry `run_id` (check) |
| `deck_snapshots` | Checkpoints for version history ("Restore to before AI: *make it formal*") |
| `chat_messages`, `chat_summaries` | Server-side chat history and rolling summaries (fixes the README's "AI loses track in long chats") |

### Views

- `ai_step_timeline`: steps joined to their final output. Powers the activity timeline UI (Q1).
- `owner_daily_usage`: per-owner daily counts. Powers quotas (Q3).

---

## 5. Write path: how the code records without slowing the stream

### 5.1 Where the hooks go (small, explicit, no new layers)

The existing code already injects `findImage` into the agents for testability. We do the same with an
optional **`log`** argument: a plain module `services/db/execution-log.ts` that exports plain
functions, not a repository class. That matches the repo's "no factories/repositories/managers"
rule (`docs/ImplementationPlan.md`).

| Hook point | Call |
|---|---|
| route handler, before `eventStreamResponse` | `startRun({ runId, kind, request, … })` (upserts `owners`, `decks` registry) |
| `eventStreamResponse.emit` | `recordEvent(runId, event)` (buffered) |
| `generateSlides` loop / `runRounds` loop | `startStep()` / `finishStep()`; bumps `heartbeat_at` |
| `streamCompletion` (via `requestToolInput` / `readRound`) | `recordModelCall()` with timings, finish reason, HTTP attempts |
| `checkInput` / `executeToolCall` result | `recordOutput()` with raw, parsed, verdict, operation |
| route `finally` | `finishRun(status, rollups)` using Next.js `after()` so the response isn't held |
| **new** `POST /api/runs/[runId]/outcomes` | browser reports applied/skipped per operation at the end of a run (D8) |

```ts
// Sketch only: requestToolInput gains an optional `log`, nothing else changes shape.
const call = await log?.modelCall(stepId, { attempt, purpose: attempt === 1 ? "initial" : "correction", toolChoice: tool.function.name, … });
const checked = checkInput(rawArguments, schema, validate);
await log?.output(stepId, call, { toolName, schema: SCHEMA_IDS.outline, raw: rawArguments, checked, final: checked.ok || attempt === MAX_ATTEMPTS });
```

### 5.2 Rules

1. **Logging never breaks a user request** (D7 recommendation). Writes are best-effort. On a DB
   error we `console.error`, increment a counter and carry on. The stream to the browser is the
   product; the log is secondary.
2. **Batch per step, not per event.** Events are buffered and flushed at step boundaries, which
   gives about 3–15 writes per run instead of hundreds. Target: **< 50 ms p95 DB overhead per step**
   (model calls take 2–20 s, so this is under 2%).
3. **Idempotent.** The browser generates `runId` (UUID) and sends it with the request. Retried HTTP
   requests then upsert instead of duplicating. A retry/resume from the UI is a *new* run with
   `parent_run_id`.
4. **No stuck runs.** Vercel kills functions at `maxDuration` (300 s generate / 120 s chat). A cron
   sweeper (Q9) marks runs whose `heartbeat_at` is older than 6 min as `abandoned`.
5. **Never store secrets.** The Sarvam key is never in a message body. Provider error bodies stay
   in server logs only (current behaviour in `errorFromResponse`).

### 5.3 Sequence: a chat turn

```mermaid
sequenceDiagram
  participant B as Browser
  participant R as /api/ai/chat
  participant A as chat-agent
  participant S as Sarvam
  participant DB as Postgres
  B->>R: POST {runId, deck, messages, selectedSlideId}
  R->>DB: startRun (owner, deck registry, request, deck_context blob)
  R-->>B: NDJSON stream opens
  loop round 1..4
    A->>DB: startStep(chat_round)
    A->>S: stream completion
    S-->>A: tool_calls
    A->>DB: recordModelCall
    loop each tool call
      A->>A: executeToolCall (parse → validate → apply to working copy)
      A->>DB: startStep(tool_call) + recordOutput(raw, parsed, verdict, operation)
      A-->>B: {type: operation}
    end
    A->>DB: finishStep + flush events + heartbeat
  end
  A-->>B: {type: message} {type: done}
  R->>DB: after(): finishRun(status, rollups)
  B->>B: applyOperation (revision check)
  B->>R: POST /api/runs/:id/outcomes [{outputId, applied | skipped_conflict}]
  R->>DB: update ai_step_outputs.client_outcome
```

---

## 6. Design decisions inside the schema (and why)

### 6.1 Raw and parsed, always
`raw_arguments` is the exact model string, even when it isn't JSON. `parsed` is the **zod output**
(with defaults applied, e.g. `notes: ""`). Keeping both lets us (a) replay validation when a schema
changes, (b) tell "the model wrote bad JSON" apart from "the model broke a rule", and (c) build
regression fixtures from real failures. The repo already does this by hand in
`testing/recordings/sarvam-tool-calls.sse`.

### 6.2 Schema versioning is enforced, not just documented
Each stored output points at `schema_versions(name, version)`. At build time we generate JSON
Schema from the zod schemas (`toToolParameters` already does this), hash it, and **CI fails if the
hash changes without a version bump**. Old outputs stay interpretable, and quality dashboards can be
split by schema version and prompt version.

### 6.3 Steps are a tree, and tool calls are steps
A separate `tool_calls` table would duplicate status, timing and error columns. Making `tool_call`
a child step of `chat_round` gives one timeline, one status model and one outputs table for
generation and chat alike. Image lookups are child steps too, so slow image searches show up in the
timeline.

### 6.4 Client outcome is part of the record
The revision guard ("your edits win") runs **in the browser**. Without reporting it back, the
server would think every emitted operation was applied. `client_outcome` closes that loop. Q7
then measures how often AI edits are lost to conflicts, which tells us whether preview-before-apply
(D6) is worth building.

### 6.5 TEXT + CHECK instead of PG `ENUM`
The values mirror the TS enums in `features/ai/types.ts`, which will keep changing. With a CHECK
constraint, adding or removing a value is one `ALTER TABLE`, and removing a value from a PG enum
isn't possible.

### 6.6 Deduplicated blobs for large text
A chat run's request messages include the whole serialized deck (up to 30 slides). Stored inline,
that's most of the database. With content addressing, the system prompt is stored once per
version and identical deck contexts once. Blobs also carry the retention policy (D4).

---

## 7. Product features this enables (traceability to UX findings)

| Feature | Query / tables | UX finding |
|---|---|---|
| Activity timeline ("Reading deck → Updating slide 3 → Finding image → Reply") | `ai_step_timeline` (Q1), `ai_run_events` | UX-12 |
| "Resume generation" banner after reopening a deck | `outlines` + `ai_steps` (Q2) | UX-15 |
| Outline survives reload; "restore previous outline" | `outlines` versions | UX-11 |
| Per-change revert and changed-slide markers | `ai_step_outputs.operation` + `deck_operations.change_group_id` | UX-7 |
| Quotas on the public URL | `owner_daily_usage` (Q3) | UX-16 |
| Image cache across serverless instances | `image_search_cache` | UX-17 |
| Quality dashboard: first-attempt validity, top errors, p95 per step, conflict rate | Q5–Q8 | all AI UX |
| 👍/👎 on slides and turns | `ai_feedback` | UX-7, UX-8 |
| Version history and multi-device (phase 2) | `deck_operations`, `deck_snapshots` | UX-11 |

---

## 8. Privacy, retention and sizing

| Data | Sensitivity | Proposed retention (D4) |
|---|---|---|
| `content_blobs` of kind `messages` / `deck_context` / `source_material` | **High**: user content | 30 days, then deleted by a nightly job (FK from `ai_model_calls` set to NULL) |
| `ai_step_outputs.raw_arguments / parsed / materialized` | High | 90 days, then `raw_arguments` and `materialized` are nulled; verdict and errors kept |
| Runs, steps, calls (metadata, timings, verdicts) | Low | Kept (aggregates) |
| Deck deletion | — | `ON DELETE CASCADE` removes all execution history of the deck (tested) |

**Sizing (rough, to size the plan tier):** a chat run is about 1 run + 3–6 steps + 1–4 calls +
1–4 outputs + about 8 events, **≈ 10–15 KB** of rows plus a deduplicated deck-context blob
(**≈ 5–40 KB**, depending on deck size). A 12-slide generation is **≈ 40–60 KB**. So **1,000 runs
≈ 20–60 MB** before retention, and the blobs dominate. That's why D4 and D5 matter.

---

## 9. Verification done

The DDL was run on **PostgreSQL 16.15** in this environment with [`sql/run-tests.sh`](sql/run-tests.sh):

| Check | Result |
|---|---|
| `001_execution_schema.sql` applies cleanly | ✔ |
| `002_example_trace.sql` (outline correction → user edit → partial generation with a failed slide → retry run → chat turn with a conflict-skipped edit) inserts cleanly | ✔ |
| `003_queries.sql` Q1–Q9 return the expected results (e.g. Q2 shows slide 3 generated by the retry run; Q7 shows 1 conflict skip) | ✔ |
| `004_constraint_tests.sql`: **19 invalid inserts are all rejected** by the intended constraint, and deck delete cascades | ✔ 21/21 |

**Not yet verified** (happens in M2): Drizzle schema generation from this DDL, write latency against
a real serverless Postgres (Neon/Supabase) from Vercel, and the `after()` behaviour with streamed
responses on the production runtime.

---

## 10. Phase 2 additions: multi-provider and evaluation

Plan: [old-Plan.md](../phase-2/old-Plan.md) (full) · Stack: [07](../phase-2/07-genai-stack-and-providers.md) · Evaluation: [08](../phase-2/08-evaluation-pipeline.md).

> **Built in M3b (review 6):** `user_ai_settings` (a user's default model and per-provider model lists, JSON validated
> on read) and `user_ai_keys` (a user's own API key per provider, AES-256-GCM with `AI_KEYS_SECRET`, bound to user and
> provider, only the last 4 characters ever shown), migration `drizzle/0004_user_ai_settings.sql`. They replace the
> proposal's `user_settings` table below.
>
> **Time box (06, under 5 hours, review 2):** the model goes into the existing `ai_steps.dump` JSON (no migration), and
> eval runs are saved in **one simplified table**, `eval_runs` (migration `0005_eval_runs`: one validated JSON document
> per run, no expiry because the data is synthetic), which feeds the users' evaluation dashboard. The other tables below
> (and the normalised `eval_runs` / `eval_results` pair) are the backlog ([06 §7](../phase-2/06-phase-2-plan.md#7-backlog-from-the-old-plan), items 3 and 6).
>
> **Built in M6 (review 7), migration `drizzle/0006_eval_run_jobs.sql`:** `eval_runs` also holds runs **started from
> the dashboard**, as jobs. New columns: `status` (`queued · running · succeeded · failed · cancelled · interrupted`,
> existing rows `succeeded`), `source` (`cli · dashboard`, existing rows `cli`), `triggered_by` (user, `ON DELETE SET
> NULL`), `git_sha` (7–40 hex characters), `config` (models, cases, repeats; JSON validated on read), `progress_done` /
> `progress_total` (≤ 1000), `started_at`, `finished_at`, `heartbeat_at`, `error` (≤ 500 characters). `summary` is now
> nullable while a run is unfinished (a CHECK requires it for `succeeded`) and `results` defaults to `[]` and grows as
> results arrive. A **partial unique index** allows at most one `queued`/`running` run per user; a queue index
> (`status, created_at`) serves the worker, which claims runs under an advisory lock so at most 3 run at once across
> processes.
DDL: [`sql/phase-2/0004_phase2_proposal.sql`](../phase-2/sql/0004_phase2_proposal.sql), written against the app's
**real** migrations (`drizzle/0000–0003`), so it becomes Drizzle schema changes with little translation. The Phase 1
rules still hold: TEXT + CHECK instead of enums, JSON documents validated with zod on read, AI data kept at most
7 days.

| Table / change | Milestone | Purpose | Key constraints |
|---|---|---|---|
| `ai_runs` + `model_key`, generated `provider`, `model_selection`, `fallback_model_key` | P2-M1 | Which model ran, whether the user pinned it, and whether Auto switched provider | Catalog-key format (`groq:openai/gpt-oss-120b`); selection present ⇔ model present; **a fallback only on Auto, to a different model** (decision D19). All nullable, so runs from before Phase 2 stay valid |
| `ai_runs.kind` + `quality`, `ai_steps.kind` + `quality_review` | P2-M3 | The quality judge is logged like any other AI run, so it shows in Activity and counts toward quotas | Extended CHECK lists |
| `user_settings` | P2-M5 | Default model and per-task overrides | `ai_default` is `auto` or a catalog key; `ai_per_task` only has `outline`, `slides`, `chat`. Keys aren't foreign keys (the catalog is code); an unknown or retired key reads as `auto` |
| `quality_reports` | P2-M3 | The latest quality report per deck version (the Quality tab) | One per `(deck_id, deck_version)`; score 0–100; report is a JSON object ≤ 64 KB; **expires within 7 days** (D23); deleted with the deck; keeps the report if its judge run expires first |
| `delete_expired_rows()` | P2-M3 | Retention now also removes expired quality reports | Recreated with a 4th count; `services/db/retention.ts` reads it |
| `eval_runs` | P2-M4 | One evaluation run: tier, commit, catalog version, repeats, budget and cost | Tier `replay · smoke · release`; **release needs ≥ 3 repeats**; running ⇔ not finished |
| `eval_results` | P2-M4 | One row per case × variant × model × repeat | Unique per run/case/variant/model/repeat; case ids `QC-nn` / `HO-nn` (holdout); **a judge never scores its own provider's output**, except in judge calibration (D21); rates and counts in range |

**Not stored:** API keys (environment only), provider error bodies (server logs only, as today) and user content in
eval tables (eval inputs are synthetic fixtures).

### 10.1 Verification

`sql/phase-2/run-tests.sh` creates a throwaway database, applies `drizzle/0000–0003`, the proposal, example data and
queries, then runs the constraint tests. Run on **PostgreSQL 16** on 2026-11-17:

```
✔ app migrations 0000–0003
✔ Phase 2 proposal applies
✔ example data
✔ queries
✔ 26 constraint and cascade checks
```

The 26 checks are 22 invalid writes, each rejected by **the intended constraint** (checked by name, e.g. a pinned
model with a fallback fails `ai_runs_fallback_only_auto`), plus 4 positive checks: retention deletes expired quality
reports, deleting the judge run keeps its report, deleting a deck deletes its reports, and deleting an eval run
deletes its results. The queries cover model usage (pinned and fallback share), the latest report and whether it's
out of date, passed repeats per case with the blocking gate, and per-model score, p95 latency, validity and cost.

**Not yet verified** (P2-M1): the Drizzle versions of these changes and `drizzle-kit generate` output.
