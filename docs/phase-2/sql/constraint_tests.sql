-- Negative tests: every statement must FAIL. Run after example_data.sql. Same helper as docs/phase-1/sql/004_constraint_tests.sql.
CREATE OR REPLACE FUNCTION expect_fail(label text, stmt text) RETURNS void AS $$
BEGIN
  BEGIN
    EXECUTE stmt;
  EXCEPTION WHEN others THEN
    RAISE NOTICE 'ok   % → %', label, SQLERRM;
    RETURN;
  END;
  RAISE EXCEPTION 'FAIL % — statement was accepted', label;
END $$ LANGUAGE plpgsql;

SELECT expect_fail('unknown provider in model key',
  $q$INSERT INTO ai_runs (id, user_id, kind, request, model_key, model_selection) VALUES (gen_random_uuid(), '00000000-0000-0000-0000-0000000000a1', 'chat', '{}', 'openai:gpt-4o', 'auto')$q$);
SELECT expect_fail('model key without selection',
  $q$INSERT INTO ai_runs (id, user_id, kind, request, model_key) VALUES (gen_random_uuid(), '00000000-0000-0000-0000-0000000000a1', 'chat', '{}', 'groq:openai/gpt-oss-120b')$q$);
SELECT expect_fail('pinned model that fell back (D19)',
  $q$INSERT INTO ai_runs (id, user_id, kind, request, model_key, model_selection, fallback_model_key) VALUES (gen_random_uuid(), '00000000-0000-0000-0000-0000000000a1', 'chat', '{}', 'sarvam:sarvam-105b', 'pinned', 'groq:openai/gpt-oss-120b')$q$);
SELECT expect_fail('fallback to the same model',
  $q$INSERT INTO ai_runs (id, user_id, kind, request, model_key, model_selection, fallback_model_key) VALUES (gen_random_uuid(), '00000000-0000-0000-0000-0000000000a1', 'chat', '{}', 'groq:openai/gpt-oss-120b', 'auto', 'groq:openai/gpt-oss-120b')$q$);
SELECT expect_fail('writing the generated provider column',
  $q$INSERT INTO ai_runs (id, user_id, kind, request, provider) VALUES (gen_random_uuid(), '00000000-0000-0000-0000-0000000000a1', 'chat', '{}', 'groq')$q$);
SELECT expect_fail('unknown run kind',
  $q$INSERT INTO ai_runs (id, user_id, kind, request) VALUES (gen_random_uuid(), '00000000-0000-0000-0000-0000000000a1', 'translate', '{}')$q$);
SELECT expect_fail('unknown step kind',
  $q$INSERT INTO ai_steps (run_id, seq, kind, status, dump) VALUES ('10000000-0000-0000-0000-000000000004', 9, 'judge_call', 'succeeded', '{}')$q$);
SELECT expect_fail('user default that is not a catalog key',
  $q$UPDATE user_settings SET ai_default = 'gpt-4o' WHERE user_id = '00000000-0000-0000-0000-0000000000a1'$q$);
SELECT expect_fail('per-task setting for an unknown task',
  $q$UPDATE user_settings SET ai_per_task = '{"images":"auto"}' WHERE user_id = '00000000-0000-0000-0000-0000000000a1'$q$);
SELECT expect_fail('quality score above 100',
  $q$INSERT INTO quality_reports (deck_id, user_id, deck_version, score, rules_version, report) VALUES ('deck_q3roadmap001', '00000000-0000-0000-0000-0000000000a1', 13, 101, 1, '{}')$q$);
SELECT expect_fail('second report for the same deck version',
  $q$INSERT INTO quality_reports (deck_id, user_id, deck_version, score, rules_version, report) VALUES ('deck_q3roadmap001', '00000000-0000-0000-0000-0000000000a1', 12, 80, 1, '{}')$q$);
SELECT expect_fail('quality report kept longer than 7 days (D23)',
  $q$INSERT INTO quality_reports (deck_id, user_id, deck_version, score, rules_version, report, expires_at) VALUES ('deck_q3roadmap001', '00000000-0000-0000-0000-0000000000a1', 14, 80, 1, '{}', now() + interval '8 days')$q$);
SELECT expect_fail('quality report that is not an object',
  $q$INSERT INTO quality_reports (deck_id, user_id, deck_version, score, rules_version, report) VALUES ('deck_q3roadmap001', '00000000-0000-0000-0000-0000000000a1', 15, 80, 1, '[]')$q$);
