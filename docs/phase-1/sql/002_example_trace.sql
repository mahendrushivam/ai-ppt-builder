-- =============================================================================
-- Example trace: one planning session end-to-end, exactly as the current code
-- behaves. Used to prove the schema can represent every path, and as test data
-- for the queries in 003_queries.sql.
--
--   1. outline run  — first create_outline call has 5 slides for a 4-slide request
--                      (rule_rejected) → correction call succeeds.
--   2. user edits the outline (renames item 3, switches its visual to chart) → v2.
--   3. generate run — slides 1,2,4 succeed; slide 3 fails twice (chart series
--                      mismatch, then layout ≠ outline) → run 'partial'.
--   4. retry run    — parent = generate run, regenerates outline index 2 → ok.
--   5. chat run     — round 1: update_slide ×2 (one skipped client-side because
--                      the user was editing that slide = conflict); round 2: reply.
-- =============================================================================
BEGIN;

INSERT INTO owners (id, kind) VALUES ('00000000-0000-0000-0000-0000000000a1', 'anonymous');

INSERT INTO content_blobs (sha256, kind, body) VALUES
  (sha256('outline.system v1'), 'system_prompt', 'You plan presentations. Call create_outline ...'),
  (sha256('slide.system v1'),   'system_prompt', 'You write one slide of a presentation at a time ...'),
  (sha256('chat.system v1'),    'system_prompt', 'You edit an existing presentation ...'),
  (sha256('deck ctx @5'),       'deck_context',  'Deck title: "Q3 Roadmap"\nTheme: paper\nSlides: 4\n1. id=slide_aaaaaaaaaaaa ...');

INSERT INTO schema_versions (name, version, json_schema, zod_hash) VALUES
  ('outline',           1, '{"type":"object"}', 'h-outline-1'),
  ('slide_input',       1, '{"type":"object"}', 'h-slide-1'),
  ('tool.update_slide', 1, '{"type":"object"}', 'h-upd-1');

INSERT INTO prompt_versions (id, name, version, template_sha256) VALUES
  ('outline.system@1', 'outline.system', 1, sha256('outline.system v1')),
  ('slide.system@1',   'slide.system',   1, sha256('slide.system v1')),
  ('chat.system@1',    'chat.system',    1, sha256('chat.system v1'));

INSERT INTO decks (id, owner_id, title, theme_id)
VALUES ('deck_q3roadmap001', '00000000-0000-0000-0000-0000000000a1', 'Untitled presentation', 'paper');

-- ---------------------------------------------------------------- 1. outline run
INSERT INTO ai_runs (id, owner_id, deck_id, kind, request, request_schema, generation_settings, model, app_version,
                     started_at)
VALUES ('10000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-0000000000a1', 'deck_q3roadmap001',
        'outline', '{"prompt":"Our Q3 product roadmap for the leadership team","slideCount":4}', 'outline_request@1',
        '{"tone":"formal","audience":"leadership","density":"brief","language":"en"}',
        'sarvam-105b', 'abc1234', now() - interval '10 minutes');

INSERT INTO ai_steps (id, run_id, seq, kind, status, attempts, started_at, finished_at)
VALUES ('20000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000001', 0, 'outline_draft',
        'succeeded', 2, now() - interval '10 minutes', now() - interval '595 seconds');

INSERT INTO ai_model_calls (id, step_id, attempt, purpose, model, prompt_version_id, tool_choice, tools_offered,
                            reasoning_effort, max_tokens, http_status, finish_reason, tool_call_count, latency_ms,
                            time_to_first_chunk_ms)
VALUES
  ('30000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000001', 1, 'initial', 'sarvam-105b',
   'outline.system@1', 'create_outline', '{create_outline}', 'off', 4096, 200, 'tool_calls', 1, 2600, 900),
  ('30000000-0000-0000-0000-000000000002', '20000000-0000-0000-0000-000000000001', 2, 'correction', 'sarvam-105b',
   'outline.system@1', 'create_outline', '{create_outline}', 'off', 4096, 200, 'tool_calls', 1, 2100, 700);

