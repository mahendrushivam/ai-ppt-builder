-- =============================================================================
-- AI Presentation Builder — execution-step database (PostgreSQL 16+)
-- Design doc: docs/phase-1/02-execution-data-model.md
--
-- Conventions
--   * Enumerations are TEXT + CHECK rather than PG ENUM types: values mirror the TS
--     enums in features/ai/types.ts and can be added/removed in one migration.
--   * Deck/slide ids are the app's own text ids (createId → "deck_xxxxxxxxxxxx").
--     Execution rows use uuid (app may supply UUIDv7 for time ordering).
--   * Everything the model produced is stored RAW (exact string) and PARSED
--     (post-zod jsonb), tagged with the schema name@version it was validated against.
--   * Large repeated text (system prompts, deck context, full message arrays) lives
--     once in content_blobs, keyed by sha256, and is referenced from calls/runs.
-- =============================================================================

BEGIN;

-- -----------------------------------------------------------------------------
-- 0. Identity  (Decision D2: anonymous owner cookie first, real auth later)
-- -----------------------------------------------------------------------------
CREATE TABLE owners (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  kind          text NOT NULL CHECK (kind IN ('anonymous', 'user')),
  email         text UNIQUE,
  created_at    timestamptz NOT NULL DEFAULT now(),
  last_seen_at  timestamptz NOT NULL DEFAULT now(),
  CHECK (kind = 'user' OR email IS NULL)
);

-- -----------------------------------------------------------------------------
-- 1. Registries: content blobs, schema versions, prompt versions
-- -----------------------------------------------------------------------------
CREATE TABLE content_blobs (
  sha256      bytea PRIMARY KEY CHECK (octet_length(sha256) = 32),
  kind        text NOT NULL CHECK (kind IN ('system_prompt', 'deck_context', 'messages', 'source_material', 'other')),
  body        text NOT NULL,
  byte_size   integer GENERATED ALWAYS AS (octet_length(body)) STORED,
  created_at  timestamptz NOT NULL DEFAULT now()
);

-- One row per zod schema version the app has ever validated model output against.
-- json_schema is produced at deploy time with z.toJSONSchema(), so historical outputs
-- remain interpretable after the zod code changes.
CREATE TABLE schema_versions (
  name         text    NOT NULL,   -- 'outline', 'slide_input', 'tool.update_slide', 'deck', 'deck_operation', ...
  version      integer NOT NULL CHECK (version > 0),
  json_schema  jsonb   NOT NULL,
  zod_hash     text    NOT NULL,   -- hash of the generated JSON Schema; CI fails if it changes without a version bump
  created_at   timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (name, version)
);

CREATE TABLE prompt_versions (
  id               text PRIMARY KEY,                 -- 'outline.system@3'
  name             text NOT NULL,                    -- 'outline.system', 'slide.system', 'chat.system'
  version          integer NOT NULL CHECK (version > 0),
  template_sha256  bytea NOT NULL REFERENCES content_blobs (sha256),
  created_at       timestamptz NOT NULL DEFAULT now(),
  UNIQUE (name, version)
);

-- -----------------------------------------------------------------------------
-- 2. Decks
--    Phase 1 (storage_mode = 'client'): registry row only, snapshot NULL — the
--      browser still owns the deck; we store just enough to attach runs.
--    Phase 2 (storage_mode = 'server'): snapshot + operation log are authoritative.
-- -----------------------------------------------------------------------------
CREATE TABLE decks (
  id                       text PRIMARY KEY CHECK (id ~ '^deck_[a-z0-9]{12}$'),
  owner_id                 uuid NOT NULL REFERENCES owners (id) ON DELETE CASCADE,
  title                    text NOT NULL CHECK (char_length(title) BETWEEN 1 AND 120),
  theme_id                 text NOT NULL,
  storage_mode             text NOT NULL DEFAULT 'client' CHECK (storage_mode IN ('client', 'server')),
  version                  integer NOT NULL DEFAULT 0 CHECK (version >= 0),  -- = last deck_operations.version
  snapshot                 jsonb,                                            -- validated Deck (deckSchema)
  snapshot_schema_version  integer,
  created_at               timestamptz NOT NULL DEFAULT now(),
  updated_at               timestamptz NOT NULL DEFAULT now(),
  deleted_at               timestamptz,
  CHECK (storage_mode = 'client' OR (snapshot IS NOT NULL AND snapshot_schema_version IS NOT NULL))
);
CREATE INDEX decks_owner_recent_idx ON decks (owner_id, updated_at DESC) WHERE deleted_at IS NULL;

