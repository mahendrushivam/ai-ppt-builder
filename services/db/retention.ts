import "server-only";
import { type SQL, sql } from "drizzle-orm";
import type { PgColumn } from "drizzle-orm/pg-core";
import type { Database } from "./client";

export type RetentionResult = { stepsDeleted: number; runsDeleted: number; sessionsDeleted: number };

/** Deletes expired AI data and sessions via the `delete_expired_rows()` SQL function (migration 0001). */
export async function deleteExpiredRows(db: Database): Promise<RetentionResult> {
  const result = await db.execute<{ steps_deleted: string; runs_deleted: string; sessions_deleted: string }>(
    sql`select * from delete_expired_rows()`,
  );
  const [row] = result.rows;
  // bigint counts arrive as strings from the pg driver.
  return {
    stepsDeleted: Number(row.steps_deleted),
    runsDeleted: Number(row.runs_deleted),
    sessionsDeleted: Number(row.sessions_deleted),
  };
}

const HOUR_MS = 60 * 60 * 1000;
let lastCleanupAt: number | null = null;

/**
 * Runs the cleanup at most once an hour per server process, for callers on a hot path (the AI
 * routes call this when a run starts). Best-effort: a failure is logged and never reaches the user.
 * Returns whether a cleanup was attempted.
 */
export async function deleteExpiredRowsAtMostHourly(db: Database, now: number = Date.now()): Promise<boolean> {
  if (lastCleanupAt !== null && now - lastCleanupAt < HOUR_MS) return false;
  // Claimed before awaiting, so concurrent requests don't all start a cleanup.
  lastCleanupAt = now;
  try {
    const result = await deleteExpiredRows(db);
    const total = result.stepsDeleted + result.runsDeleted + result.sessionsDeleted;
    if (total > 0) console.info("Deleted expired rows:", result);
  } catch (error) {
    console.error("Deleting expired rows failed:", error);
  }
  return true;
}

/** Reads of AI data add this condition, so expired rows are never returned even before cleanup runs. */
export function notExpired(expiresAt: PgColumn): SQL {
  return sql`${expiresAt} > now()`;
}

/** Test hook: forgets when the last cleanup ran. */
export function resetCleanupThrottle(): void {
  lastCleanupAt = null;
}