INSERT INTO ai_step_outputs (step_id, model_call_id, tool_name, schema_name, schema_version, raw_arguments, parsed,
                             validation_status, validation_errors, feedback_to_model, server_outcome, is_final)
VALUES
  ('20000000-0000-0000-0000-000000000001', '30000000-0000-0000-0000-000000000001', 'create_outline', 'outline', 1,
   '{"deckTitle":"Q3 Roadmap","slides":[{},{},{},{},{}]}', '{"deckTitle":"Q3 Roadmap","slides":[{},{},{},{},{}]}',
   'rule_rejected', '[{"path":"slides","message":"The outline must have exactly 4 slides, but it has 5."}]',
   'Error: The outline must have exactly 4 slides, but it has 5. Call create_outline again with corrected arguments.',
   'not_emitted', false),
  ('20000000-0000-0000-0000-000000000001', '30000000-0000-0000-0000-000000000002', 'create_outline', 'outline', 1,
   '{"deckTitle":"Q3 Roadmap","slides":[...4 items...]}', '{"deckTitle":"Q3 Roadmap","slides":[{},{},{},{}]}',
   'valid', NULL, NULL, 'not_emitted', true);

INSERT INTO outlines (id, deck_id, lineage_id, version, origin, source_run_id, deck_title, schema_version)
VALUES ('40000000-0000-0000-0000-000000000001', 'deck_q3roadmap001', '4a000000-0000-0000-0000-000000000001', 1,
        'ai_draft', '10000000-0000-0000-0000-000000000001', 'Q3 Roadmap', 1);
INSERT INTO outline_items (outline_id, position, item_key, title, layout, key_points, visual) VALUES
  ('40000000-0000-0000-0000-000000000001', 0, 'a0000000-0000-0000-0000-000000000000', 'Q3 Roadmap',        'title',      '[]', 'none'),
  ('40000000-0000-0000-0000-000000000001', 1, 'a0000000-0000-0000-0000-000000000001', 'Where we are',      'content',    '["Shipped v2","NPS 41"]', 'image'),
  ('40000000-0000-0000-0000-000000000001', 2, 'a0000000-0000-0000-0000-000000000002', 'Priorities',        'two-column', '["Growth","Platform"]', 'table'),
  ('40000000-0000-0000-0000-000000000001', 3, 'a0000000-0000-0000-0000-000000000003', 'Asks',              'content',    '["2 hires","Budget"]', 'none');

UPDATE ai_runs SET status = 'succeeded', model_call_count = 2, finished_at = now() - interval '595 seconds'
WHERE id = '10000000-0000-0000-0000-000000000001';

-- ---------------------------------------------------------------- 2. user edits → v2
INSERT INTO outlines (id, deck_id, lineage_id, version, origin, parent_outline_id, deck_title, schema_version, approved_at)
VALUES ('40000000-0000-0000-0000-000000000002', 'deck_q3roadmap001', '4a000000-0000-0000-0000-000000000001', 2,
        'user_edit', '40000000-0000-0000-0000-000000000001', 'Q3 Roadmap', 1, now() - interval '8 minutes');
INSERT INTO outline_items (outline_id, position, item_key, title, layout, key_points, visual)
SELECT '40000000-0000-0000-0000-000000000002', position, item_key,
       CASE WHEN position = 2 THEN 'Q3 priorities by team' ELSE title END, layout, key_points,
       CASE WHEN position = 2 THEN 'chart' ELSE visual END
FROM outline_items WHERE outline_id = '40000000-0000-0000-0000-000000000001';

-- ---------------------------------------------------------------- 3. generate run (partial)
INSERT INTO ai_runs (id, owner_id, deck_id, kind, outline_id, request, request_schema, model, app_version, started_at)
VALUES ('10000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-0000000000a1', 'deck_q3roadmap001',
        'generate', '40000000-0000-0000-0000-000000000002',
        '{"outlineIndexes":[0,1,2,3],"afterSlideId":null}', 'generate_request@1', 'sarvam-105b', 'abc1234',
        now() - interval '8 minutes');

