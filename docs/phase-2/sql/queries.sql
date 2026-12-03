-- Queries Phase 2 needs. Run after example_data.sql (before constraint_tests.sql, which deletes data).

-- P1 · Which models ran in the last 7 days, how often users pinned a model, and how often Auto fell back.
SELECT provider, model_key, count(*) AS runs,
       round(100.0 * avg((model_selection = 'pinned')::int), 1) AS pinned_pct,
       round(100.0 * avg((fallback_model_key IS NOT NULL)::int), 1) AS fallback_pct
FROM ai_runs
WHERE model_key IS NOT NULL AND created_at > now() - interval '7 days'
GROUP BY provider, model_key
ORDER BY runs DESC;

-- P2 · The latest quality report for a deck (the Quality tab), and whether it matches the deck's version.
--      In the example data the deck has moved on since the check, so up_to_date is false (mock P2-07, state 7).
SELECT q.score, q.judge_model_key, q.deck_version, d.version AS deck_version_now, q.deck_version = d.version AS up_to_date
FROM quality_reports q JOIN decks d ON d.id = q.deck_id
WHERE q.deck_id = 'deck_q3roadmap001' AND q.expires_at > now()
ORDER BY q.deck_version DESC
LIMIT 1;

-- P3 · Scorecard: passed repeats per case and model, and the blocking gate (≥ 2 of 3) for one task.
SELECT case_id, model_key, count(*) FILTER (WHERE passed) AS passed_repeats, count(*) AS repeats,
       count(*) FILTER (WHERE passed) >= 2 AS passes_gate
FROM eval_results
WHERE run_id = '30000000-0000-0000-0000-000000000014' AND task = 'chat'
GROUP BY case_id, model_key
ORDER BY case_id, passed_repeats DESC, model_key;

-- P4 · Per model and task: mean score, p95 latency, first-try validity and cost (inputs to 08 §3.4).
SELECT task, model_key, round(avg(score), 1) AS mean_score,
       percentile_cont(0.95) WITHIN GROUP (ORDER BY latency_ms) AS p95_latency_ms,
       round(avg(first_try_valid)::numeric, 3) AS first_try_valid, sum(cost_usd) AS cost_usd
FROM eval_results
WHERE run_id = '30000000-0000-0000-0000-000000000014' AND task <> 'judge'
GROUP BY task, model_key
ORDER BY task, mean_score DESC;
