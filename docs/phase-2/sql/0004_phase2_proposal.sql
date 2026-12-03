-- Phase 2 schema proposal (docs/phase-2/06, 07 §8, 08 §3.1). Applies on top of the app's real migrations
-- drizzle/0000–0003. In P2-M1/M3/M4 it becomes Drizzle schema changes in services/db/schema.ts + generated migrations.
-- Conventions kept from Phase 1: TEXT + CHECK instead of enums, JSON documents validated with zod on read,
-- AI data expires after at most 7 days (decision D4).

-- 1. Which model ran (P2-M1). Catalog keys look like "groq:openai/gpt-oss-120b". Nullable: rows from before Phase 2.
ALTER TABLE ai_runs
  ADD COLUMN model_key text,
  ADD COLUMN provider text GENERATED ALWAYS AS (split_part(model_key, ':', 1)) STORED,
  ADD COLUMN model_selection text,
  ADD COLUMN fallback_model_key text,
  ADD CONSTRAINT ai_runs_model_key_format CHECK (model_key IS NULL OR model_key ~ '^(sarvam|groq|gemini|mock):[A-Za-z0-9._/-]{1,100}$'),
  ADD CONSTRAINT ai_runs_fallback_key_format CHECK (fallback_model_key IS NULL OR fallback_model_key ~ '^(sarvam|groq|gemini|mock):[A-Za-z0-9._/-]{1,100}$'),
  ADD CONSTRAINT ai_runs_selection_valid CHECK (model_selection IS NULL OR model_selection IN ('auto', 'pinned')),
  ADD CONSTRAINT ai_runs_selection_with_model CHECK ((model_key IS NULL) = (model_selection IS NULL)),
  -- Decision D19: only Auto may switch model, and a switch goes to a different model.
  ADD CONSTRAINT ai_runs_fallback_only_auto CHECK (fallback_model_key IS NULL OR (model_selection = 'auto' AND fallback_model_key <> model_key));

-- The quality judge is logged as its own kind of run, with its own step kind (P2-M3).
ALTER TABLE ai_runs DROP CONSTRAINT ai_runs_kind_valid,
  ADD CONSTRAINT ai_runs_kind_valid CHECK (kind IN ('outline', 'generate', 'chat', 'quality'));
ALTER TABLE ai_steps DROP CONSTRAINT ai_steps_kind_valid,
  ADD CONSTRAINT ai_steps_kind_valid CHECK (kind IN ('outline_draft', 'slide_generate', 'chat_round', 'tool_call', 'image_resolve', 'quality_review'));

CREATE INDEX ai_runs_model_recent_idx ON ai_runs (provider, model_key, created_at DESC) WHERE model_key IS NOT NULL;

-- 2. Model preferences per user (P2-M5). Catalog keys aren't foreign keys: the catalog lives in code. An unknown or
-- retired key is treated as "auto" when read (07 §5.1).
CREATE TABLE user_settings (
  user_id uuid PRIMARY KEY REFERENCES users (id) ON DELETE CASCADE,
  ai_default text NOT NULL DEFAULT 'auto',
  ai_per_task jsonb NOT NULL DEFAULT '{}'::jsonb,
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT user_settings_default_format CHECK (ai_default = 'auto' OR ai_default ~ '^(sarvam|groq|gemini):[A-Za-z0-9._/-]{1,100}$'),
  CONSTRAINT user_settings_per_task_object CHECK (jsonb_typeof(ai_per_task) = 'object'),
  CONSTRAINT user_settings_per_task_keys CHECK (ai_per_task - 'outline' - 'slides' - 'chat' = '{}'::jsonb)
);