INSERT INTO ai_steps (id, run_id, seq, kind, status, outline_index, outline_item_key, attempts, result_slide_id,
                      error_code, error_detail, started_at, finished_at) VALUES
  ('20000000-0000-0000-0000-000000000010', '10000000-0000-0000-0000-000000000002', 0, 'slide_generate', 'succeeded', 0,
   'a0000000-0000-0000-0000-000000000000', 1, 'slide_aaaaaaaaaaaa', NULL, NULL, now() - interval '480 s', now() - interval '477 s'),
  ('20000000-0000-0000-0000-000000000011', '10000000-0000-0000-0000-000000000002', 1, 'slide_generate', 'succeeded', 1,
   'a0000000-0000-0000-0000-000000000001', 1, 'slide_bbbbbbbbbbbb', NULL, NULL, now() - interval '477 s', now() - interval '471 s'),
  ('20000000-0000-0000-0000-000000000013', '10000000-0000-0000-0000-000000000002', 3, 'slide_generate', 'failed', 2,
   'a0000000-0000-0000-0000-000000000002', 2, NULL, 'incomplete_response',
   'Use the "two-column" layout from the outline, not "content".', now() - interval '471 s', now() - interval '464 s'),
  ('20000000-0000-0000-0000-000000000014', '10000000-0000-0000-0000-000000000002', 4, 'slide_generate', 'succeeded', 3,
   'a0000000-0000-0000-0000-000000000003', 1, 'slide_dddddddddddd', NULL, NULL, now() - interval '464 s', now() - interval '461 s');

-- image_resolve child of slide 2 (seq 2 — steps are numbered in execution order)
INSERT INTO ai_steps (id, run_id, seq, parent_step_id, kind, status, detail, started_at, finished_at)
VALUES ('20000000-0000-0000-0000-000000000012', '10000000-0000-0000-0000-000000000002', 2,
        '20000000-0000-0000-0000-000000000011', 'image_resolve', 'succeeded',
        '{"query":"product team planning","cacheHit":false,"provider":"openverse"}',
        now() - interval '473 s', now() - interval '471 s');

INSERT INTO ai_model_calls (id, step_id, attempt, purpose, model, prompt_version_id, tool_choice, tools_offered,
                            reasoning_effort, max_tokens, http_status, finish_reason, tool_call_count, latency_ms) VALUES
  ('30000000-0000-0000-0000-000000000010', '20000000-0000-0000-0000-000000000010', 1, 'initial',    'sarvam-105b', 'slide.system@1', 'create_slide', '{create_slide}', 'off', 4096, 200, 'tool_calls', 1, 2400),
  ('30000000-0000-0000-0000-000000000011', '20000000-0000-0000-0000-000000000011', 1, 'initial',    'sarvam-105b', 'slide.system@1', 'create_slide', '{create_slide}', 'off', 4096, 200, 'tool_calls', 1, 3900),
  ('30000000-0000-0000-0000-000000000012', '20000000-0000-0000-0000-000000000013', 1, 'initial',    'sarvam-105b', 'slide.system@1', 'create_slide', '{create_slide}', 'off', 4096, 200, 'tool_calls', 1, 3300),
  ('30000000-0000-0000-0000-000000000013', '20000000-0000-0000-0000-000000000013', 2, 'correction', 'sarvam-105b', 'slide.system@1', 'create_slide', '{create_slide}', 'off', 4096, 200, 'tool_calls', 1, 3100),
  ('30000000-0000-0000-0000-000000000014', '20000000-0000-0000-0000-000000000014', 1, 'initial',    'sarvam-105b', 'slide.system@1', 'create_slide', '{create_slide}', 'off', 4096, 200, 'tool_calls', 1, 2500);

