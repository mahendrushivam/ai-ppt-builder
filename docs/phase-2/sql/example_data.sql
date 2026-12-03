-- Example rows for the Phase 2 tables. Run after drizzle/0000–0003 and 0004_phase2_proposal.sql.
INSERT INTO users (id, email, name, password_hash) VALUES
  ('00000000-0000-0000-0000-0000000000a1', 'priya-example-user', 'Priya Sharma', 'scrypt$example');
INSERT INTO decks (id, user_id, doc, created_with, last_edit_source) VALUES
  ('deck_q3roadmap001', '00000000-0000-0000-0000-0000000000a1', '{"id":"deck_q3roadmap001","title":"Q3 Product Roadmap"}', 'ai', 'ai');

-- A run from before Phase 2 (no model recorded) stays valid.
INSERT INTO ai_runs (id, user_id, deck_id, kind, status, request, finished_at) VALUES
  ('10000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-0000000000a1', 'deck_q3roadmap001', 'outline', 'succeeded', '{}', now());
-- Generation with Auto that switched provider (sticky fallback, D19).
INSERT INTO ai_runs (id, user_id, deck_id, kind, status, request, finished_at, model_key, model_selection, fallback_model_key) VALUES
  ('10000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-0000000000a1', 'deck_q3roadmap001', 'generate', 'succeeded', '{}', now(),
   'groq:openai/gpt-oss-120b', 'auto', 'gemini:gemini-2.5-flash');
-- A chat turn on a pinned model.
INSERT INTO ai_runs (id, user_id, deck_id, kind, status, request, finished_at, model_key, model_selection) VALUES
  ('10000000-0000-0000-0000-000000000003', '00000000-0000-0000-0000-0000000000a1', 'deck_q3roadmap001', 'chat', 'succeeded', '{}', now(),
   'sarvam:sarvam-105b', 'pinned');
-- The quality judge run and its step.
INSERT INTO ai_runs (id, user_id, deck_id, kind, status, request, finished_at, model_key, model_selection) VALUES
  ('10000000-0000-0000-0000-000000000004', '00000000-0000-0000-0000-0000000000a1', 'deck_q3roadmap001', 'quality', 'succeeded', '{}', now(),
   'gemini:gemini-2.5-pro', 'auto');
INSERT INTO ai_steps (run_id, seq, kind, status, dump) VALUES
  ('10000000-0000-0000-0000-000000000004', 0, 'quality_review', 'succeeded',
   '{"v":1,"label":"Reviewing the deck","model":"gemini:gemini-2.5-pro","usage":{"inputTokens":5210,"outputTokens":640},"latencyMs":8400}');

INSERT INTO user_settings (user_id, ai_default, ai_per_task) VALUES
  ('00000000-0000-0000-0000-0000000000a1', 'auto', '{"chat":"sarvam:sarvam-105b"}');

INSERT INTO quality_reports (deck_id, user_id, deck_version, run_id, score, rules_version, judge_model_key, report) VALUES
  ('deck_q3roadmap001', '00000000-0000-0000-0000-0000000000a1', 12, '10000000-0000-0000-0000-000000000004', 78, 1, 'gemini:gemini-2.5-pro',
   '{"v":1,"score":78,"issues":[{"ruleId":"R09","severity":"major","slideId":"slide_abcdefabcdef"}]}');

INSERT INTO eval_runs (id, tier, git_sha, catalog_version, repeats, status, budget_usd, cost_usd, finished_at) VALUES
  ('30000000-0000-0000-0000-000000000014', 'release', 'a1b2c3d', 7, 3, 'succeeded', 50, 23.60, now());
INSERT INTO eval_results (run_id, case_id, variant, task, model_key, judge_model_key, rep, passed, score, first_try_valid, latency_ms, input_tokens, output_tokens, cost_usd, checks)
SELECT '30000000-0000-0000-0000-000000000014', c, '', t, m, j, r, p, s, 0.95, l, 4100, 600, 0.002, '[{"id":"only-slide-3","passed":true}]'
FROM (VALUES
  ('QC-07', 'chat', 'groq:openai/gpt-oss-120b', 'gemini:gemini-2.5-pro', true, 88, 5800),
  ('QC-07', 'chat', 'sarvam:sarvam-105b', 'gemini:gemini-2.5-pro', true, 86, 8900),
  ('QC-07', 'chat', 'groq:llama-3.3-70b-versatile', 'gemini:gemini-2.5-pro', false, 61, 2100),
  ('QC-02', 'slides', 'gemini:gemini-2.5-flash', 'groq:openai/gpt-oss-120b', true, 84, 4100)
) AS v(c, t, m, j, p, s, l)
CROSS JOIN generate_series(1, 3) AS r;
-- Llama passed QC-07 in 1 of 3 repeats (as in mock P2-06).
UPDATE eval_results SET passed = true WHERE model_key = 'groq:llama-3.3-70b-versatile' AND rep = 1;
-- Judge calibration may use a same-provider judge on purpose (self-preference check, 08 §5.3).
INSERT INTO eval_results (run_id, case_id, task, model_key, judge_model_key, rep, passed, score, checks) VALUES
  ('30000000-0000-0000-0000-000000000014', 'QC-14', 'judge', 'gemini:gemini-2.5-pro', 'gemini:gemini-2.5-pro', 1, true, 91, '[]');