-- 3. Quality reports (P2-M3). The latest report per deck version; AI data, so at most 7 days (decision D23).
CREATE TABLE quality_reports (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  deck_id text NOT NULL REFERENCES decks (id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  deck_version integer NOT NULL,
  run_id uuid REFERENCES ai_runs (id) ON DELETE SET NULL,
  score smallint NOT NULL,
  rules_version smallint NOT NULL,
  judge_model_key text,
  report jsonb NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL DEFAULT now() + interval '7 days',
  CONSTRAINT quality_reports_one_per_version UNIQUE (deck_id, deck_version),
  CONSTRAINT quality_reports_version_not_negative CHECK (deck_version >= 0),
  CONSTRAINT quality_reports_score_range CHECK (score BETWEEN 0 AND 100),
  CONSTRAINT quality_reports_rules_version_positive CHECK (rules_version > 0),
  CONSTRAINT quality_reports_judge_format CHECK (judge_model_key IS NULL OR judge_model_key ~ '^(sarvam|groq|gemini|mock):[A-Za-z0-9._/-]{1,100}$'),
  CONSTRAINT quality_reports_report_object CHECK (jsonb_typeof(report) = 'object'),
  CONSTRAINT quality_reports_report_size CHECK (octet_length(report::text) <= 65536),
  CONSTRAINT quality_reports_retention_max CHECK (expires_at <= created_at + interval '7 days')
);
CREATE INDEX quality_reports_expires_idx ON quality_reports (expires_at);

-- Retention now also covers quality reports. The result gains a column, so the function is recreated
-- (services/db/retention.ts reads the new count).
DROP FUNCTION delete_expired_rows();
CREATE FUNCTION delete_expired_rows()
RETURNS TABLE (steps_deleted bigint, runs_deleted bigint, sessions_deleted bigint, quality_reports_deleted bigint)
LANGUAGE plpgsql
AS $$
DECLARE
  deleted_steps bigint;
  deleted_runs bigint;
  deleted_sessions bigint;
  deleted_reports bigint;
BEGIN
  DELETE FROM ai_steps WHERE expires_at <= now();
  GET DIAGNOSTICS deleted_steps = ROW_COUNT;
  DELETE FROM ai_runs WHERE expires_at <= now();
  GET DIAGNOSTICS deleted_runs = ROW_COUNT;
  DELETE FROM sessions WHERE expires_at <= now();
  GET DIAGNOSTICS deleted_sessions = ROW_COUNT;
  DELETE FROM quality_reports WHERE expires_at <= now();
  GET DIAGNOSTICS deleted_reports = ROW_COUNT;
  RETURN QUERY SELECT deleted_steps, deleted_runs, deleted_sessions, deleted_reports;
END;
$$;

-- 4. Evaluation results (P2-M4). Synthetic inputs only, so no expiry.
CREATE TABLE eval_runs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tier text NOT NULL,
  git_sha text NOT NULL,
  catalog_version integer NOT NULL,
  repeats smallint NOT NULL,
  status text NOT NULL DEFAULT 'running',
  budget_usd numeric(8, 2) NOT NULL,
  cost_usd numeric(8, 2) NOT NULL DEFAULT 0,
  summary jsonb,
  started_at timestamptz NOT NULL DEFAULT now(),
  finished_at timestamptz,
  CONSTRAINT eval_runs_tier_valid CHECK (tier IN ('replay', 'smoke', 'release')),
  CONSTRAINT eval_runs_git_sha_format CHECK (git_sha ~ '^[0-9a-f]{7,40}$'),
  CONSTRAINT eval_runs_catalog_version_positive CHECK (catalog_version > 0),
  CONSTRAINT eval_runs_repeats_range CHECK (repeats BETWEEN 1 AND 5),
  CONSTRAINT eval_runs_release_repeats CHECK (tier <> 'release' OR repeats >= 3),
  CONSTRAINT eval_runs_status_valid CHECK (status IN ('running', 'succeeded', 'failed', 'cancelled')),
  CONSTRAINT eval_runs_finished_when_done CHECK ((status = 'running') = (finished_at IS NULL)),
  CONSTRAINT eval_runs_money_not_negative CHECK (budget_usd > 0 AND cost_usd >= 0),
  CONSTRAINT eval_runs_summary_object CHECK (summary IS NULL OR jsonb_typeof(summary) = 'object')
);

CREATE TABLE eval_results (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  run_id uuid NOT NULL REFERENCES eval_runs (id) ON DELETE CASCADE,
  case_id text NOT NULL,
  variant text NOT NULL DEFAULT '',
  task text NOT NULL,
  model_key text NOT NULL,
  judge_model_key text,
  rep smallint NOT NULL,
  passed boolean NOT NULL,
  score smallint,
  first_try_valid real,
  latency_ms integer,
  input_tokens integer,
  output_tokens integer,
  cost_usd numeric(8, 4),
  checks jsonb NOT NULL,
  output jsonb,
  judge jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT eval_results_unique UNIQUE (run_id, case_id, variant, model_key, rep),
  CONSTRAINT eval_results_case_id_format CHECK (case_id ~ '^(QC|HO)-[0-9]{2}$'),
  CONSTRAINT eval_results_variant_format CHECK (variant ~ '^[A-Z]?$'),
  CONSTRAINT eval_results_task_valid CHECK (task IN ('outline', 'slides', 'chat', 'judge')),
  CONSTRAINT eval_results_model_format CHECK (model_key ~ '^(sarvam|groq|gemini|mock):[A-Za-z0-9._/-]{1,100}$'),
  CONSTRAINT eval_results_judge_format CHECK (judge_model_key IS NULL OR judge_model_key ~ '^(sarvam|groq|gemini|mock):[A-Za-z0-9._/-]{1,100}$'),
  -- Decision D21: a judge never scores its own provider's output. Judge calibration (task 'judge') is the
  -- exception: it measures self-preference on purpose (08 §5.3).
  CONSTRAINT eval_results_cross_provider_judge CHECK (
    judge_model_key IS NULL OR task = 'judge' OR split_part(judge_model_key, ':', 1) <> split_part(model_key, ':', 1)),
  CONSTRAINT eval_results_rep_range CHECK (rep BETWEEN 1 AND 5),
  CONSTRAINT eval_results_score_range CHECK (score IS NULL OR score BETWEEN 0 AND 100),
  CONSTRAINT eval_results_rate_range CHECK (first_try_valid IS NULL OR first_try_valid BETWEEN 0 AND 1),
  CONSTRAINT eval_results_counts_not_negative CHECK (
    coalesce(latency_ms, 0) >= 0 AND coalesce(input_tokens, 0) >= 0 AND coalesce(output_tokens, 0) >= 0 AND coalesce(cost_usd, 0) >= 0),
  CONSTRAINT eval_results_checks_array CHECK (jsonb_typeof(checks) = 'array')
);
CREATE INDEX eval_results_run_task_idx ON eval_results (run_id, task, model_key);