INSERT INTO ai_step_outputs (step_id, model_call_id, tool_name, schema_name, schema_version, raw_arguments, parsed,
                             validation_status, validation_errors, feedback_to_model, materialized, operation,
                             server_outcome, client_outcome, client_outcome_at, is_final) VALUES
  ('20000000-0000-0000-0000-000000000010', '30000000-0000-0000-0000-000000000010', 'create_slide', 'slide_input', 1,
   '{"layout":"title","title":"Q3 Roadmap"}', '{"layout":"title","title":"Q3 Roadmap"}', 'valid', NULL, NULL,
   '{"id":"slide_aaaaaaaaaaaa","revision":0}', '{"type":"slide.add","slide":{"id":"slide_aaaaaaaaaaaa"},"afterSlideId":null}',
   'emitted', 'applied', now() - interval '477 s', true),
  ('20000000-0000-0000-0000-000000000011', '30000000-0000-0000-0000-000000000011', 'create_slide', 'slide_input', 1,
   '{"layout":"content","title":"Where we are"}', '{"layout":"content","title":"Where we are"}', 'valid', NULL, NULL,
   '{"id":"slide_bbbbbbbbbbbb","revision":0}', '{"type":"slide.add","slide":{"id":"slide_bbbbbbbbbbbb"},"afterSlideId":"slide_aaaaaaaaaaaa"}',
   'emitted', 'applied', now() - interval '471 s', true),
  ('20000000-0000-0000-0000-000000000013', '30000000-0000-0000-0000-000000000012', 'create_slide', 'slide_input', 1,
   '{"layout":"two-column","columns":[{"blocks":[{"type":"chart","categories":["A","B"],"series":[{"name":"x","values":[1]}]}]}]}',
   NULL, 'schema_invalid',
   '[{"path":"columns.0.blocks.0","message":"Chart series \"x\" has 1 values but there are 2 categories."}]',
   'Error: Invalid arguments: ... Call create_slide again with corrected arguments.', NULL, NULL, 'not_emitted', NULL, NULL, false),
  ('20000000-0000-0000-0000-000000000013', '30000000-0000-0000-0000-000000000013', 'create_slide', 'slide_input', 1,
   '{"layout":"content","title":"Q3 priorities by team"}', '{"layout":"content","title":"Q3 priorities by team"}',
   'rule_rejected', '[{"path":"layout","message":"Use the \"two-column\" layout from the outline, not \"content\"."}]',
   NULL, NULL, NULL, 'not_emitted', NULL, NULL, true),
  ('20000000-0000-0000-0000-000000000014', '30000000-0000-0000-0000-000000000014', 'create_slide', 'slide_input', 1,
   '{"layout":"content","title":"Asks"}', '{"layout":"content","title":"Asks"}', 'valid', NULL, NULL,
   '{"id":"slide_dddddddddddd","revision":0}', '{"type":"slide.add","slide":{"id":"slide_dddddddddddd"},"afterSlideId":"slide_bbbbbbbbbbbb"}',
   'emitted', 'applied', now() - interval '461 s', true);

UPDATE ai_runs SET status = 'partial', model_call_count = 5, operations_emitted = 3,
                   finished_at = now() - interval '460 s'
WHERE id = '10000000-0000-0000-0000-000000000002';

-- ---------------------------------------------------------------- 4. retry run for outline index 2
INSERT INTO ai_runs (id, owner_id, deck_id, kind, trigger, parent_run_id, outline_id, request, request_schema, model,
                     app_version, status, model_call_count, operations_emitted, started_at, finished_at)
VALUES ('10000000-0000-0000-0000-000000000003', '00000000-0000-0000-0000-0000000000a1', 'deck_q3roadmap001',
        'generate', 'retry', '10000000-0000-0000-0000-000000000002', '40000000-0000-0000-0000-000000000002',
        '{"outlineIndexes":[2],"afterSlideId":"slide_bbbbbbbbbbbb"}', 'generate_request@1', 'sarvam-105b', 'abc1234',
        'succeeded', 1, 1, now() - interval '400 s', now() - interval '396 s');
INSERT INTO ai_steps (id, run_id, seq, kind, status, outline_index, outline_item_key, attempts, result_slide_id,
                      started_at, finished_at)
VALUES ('20000000-0000-0000-0000-000000000020', '10000000-0000-0000-0000-000000000003', 0, 'slide_generate',
        'succeeded', 2, 'a0000000-0000-0000-0000-000000000002', 1, 'slide_cccccccccccc',
        now() - interval '400 s', now() - interval '396 s');