SELECT expect_fail('release run with 1 repeat',
  $q$INSERT INTO eval_runs (tier, git_sha, catalog_version, repeats, budget_usd) VALUES ('release', 'a1b2c3d', 7, 1, 50)$q$);
SELECT expect_fail('finished eval run still running',
  $q$INSERT INTO eval_runs (tier, git_sha, catalog_version, repeats, budget_usd, finished_at) VALUES ('smoke', 'a1b2c3d', 7, 1, 10, now())$q$);
SELECT expect_fail('bad git sha',
  $q$INSERT INTO eval_runs (tier, git_sha, catalog_version, repeats, budget_usd) VALUES ('smoke', 'main', 7, 1, 10)$q$);
SELECT expect_fail('bad case id',
  $q$INSERT INTO eval_results (run_id, case_id, task, model_key, rep, passed, checks) VALUES ('30000000-0000-0000-0000-000000000014', 'QC-7', 'chat', 'groq:openai/gpt-oss-120b', 1, true, '[]')$q$);
SELECT expect_fail('judge from the same provider on a chat case (D21)',
  $q$INSERT INTO eval_results (run_id, case_id, task, model_key, judge_model_key, rep, passed, checks) VALUES ('30000000-0000-0000-0000-000000000014', 'QC-08', 'chat', 'gemini:gemini-2.5-flash', 'gemini:gemini-2.5-pro', 1, true, '[]')$q$);
SELECT expect_fail('duplicate result for case, model and repeat',
  $q$INSERT INTO eval_results (run_id, case_id, task, model_key, rep, passed, checks) VALUES ('30000000-0000-0000-0000-000000000014', 'QC-07', 'chat', 'sarvam:sarvam-105b', 1, true, '[]')$q$);
SELECT expect_fail('repeat 0',
  $q$INSERT INTO eval_results (run_id, case_id, task, model_key, rep, passed, checks) VALUES ('30000000-0000-0000-0000-000000000014', 'QC-09', 'chat', 'sarvam:sarvam-105b', 0, true, '[]')$q$);
SELECT expect_fail('first-try validity above 1',
  $q$INSERT INTO eval_results (run_id, case_id, task, model_key, rep, passed, first_try_valid, checks) VALUES ('30000000-0000-0000-0000-000000000014', 'QC-09', 'chat', 'sarvam:sarvam-105b', 1, true, 1.2, '[]')$q$);
SELECT expect_fail('checks that are not an array',
  $q$INSERT INTO eval_results (run_id, case_id, task, model_key, rep, passed, checks) VALUES ('30000000-0000-0000-0000-000000000014', 'QC-09', 'chat', 'sarvam:sarvam-105b', 1, true, '{}')$q$);

-- Positive checks: cascades and retention.
DO $$
DECLARE n bigint;
BEGIN
  -- An expired report is removed by delete_expired_rows() and counted.
  INSERT INTO quality_reports (deck_id, user_id, deck_version, score, rules_version, report, created_at, expires_at)
    VALUES ('deck_q3roadmap001', '00000000-0000-0000-0000-0000000000a1', 1, 70, 1, '{}', now() - interval '8 days', now() - interval '1 day');
  SELECT quality_reports_deleted INTO n FROM delete_expired_rows();
  IF n <> 1 THEN RAISE EXCEPTION 'FAIL retention removed % quality reports, expected 1', n; END IF;
  RAISE NOTICE 'ok   retention deletes expired quality reports';

  -- Deleting the judge run keeps the report (run_id is set to null).
  DELETE FROM ai_runs WHERE id = '10000000-0000-0000-0000-000000000004';
  IF (SELECT run_id FROM quality_reports WHERE deck_version = 12) IS NOT NULL THEN RAISE EXCEPTION 'FAIL report kept its run id'; END IF;
  RAISE NOTICE 'ok   deleting the judge run keeps the report';

  -- Deleting the deck deletes its reports and runs.
  DELETE FROM decks WHERE id = 'deck_q3roadmap001';
  IF EXISTS (SELECT 1 FROM quality_reports) OR EXISTS (SELECT 1 FROM ai_runs WHERE deck_id IS NOT NULL) THEN RAISE EXCEPTION 'FAIL deck delete did not cascade'; END IF;
  RAISE NOTICE 'ok   deleting a deck deletes its quality reports';

  -- Deleting an eval run deletes its results.
  DELETE FROM eval_runs WHERE id = '30000000-0000-0000-0000-000000000014';
  IF EXISTS (SELECT 1 FROM eval_results) THEN RAISE EXCEPTION 'FAIL eval results survived their run'; END IF;
  RAISE NOTICE 'ok   deleting an eval run deletes its results';
END $$;
