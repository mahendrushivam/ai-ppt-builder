-- Negative tests: every statement must FAIL. Run after 001 + 002.
-- Each is wrapped in a DO block that raises if the insert unexpectedly succeeds.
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

SELECT expect_fail('bad deck id format',
  $q$INSERT INTO decks (id, owner_id, title, theme_id) VALUES ('deck_XY', '00000000-0000-0000-0000-0000000000a1', 't', 'paper')$q$);
SELECT expect_fail('server deck without snapshot',
  $q$INSERT INTO decks (id, owner_id, title, theme_id, storage_mode) VALUES ('deck_abcdefabcdef', '00000000-0000-0000-0000-0000000000a1', 't', 'paper', 'server')$q$);
SELECT expect_fail('generate run without outline',
  $q$INSERT INTO ai_runs (owner_id, deck_id, kind, request, request_schema, model, app_version) VALUES ('00000000-0000-0000-0000-0000000000a1', 'deck_q3roadmap001', 'generate', '{}', 'x@1', 'm', 'v')$q$);
SELECT expect_fail('finished run still running',
  $q$INSERT INTO ai_runs (owner_id, deck_id, kind, request, request_schema, model, app_version, finished_at) VALUES ('00000000-0000-0000-0000-0000000000a1', 'deck_q3roadmap001', 'chat', '{}', 'x@1', 'm', 'v', now())$q$);
SELECT expect_fail('failed run without error code',
  $q$INSERT INTO ai_runs (owner_id, deck_id, kind, request, request_schema, model, app_version, status, finished_at) VALUES ('00000000-0000-0000-0000-0000000000a1', 'deck_q3roadmap001', 'chat', '{}', 'x@1', 'm', 'v', 'failed', now())$q$);
SELECT expect_fail('chat round 5 (MAX_ROUNDS = 4)',
  $q$INSERT INTO ai_steps (run_id, seq, kind, round) VALUES ('10000000-0000-0000-0000-000000000004', 99, 'chat_round', 5)$q$);
SELECT expect_fail('tool_call step without parent round',
  $q$INSERT INTO ai_steps (run_id, seq, kind) VALUES ('10000000-0000-0000-0000-000000000004', 98, 'tool_call')$q$);
SELECT expect_fail('duplicate step seq in run',
  $q$INSERT INTO ai_steps (run_id, seq, kind, round) VALUES ('10000000-0000-0000-0000-000000000004', 0, 'chat_round', 3)$q$);
SELECT expect_fail('valid output without parsed json',
  $q$INSERT INTO ai_step_outputs (step_id, tool_name, schema_name, schema_version, raw_arguments, validation_status) VALUES ('20000000-0000-0000-0000-000000000031', 'update_slide', 'tool.update_slide', 1, '{}', 'valid')$q$);
SELECT expect_fail('schema_invalid output with parsed json',
  $q$INSERT INTO ai_step_outputs (step_id, tool_name, schema_name, schema_version, raw_arguments, parsed, validation_status) VALUES ('20000000-0000-0000-0000-000000000031', 'update_slide', 'tool.update_slide', 1, '{}', '{}', 'schema_invalid')$q$);
SELECT expect_fail('unregistered schema version',
  $q$INSERT INTO ai_step_outputs (step_id, tool_name, schema_name, schema_version, raw_arguments, validation_status) VALUES ('20000000-0000-0000-0000-000000000031', 'update_slide', 'tool.update_slide', 7, 'x', 'invalid_json')$q$);
SELECT expect_fail('second final output for one step',
  $q$INSERT INTO ai_step_outputs (step_id, tool_name, schema_name, schema_version, raw_arguments, validation_status, is_final) VALUES ('20000000-0000-0000-0000-000000000031', 'update_slide', 'tool.update_slide', 1, 'x', 'invalid_json', true)$q$);
SELECT expect_fail('operation without emitted outcome',
  $q$INSERT INTO ai_step_outputs (step_id, tool_name, schema_name, schema_version, raw_arguments, parsed, validation_status, operation) VALUES ('20000000-0000-0000-0000-000000000031', 'update_slide', 'tool.update_slide', 1, '{}', '{}', 'valid', '{"type":"slide.delete"}')$q$);
SELECT expect_fail('client outcome for never-emitted output',
  $q$INSERT INTO ai_step_outputs (step_id, tool_name, schema_name, schema_version, raw_arguments, validation_status, server_outcome, client_outcome) VALUES ('20000000-0000-0000-0000-000000000031', 'update_slide', 'tool.update_slide', 1, 'x', 'invalid_json', 'not_emitted', 'applied')$q$);
SELECT expect_fail('outline with 13th slide (maxSlides 12)',
  $q$INSERT INTO outline_items (outline_id, position, item_key, title, layout, visual) VALUES ('40000000-0000-0000-0000-000000000001', 12, gen_random_uuid(), 't', 'content', 'none')$q$);
SELECT expect_fail('unknown layout in outline',
  $q$INSERT INTO outline_items (outline_id, position, item_key, title, layout, visual) VALUES ('40000000-0000-0000-0000-000000000001', 9, gen_random_uuid(), 't', 'freeform', 'none')$q$);
SELECT expect_fail('AI deck op without run id',
  $q$INSERT INTO deck_operations (deck_id, version, operation, source) VALUES ('deck_q3roadmap001', 1, '{"type":"slide.move"}', 'ai_chat')$q$);
SELECT expect_fail('chat message over 4000 chars',
  $q$INSERT INTO chat_messages (deck_id, seq, kind, text) VALUES ('deck_q3roadmap001', 50, 'user', repeat('x', 4001))$q$);
SELECT expect_fail('image cache found without result',
  $q$INSERT INTO image_search_cache (normalized_query, status, expires_at) VALUES ('q', 'found', now())$q$);

-- Cascade: deleting a deck removes its whole execution history.
BEGIN;
DELETE FROM decks WHERE id = 'deck_q3roadmap001';
SELECT 'ok   cascade → remaining runs: ' || count(*) FROM ai_runs;
SELECT 'ok   cascade → remaining outputs: ' || count(*) FROM ai_step_outputs;
ROLLBACK;