INSERT INTO ai_model_calls (id, step_id, attempt, purpose, model, prompt_version_id, tool_choice, tools_offered,
                            reasoning_effort, max_tokens, http_status, http_attempts, finish_reason, tool_call_count, latency_ms)
VALUES ('30000000-0000-0000-0000-000000000020', '20000000-0000-0000-0000-000000000020', 1, 'initial', 'sarvam-105b',
        'slide.system@1', 'create_slide', '{create_slide}', 'off', 4096, 200, 2, 'tool_calls', 1, 3600);  -- one 429 then OK
INSERT INTO ai_step_outputs (step_id, model_call_id, tool_name, schema_name, schema_version, raw_arguments, parsed,
                             validation_status, materialized, operation, server_outcome, client_outcome, is_final)
VALUES ('20000000-0000-0000-0000-000000000020', '30000000-0000-0000-0000-000000000020', 'create_slide', 'slide_input', 1,
        '{"layout":"two-column","title":"Q3 priorities by team"}', '{"layout":"two-column","title":"Q3 priorities by team"}',
        'valid', '{"id":"slide_cccccccccccc"}',
        '{"type":"slide.add","slide":{"id":"slide_cccccccccccc"},"afterSlideId":"slide_bbbbbbbbbbbb"}', 'emitted', 'applied', true);

-- ---------------------------------------------------------------- 5. chat run
INSERT INTO ai_runs (id, owner_id, deck_id, kind, request, request_schema, deck_context_sha256, deck_version_at_start,
                     selected_slide_id, model, app_version, started_at)
VALUES ('10000000-0000-0000-0000-000000000004', '00000000-0000-0000-0000-0000000000a1', 'deck_q3roadmap001', 'chat',
        '{"messages":[{"role":"user","content":"Make slides 2 and 4 more concise"}],"selectedSlideId":"slide_bbbbbbbbbbbb"}',
        'chat_request@1', sha256('deck ctx @5'), 5, 'slide_bbbbbbbbbbbb', 'sarvam-105b', 'abc1234', now() - interval '120 s');

INSERT INTO ai_steps (id, run_id, seq, parent_step_id, kind, status, round, result_slide_id, started_at, finished_at) VALUES
  ('20000000-0000-0000-0000-000000000030', '10000000-0000-0000-0000-000000000004', 0, NULL, 'chat_round', 'succeeded', 1, NULL,
   now() - interval '120 s', now() - interval '104 s'),
  ('20000000-0000-0000-0000-000000000031', '10000000-0000-0000-0000-000000000004', 1, '20000000-0000-0000-0000-000000000030',
   'tool_call', 'succeeded', NULL, 'slide_bbbbbbbbbbbb', now() - interval '105 s', now() - interval '105 s'),
  ('20000000-0000-0000-0000-000000000032', '10000000-0000-0000-0000-000000000004', 2, '20000000-0000-0000-0000-000000000030',
   'tool_call', 'succeeded', NULL, 'slide_dddddddddddd', now() - interval '104 s', now() - interval '104 s'),
  ('20000000-0000-0000-0000-000000000033', '10000000-0000-0000-0000-000000000004', 3, NULL, 'chat_round', 'succeeded', 2, NULL,
   now() - interval '104 s', now() - interval '103 s');

INSERT INTO ai_model_calls (id, step_id, attempt, purpose, model, prompt_version_id, tool_choice, tools_offered,
                            reasoning_effort, max_tokens, http_status, finish_reason, reply_text, tool_call_count,
                            latency_ms, time_to_first_chunk_ms) VALUES
  ('30000000-0000-0000-0000-000000000030', '20000000-0000-0000-0000-000000000030', 1, 'initial', 'sarvam-105b', 'chat.system@1',
   'auto', '{add_slide,update_slide,delete_slide,move_slide,change_layout}', 'low', 4096, 200, 'tool_calls', NULL, 2, 15800, 600),
  ('30000000-0000-0000-0000-000000000031', '20000000-0000-0000-0000-000000000033', 1, 'initial', 'sarvam-105b', 'chat.system@1',
   'auto', '{add_slide,update_slide,delete_slide,move_slide,change_layout}', 'off', 4096, 200, 'stop',
   'I shortened slides 2 and 4.', 0, 700, 300);