-- -----------------------------------------------------------------------------
-- 3. Execution: runs → steps → model calls → step outputs
-- -----------------------------------------------------------------------------

-- A run = one user-initiated AI request (one HTTP call to /api/ai/*).
CREATE TABLE ai_runs (
  id                     uuid PRIMARY KEY DEFAULT gen_random_uuid(),   -- client-supplied = idempotency key
  owner_id               uuid NOT NULL REFERENCES owners (id) ON DELETE CASCADE,
  deck_id                text NOT NULL REFERENCES decks (id) ON DELETE CASCADE,
  kind                   text NOT NULL CHECK (kind IN ('outline', 'generate', 'chat')),
  trigger                text NOT NULL DEFAULT 'user'
                           CHECK (trigger IN ('user', 'retry', 'resume', 'quick_action', 'regenerate')),
  parent_run_id          uuid REFERENCES ai_runs (id) ON DELETE SET NULL,  -- retry/resume chain
  outline_id             uuid,                                              -- FK added below (cycle with outlines)
  status                 text NOT NULL DEFAULT 'running'
                           CHECK (status IN ('running', 'succeeded', 'partial', 'failed', 'cancelled', 'abandoned')),
  request                jsonb NOT NULL,          -- validated request body WITHOUT the deck snapshot
  request_schema         text  NOT NULL,          -- 'chat_request@1' | 'outline_request@1' | 'generate_request@1'
  generation_settings    jsonb,                   -- tone / audience / density / language / image source (UX-3)
  deck_context_sha256    bytea REFERENCES content_blobs (sha256),  -- serializeDeckForModel() at start
  deck_version_at_start  integer,
  selected_slide_id      text,
  model                  text NOT NULL,
  app_version            text NOT NULL,           -- git sha of the deployment
  error_code             text CHECK (error_code IN ('rate_limited', 'ai_unavailable', 'empty_response',
                                                    'incomplete_response', 'internal')),
  error_message          text,                    -- the user-safe message that was shown
  retryable              boolean,
  -- roll-ups written once when the run finishes (cheap dashboards & quotas)
  model_call_count       integer NOT NULL DEFAULT 0,
  prompt_tokens          integer,
  completion_tokens      integer,
  operations_emitted     integer NOT NULL DEFAULT 0,
  started_at             timestamptz NOT NULL DEFAULT now(),
  heartbeat_at           timestamptz NOT NULL DEFAULT now(),  -- bumped per step; sweeper marks stale runs 'abandoned'
  finished_at            timestamptz,
  duration_ms            integer GENERATED ALWAYS AS
                           ((EXTRACT(EPOCH FROM (finished_at - started_at)) * 1000)::integer) STORED,
  CHECK ((status = 'running') = (finished_at IS NULL)),
  CHECK (kind <> 'generate' OR outline_id IS NOT NULL),
  CHECK ((status IN ('failed')) = (error_code IS NOT NULL) OR status IN ('partial', 'abandoned'))
);
CREATE INDEX ai_runs_deck_recent_idx  ON ai_runs (deck_id, started_at DESC);
CREATE INDEX ai_runs_owner_day_idx    ON ai_runs (owner_id, started_at);
CREATE INDEX ai_runs_running_idx      ON ai_runs (heartbeat_at) WHERE status = 'running';
CREATE INDEX ai_runs_parent_idx       ON ai_runs (parent_run_id) WHERE parent_run_id IS NOT NULL;

-- Outlines are versioned: the AI draft is v1, every user-edited state that is
-- approved for generation (or explicitly saved) is a new version in the same lineage.
CREATE TABLE outlines (
  id                 uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  deck_id            text NOT NULL REFERENCES decks (id) ON DELETE CASCADE,
  lineage_id         uuid NOT NULL,                -- one planning session
  version            integer NOT NULL CHECK (version > 0),
  origin             text NOT NULL CHECK (origin IN ('ai_draft', 'user_edit', 'ai_regenerate')),
  source_run_id      uuid REFERENCES ai_runs (id) ON DELETE SET NULL,   -- the outline run (ai_* origins)
  parent_outline_id  uuid REFERENCES outlines (id) ON DELETE SET NULL,
  deck_title         text NOT NULL CHECK (char_length(deck_title) BETWEEN 1 AND 120),
  schema_version     integer NOT NULL,
  approved_at        timestamptz,                  -- set when a generate run used this version
  created_at         timestamptz NOT NULL DEFAULT now(),
  UNIQUE (lineage_id, version),
  CHECK (origin = 'user_edit' OR source_run_id IS NOT NULL OR parent_outline_id IS NOT NULL)
);
CREATE INDEX outlines_deck_idx ON outlines (deck_id, created_at DESC);

CREATE TABLE outline_items (
  outline_id   uuid     NOT NULL REFERENCES outlines (id) ON DELETE CASCADE,
  position     smallint NOT NULL CHECK (position BETWEEN 0 AND 11),   -- GENERATION_LIMITS.maxSlides
  item_key     uuid     NOT NULL,   -- stable across versions (EditableOutline item id) → diff AI draft vs user edit
  title        text     NOT NULL CHECK (char_length(title) BETWEEN 1 AND 120),
  layout       text     NOT NULL CHECK (layout IN ('title', 'section', 'content', 'two-column', 'comparison')),
  key_points   jsonb    NOT NULL DEFAULT '[]' CHECK (jsonb_typeof(key_points) = 'array'
                                                     AND jsonb_array_length(key_points) <= 6),
  visual       text     NOT NULL CHECK (visual IN ('none', 'image', 'chart', 'table')),
  PRIMARY KEY (outline_id, position),
  UNIQUE (outline_id, item_key)
);

ALTER TABLE ai_runs
  ADD CONSTRAINT ai_runs_outline_fk FOREIGN KEY (outline_id) REFERENCES outlines (id) ON DELETE SET NULL;

-- A step = one unit of work inside a run, in execution order.
--   outline run  : outline_draft
--   generate run : slide_generate (one per outline item) → image_resolve (children)
--   chat run     : chat_round (1..4) → tool_call (children) → image_resolve (grandchildren)
CREATE TABLE ai_steps (
  id                uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  run_id            uuid NOT NULL REFERENCES ai_runs (id) ON DELETE CASCADE,
  seq               integer NOT NULL CHECK (seq >= 0),
  parent_step_id    uuid REFERENCES ai_steps (id) ON DELETE CASCADE,
  kind              text NOT NULL CHECK (kind IN ('outline_draft', 'slide_generate', 'chat_round', 'tool_call',
                                                  'image_resolve', 'source_ingest', 'context_summarize')),
  status            text NOT NULL DEFAULT 'running'
                      CHECK (status IN ('pending', 'running', 'succeeded', 'failed', 'skipped', 'cancelled')),
  outline_index     smallint CHECK (outline_index BETWEEN 0 AND 11),
  outline_item_key  uuid,
  round             smallint CHECK (round BETWEEN 1 AND 4),          -- chat MAX_ROUNDS
  attempts          smallint NOT NULL DEFAULT 0,                     -- model attempts incl. corrections
  result_slide_id   text,                                            -- slide produced / targeted
  detail            jsonb NOT NULL DEFAULT '{}',                     -- kind-specific, e.g. {"query":"…","cacheHit":true}
  error_code        text,
  error_detail      text,                                            -- log-only; never shown to users
  started_at        timestamptz,
  finished_at       timestamptz,
  UNIQUE (run_id, seq),
  CHECK (kind <> 'slide_generate' OR outline_index IS NOT NULL),
  CHECK (kind <> 'chat_round' OR round IS NOT NULL),
  CHECK (kind NOT IN ('tool_call', 'image_resolve') OR parent_step_id IS NOT NULL),
  CHECK (finished_at IS NULL OR started_at IS NOT NULL)
);
CREATE INDEX ai_steps_parent_idx      ON ai_steps (parent_step_id) WHERE parent_step_id IS NOT NULL;
CREATE INDEX ai_steps_kind_status_idx ON ai_steps (kind, status, started_at);

-- One HTTP request to the model provider. requestToolInput makes ≤2 per step
-- (initial + correction); a chat round makes exactly 1.
CREATE TABLE ai_model_calls (
  id                      uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  step_id                 uuid NOT NULL REFERENCES ai_steps (id) ON DELETE CASCADE,
  attempt                 smallint NOT NULL CHECK (attempt >= 1),
  purpose                 text NOT NULL CHECK (purpose IN ('initial', 'correction', 'repeat_after_cutoff')),
  provider                text NOT NULL DEFAULT 'sarvam',
  model                   text NOT NULL,
  prompt_version_id       text REFERENCES prompt_versions (id),
  tool_choice             text NOT NULL,                    -- 'auto' or the forced tool name
  tools_offered           text[] NOT NULL,
  reasoning_effort        text NOT NULL CHECK (reasoning_effort IN ('off', 'low')),
  max_tokens              integer NOT NULL,
  messages_sha256         bytea REFERENCES content_blobs (sha256),   -- full request messages (retention-limited)
  http_status             smallint,
  http_attempts           smallint NOT NULL DEFAULT 1,       -- requestWithRetry backoff attempts
  finish_reason           text CHECK (finish_reason IN ('stop', 'tool_calls', 'length')),  -- NULL = stream cut off
  reply_text              text,                              -- visible assistant text (chat)
  tool_call_count         smallint NOT NULL DEFAULT 0,
  prompt_tokens           integer,                           -- if the provider reports usage
  completion_tokens       integer,
  time_to_first_chunk_ms  integer,
  latency_ms              integer,
  started_at              timestamptz NOT NULL DEFAULT now(),
  UNIQUE (step_id, attempt)
);

-- THE core table: every structured ("schema") response the model produced,
-- per step, raw + parsed + validation verdict + what it became.
CREATE TABLE ai_step_outputs (
  id                 uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  step_id            uuid NOT NULL REFERENCES ai_steps (id) ON DELETE CASCADE,
  model_call_id      uuid REFERENCES ai_model_calls (id) ON DELETE CASCADE,
  tool_name          text NOT NULL,       -- create_outline | create_slide | add_slide | update_slide | ...
  provider_call_id   text,                -- the model's tool_call id
  schema_name        text NOT NULL,
  schema_version     integer NOT NULL,
  raw_arguments      text NOT NULL,       -- exactly what the model sent (may be invalid JSON)
  parsed             jsonb,               -- zod output (defaults applied); NULL if unparseable
  validation_status  text NOT NULL CHECK (validation_status IN (
                       'valid',           -- parsed, passed rules, applied/emitted
                       'invalid_json',
                       'schema_invalid',  -- zod rejected
                       'unknown_tool',
                       'rule_rejected',   -- beyond-schema checks (wrong slide count, layout ≠ outline, missing visual)
                       'not_found',       -- slide id not in deck
                       'no_change',       -- valid but identical (needsCorrection = false)
                       'apply_rejected',  -- applyOperation refused the result
                       'limit_reached')), -- MAX_OPERATIONS_PER_TURN
  validation_errors  jsonb CHECK (validation_errors IS NULL OR jsonb_typeof(validation_errors) = 'array'),
  feedback_to_model  text,                -- correction message sent back as the tool result
  materialized       jsonb,               -- domain object with ids (Slide / SlidePatch / Outline)
  operation          jsonb,               -- DeckOperation emitted to the browser, if any
  server_outcome     text CHECK (server_outcome IN ('emitted', 'not_emitted')),
  client_outcome     text CHECK (client_outcome IN ('applied', 'skipped_conflict', 'skipped_not_found',
                                                    'skipped_invalid', 'not_received')),
  client_outcome_at  timestamptz,
  is_final           boolean NOT NULL DEFAULT false,   -- the output the step ended with
  created_at         timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (schema_name, schema_version) REFERENCES schema_versions (name, version),
  CHECK (validation_status <> 'valid' OR (parsed IS NOT NULL AND validation_errors IS NULL)),
  CHECK (validation_status NOT IN ('invalid_json', 'schema_invalid') OR parsed IS NULL),
  CHECK ((operation IS NULL) = (server_outcome IS DISTINCT FROM 'emitted')),
  CHECK (client_outcome IS NULL OR operation IS NOT NULL)
);
CREATE UNIQUE INDEX ai_step_outputs_one_final_idx ON ai_step_outputs (step_id) WHERE is_final;
CREATE INDEX ai_step_outputs_quality_idx ON ai_step_outputs (schema_name, schema_version, validation_status, created_at);
CREATE INDEX ai_step_outputs_step_idx    ON ai_step_outputs (step_id, created_at);

-- The NDJSON events the browser received, for replay of the activity timeline (UX-12).
-- message_delta events are NOT stored by default (Decision D5); the final 'message' is.
CREATE TABLE ai_run_events (
  run_id      uuid    NOT NULL REFERENCES ai_runs (id) ON DELETE CASCADE,
  seq         integer NOT NULL CHECK (seq >= 0),
  step_id     uuid REFERENCES ai_steps (id) ON DELETE SET NULL,
  type        text NOT NULL CHECK (type IN ('status', 'operation', 'message_delta', 'message',
                                            'slide_progress', 'warning', 'error', 'done')),
  payload     jsonb NOT NULL,
  emitted_at  timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (run_id, seq)
);

-- -----------------------------------------------------------------------------
-- 4. Deck operation log (Phase 2 — server-owned decks)
--    Every DeckOperation, manual or AI, in order. Snapshot = fold(applyOperation).
-- -----------------------------------------------------------------------------
CREATE TABLE deck_operations (
  deck_id          text    NOT NULL REFERENCES decks (id) ON DELETE CASCADE,
  version          integer NOT NULL CHECK (version > 0),      -- deck version AFTER this op
  operation        jsonb   NOT NULL,
  op_type          text GENERATED ALWAYS AS (operation ->> 'type') STORED,
  slide_id         text GENERATED ALWAYS AS (operation ->> 'slideId') STORED,
  source           text NOT NULL CHECK (source IN ('manual', 'ai_chat', 'ai_generation', 'undo', 'redo',
                                                   'import', 'system')),
  run_id           uuid REFERENCES ai_runs (id) ON DELETE SET NULL,
  step_output_id   uuid REFERENCES ai_step_outputs (id) ON DELETE SET NULL,
  change_group_id  uuid,                                      -- ChangeGroup.id → one undo step
  owner_id         uuid REFERENCES owners (id) ON DELETE SET NULL,
  applied_at       timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (deck_id, version),
  CHECK (source NOT IN ('ai_chat', 'ai_generation') OR run_id IS NOT NULL)
);
CREATE INDEX deck_operations_run_idx   ON deck_operations (run_id) WHERE run_id IS NOT NULL;
CREATE INDEX deck_operations_slide_idx ON deck_operations (deck_id, slide_id, version);

-- Periodic checkpoints for version history ("Restore to 10:42") and fast rebuilds.
CREATE TABLE deck_snapshots (
  deck_id         text    NOT NULL REFERENCES decks (id) ON DELETE CASCADE,
  version         integer NOT NULL,
  snapshot        jsonb   NOT NULL,
  schema_version  integer NOT NULL,
  label           text,                    -- 'Before AI: "make it formal"', user-named versions
  created_at      timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (deck_id, version)
);

-- -----------------------------------------------------------------------------
-- 5. Chat, context management, images, feedback
-- -----------------------------------------------------------------------------
CREATE TABLE chat_messages (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  deck_id     text    NOT NULL REFERENCES decks (id) ON DELETE CASCADE,
  seq         integer NOT NULL,
  kind        text NOT NULL CHECK (kind IN ('user', 'assistant', 'notice')),
  text        text NOT NULL CHECK (char_length(text) <= 4000),   -- CHAT_LIMITS.messageLength
  run_id      uuid REFERENCES ai_runs (id) ON DELETE SET NULL,
  created_at  timestamptz NOT NULL DEFAULT now(),
  UNIQUE (deck_id, seq)
);

-- Rolling summary of older messages (README known issue: no summarisation today).
CREATE TABLE chat_summaries (
  deck_id             text    NOT NULL REFERENCES decks (id) ON DELETE CASCADE,
  covers_through_seq  integer NOT NULL,
  summary             text    NOT NULL,
  run_id              uuid REFERENCES ai_runs (id) ON DELETE SET NULL,   -- the context_summarize run/step
  created_at          timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (deck_id, covers_through_seq)
);

-- Replaces the per-lambda in-memory Map in services/images/openverse.ts (UX-17).
CREATE TABLE image_search_cache (
  normalized_query  text PRIMARY KEY CHECK (char_length(normalized_query) BETWEEN 1 AND 100),
  status            text NOT NULL CHECK (status IN ('found', 'not_found')),
  result            jsonb,                                  -- ResolvedImage
  fetched_at        timestamptz NOT NULL DEFAULT now(),
  expires_at        timestamptz NOT NULL,
  hit_count         integer NOT NULL DEFAULT 0,
  CHECK ((status = 'found') = (result IS NOT NULL))
);
CREATE INDEX image_search_cache_expiry_idx ON image_search_cache (expires_at);

CREATE TABLE ai_feedback (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id    uuid NOT NULL REFERENCES owners (id) ON DELETE CASCADE,
  run_id      uuid NOT NULL REFERENCES ai_runs (id) ON DELETE CASCADE,
  step_id     uuid REFERENCES ai_steps (id) ON DELETE CASCADE,
  slide_id    text,
  rating      smallint NOT NULL CHECK (rating IN (-1, 1)),
  reason      text CHECK (reason IN ('wrong_content', 'too_long', 'too_short', 'bad_layout', 'bad_image',
                                     'bad_chart', 'ignored_request', 'changed_too_much', 'other')),
  comment     text CHECK (char_length(comment) <= 1000),
  created_at  timestamptz NOT NULL DEFAULT now(),
  UNIQUE (owner_id, run_id, step_id)
);

-- -----------------------------------------------------------------------------
-- 6. Views used by the app
-- -----------------------------------------------------------------------------

-- Quotas (UX-16): one indexed range scan per request.
CREATE VIEW owner_daily_usage AS
SELECT owner_id,
       (started_at AT TIME ZONE 'UTC')::date            AS day_utc,
       count(*) FILTER (WHERE kind = 'chat')            AS chat_runs,
       count(*) FILTER (WHERE kind = 'outline')         AS outline_runs,
       count(*) FILTER (WHERE kind = 'generate')        AS generate_runs,
       coalesce(sum(model_call_count), 0)               AS model_calls
FROM ai_runs
GROUP BY owner_id, (started_at AT TIME ZONE 'UTC')::date;

-- Activity timeline for one run (UX-12 / UX-15): steps with their final output verdict.
CREATE VIEW ai_step_timeline AS
SELECT s.run_id, s.seq, s.id AS step_id, s.parent_step_id, s.kind, s.status,
       s.outline_index, s.round, s.attempts, s.result_slide_id, s.detail,
       s.started_at, s.finished_at,
       (EXTRACT(EPOCH FROM (s.finished_at - s.started_at)) * 1000)::integer AS duration_ms,
       o.tool_name, o.validation_status, o.client_outcome
FROM ai_steps s
LEFT JOIN ai_step_outputs o ON o.step_id = s.id AND o.is_final;

COMMIT;
