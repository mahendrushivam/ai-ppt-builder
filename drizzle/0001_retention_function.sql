-- Deletes expired rows and reports how many were removed (decision D4: AI data is kept at most 7 days).
-- The single place retention is implemented: the app calls it opportunistically (at most once an hour)
-- and `npm run db:retention` calls it on demand. Steps of deleted runs go with them (ON DELETE CASCADE);
-- steps_deleted counts only steps that expired on their own.
CREATE OR REPLACE FUNCTION delete_expired_rows()
RETURNS TABLE (steps_deleted bigint, runs_deleted bigint, sessions_deleted bigint)
LANGUAGE plpgsql
AS $$
DECLARE
  deleted_steps bigint;
  deleted_runs bigint;
  deleted_sessions bigint;
BEGIN
  DELETE FROM ai_steps WHERE expires_at <= now();
  GET DIAGNOSTICS deleted_steps = ROW_COUNT;
  DELETE FROM ai_runs WHERE expires_at <= now();
  GET DIAGNOSTICS deleted_runs = ROW_COUNT;
  DELETE FROM sessions WHERE expires_at <= now();
  GET DIAGNOSTICS deleted_sessions = ROW_COUNT;
  RETURN QUERY SELECT deleted_steps, deleted_runs, deleted_sessions;
END;
$$;