INSERT INTO ai_step_outputs (step_id, model_call_id, tool_name, provider_call_id, schema_name, schema_version,
                             raw_arguments, parsed, validation_status, materialized, operation, server_outcome,
                             client_outcome, client_outcome_at, is_final) VALUES
  ('20000000-0000-0000-0000-000000000031', '30000000-0000-0000-0000-000000000030', 'update_slide', 'call_1_0',
   'tool.update_slide', 1, '{"slideId":"slide_bbbbbbbbbbbb","columns":[...]}', '{"slideId":"slide_bbbbbbbbbbbb"}', 'valid',
   '{"columns":[]}', '{"type":"slide.update","slideId":"slide_bbbbbbbbbbbb","baseRevision":0,"patch":{}}', 'emitted',
   'skipped_conflict', now() - interval '100 s', true),   -- user was typing on slide 2
  ('20000000-0000-0000-0000-000000000032', '30000000-0000-0000-0000-000000000030', 'update_slide', 'call_1_1',
   'tool.update_slide', 1, '{"slideId":"slide_dddddddddddd","columns":[...]}', '{"slideId":"slide_dddddddddddd"}', 'valid',
   '{"columns":[]}', '{"type":"slide.update","slideId":"slide_dddddddddddd","baseRevision":0,"patch":{}}', 'emitted',
   'applied', now() - interval '100 s', true);

INSERT INTO ai_run_events (run_id, seq, step_id, type, payload) VALUES
  ('10000000-0000-0000-0000-000000000004', 0, '20000000-0000-0000-0000-000000000030', 'status',    '{"type":"status","phase":"thinking"}'),
  ('10000000-0000-0000-0000-000000000004', 1, '20000000-0000-0000-0000-000000000030', 'status',    '{"type":"status","phase":"applying_changes"}'),
  ('10000000-0000-0000-0000-000000000004', 2, '20000000-0000-0000-0000-000000000031', 'operation', '{"type":"operation"}'),
  ('10000000-0000-0000-0000-000000000004', 3, '20000000-0000-0000-0000-000000000032', 'operation', '{"type":"operation"}'),
  ('10000000-0000-0000-0000-000000000004', 4, '20000000-0000-0000-0000-000000000033', 'message',   '{"type":"message","text":"I shortened slides 2 and 4."}'),
  ('10000000-0000-0000-0000-000000000004', 5, NULL,                                   'done',      '{"type":"done"}');

UPDATE ai_runs SET status = 'succeeded', model_call_count = 2, operations_emitted = 2, finished_at = now() - interval '103 s'
WHERE id = '10000000-0000-0000-0000-000000000004';

INSERT INTO chat_messages (deck_id, seq, kind, text, run_id) VALUES
  ('deck_q3roadmap001', 0, 'user',      'Make slides 2 and 4 more concise', '10000000-0000-0000-0000-000000000004'),
  ('deck_q3roadmap001', 1, 'assistant', 'I shortened slides 2 and 4.',      '10000000-0000-0000-0000-000000000004'),
  ('deck_q3roadmap001', 2, 'notice',    'Skipped a change to slide 2 because you edited it while the AI was working.',
   '10000000-0000-0000-0000-000000000004');

INSERT INTO image_search_cache (normalized_query, status, result, expires_at)
VALUES ('product team planning', 'found', '{"src":"https://example.org/a.jpg","width":1200,"height":800}', now() + interval '30 days');

INSERT INTO ai_feedback (owner_id, run_id, step_id, slide_id, rating, reason)
VALUES ('00000000-0000-0000-0000-0000000000a1', '10000000-0000-0000-0000-000000000003',
        '20000000-0000-0000-0000-000000000020', 'slide_cccccccccccc', 1, NULL);

COMMIT;
