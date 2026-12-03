-- =============================================================================
-- Queries the schema must answer. Q1–Q4 are used by product features; Q5–Q9 by
-- quality/ops dashboards. All run against 002_example_trace.sql in CI.
-- =============================================================================

-- Q1 (UX-12/15) Activity timeline of the latest run of a deck — "what did the AI do?"
\echo '--- Q1 activity timeline of latest chat run'
SELECT t.seq, repeat('  ', CASE WHEN t.parent_step_id IS NULL THEN 0 ELSE 1 END) || t.kind AS step,
       t.status, t.round, t.outline_index, t.result_slide_id, t.tool_name, t.validation_status, t.client_outcome,
       t.duration_ms
FROM ai_step_timeline t
WHERE t.run_id = (SELECT id FROM ai_runs WHERE deck_id = 'deck_q3roadmap001' AND kind = 'chat'
                  ORDER BY started_at DESC LIMIT 1)
ORDER BY t.seq;

-- Q2 (UX-15) Resume banner: which outline items of the latest approved outline still have no slide?
--      An item is done if ANY generate run for that outline produced a succeeded step for it.
\echo '--- Q2 outline items still missing a slide'
WITH latest AS (
  SELECT id FROM outlines WHERE deck_id = 'deck_q3roadmap001' AND approved_at IS NOT NULL
  ORDER BY approved_at DESC LIMIT 1
)
SELECT i.position, i.title,
       bool_or(s.status = 'succeeded') AS generated
FROM outline_items i
JOIN latest l ON l.id = i.outline_id
LEFT JOIN ai_runs r  ON r.outline_id = i.outline_id AND r.kind = 'generate'
LEFT JOIN ai_steps s ON s.run_id = r.id AND s.kind = 'slide_generate' AND s.outline_item_key = i.item_key
GROUP BY i.position, i.title
ORDER BY i.position;

-- Q3 (UX-16) Quota check before starting a run.
\echo '--- Q3 today usage'
SELECT * FROM owner_daily_usage
WHERE owner_id = '00000000-0000-0000-0000-0000000000a1' AND day_utc = (now() AT TIME ZONE 'UTC')::date;

-- Q4 (UX-6) How much do users change the AI outline before approving it? (per item field)
\echo '--- Q4 outline edits: AI draft v1 vs approved version'
SELECT a.position,
       a.title <> b.title       AS title_changed,
       a.layout <> b.layout     AS layout_changed,
       a.visual <> b.visual     AS visual_changed,
       a.key_points <> b.key_points AS points_changed
FROM outlines d
JOIN outlines ap ON ap.lineage_id = d.lineage_id AND ap.approved_at IS NOT NULL
JOIN outline_items a ON a.outline_id = d.id
JOIN outline_items b ON b.outline_id = ap.id AND b.item_key = a.item_key
WHERE d.origin = 'ai_draft' AND d.deck_id = 'deck_q3roadmap001'
ORDER BY a.position;

-- Q5 Schema response quality: first-attempt validity and failure reasons per schema version.
\echo '--- Q5 validation outcome by schema and attempt'
SELECT o.schema_name, o.schema_version, c.attempt, o.validation_status, count(*) AS n
FROM ai_step_outputs o
JOIN ai_model_calls c ON c.id = o.model_call_id
GROUP BY 1, 2, 3, 4
ORDER BY 1, 2, 3, 4;

-- Q6 Step reliability & latency by kind (p50/p95).
\echo '--- Q6 step success rate and latency'
SELECT kind,
       count(*)                                                   AS steps,
       round(avg((status = 'succeeded')::int) * 100, 1)           AS success_pct,
       percentile_cont(0.5)  WITHIN GROUP (ORDER BY EXTRACT(EPOCH FROM finished_at - started_at) * 1000) AS p50_ms,
       percentile_cont(0.95) WITHIN GROUP (ORDER BY EXTRACT(EPOCH FROM finished_at - started_at) * 1000) AS p95_ms
FROM ai_steps
WHERE finished_at IS NOT NULL
GROUP BY kind ORDER BY kind;

-- Q7 AI edits lost to conflicts (the "your edits win" guard firing) — UX-7 signal.
\echo '--- Q7 client outcomes of emitted operations'
SELECT o.tool_name, o.client_outcome, count(*)
FROM ai_step_outputs o
WHERE o.server_outcome = 'emitted'
GROUP BY 1, 2 ORDER BY 1, 2;

-- Q8 Most common validation errors (feeds prompt/schema fixes).
\echo '--- Q8 top validation error messages'
SELECT o.schema_name, e ->> 'message' AS message, count(*)
FROM ai_step_outputs o, jsonb_array_elements(o.validation_errors) e
GROUP BY 1, 2 ORDER BY 3 DESC LIMIT 20;

-- Q9 Stale-run sweeper (cron every minute). Vercel maxDuration is 300 s.
\echo '--- Q9 sweeper (dry run)'
SELECT id, kind, heartbeat_at FROM ai_runs
WHERE status = 'running' AND heartbeat_at < now() - interval '6 minutes';
-- UPDATE ai_runs SET status = 'abandoned', finished_at = heartbeat_at
-- WHERE status = 'running' AND heartbeat_at < now() - interval '6 minutes';
