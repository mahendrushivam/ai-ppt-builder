import "server-only";
import { and, desc, eq, inArray, lt, sql } from "drizzle-orm";
import { z } from "zod";
import {
  type CaseResult,
  caseResultSchema,
  type EvalRunRequest,
  evalRunRequestSchema,
  type EvalRunStatus,
  type RunSummary,
  runSummarySchema,
} from "@/features/evals/schema";
import type { Database } from "./client";
import { evalRuns, MAX_EVAL_RESULTS_BYTES, users } from "./schema";

/*
 * Evaluation runs (Phase 2): written by `npm run eval` (M4) and by runs started from the dashboard (M6), read by the
 * dashboard. Synthetic data, so every signed-in user may read it. Documents are untrusted and validated on read.
 *
 * A dashboard run is a job row: queued → running → succeeded | failed | cancelled | interrupted. The worker
 * (services/evals/worker.ts) claims queued rows, appends results as they arrive and writes the summary at the end.
 */

type Meta = { mode: "mock" | "live"; judgeModel: string; altJudgeModel: string; gitSha: string | null; config: EvalRunRequest | null };

export type EvalRunRow = Meta & {
  id: string;
  createdAt: string;
  status: EvalRunStatus;
  source: "cli" | "dashboard";
  triggeredBy: { id: string; name: string } | null;
  progress: { done: number; total: number };
  summary: RunSummary | null;
  error: string | null;
  startedAt: string | null;
  finishedAt: string | null;
};
export type EvalRun = EvalRunRow & { results: CaseResult[] };

/** How many runs may be waiting at once, across all users (each user has at most one). */
export const MAX_QUEUED_RUNS = 10;
/** A running run whose heartbeat is older than this is treated as stopped. */
export const STALE_AFTER_SECONDS = 90;

/** Results too large for the table lose their slide contents (titles, checks and scores are kept). */
function slim(result: CaseResult): CaseResult {
  return { ...result, output: { operations: result.output.operations, ...(result.output.reply ? { reply: result.output.reply } : {}) } };
}

/** Saves a finished `npm run eval` run. */
export async function saveEvalRun(db: Database, run: Meta & { summary: RunSummary; results: CaseResult[]; startedAt?: Date }): Promise<string> {
  let results = run.results;
  if (JSON.stringify(results).length > MAX_EVAL_RESULTS_BYTES - 1024) results = results.map(slim);
  const [row] = await db
    .insert(evalRuns)
    .values({
      mode: run.mode,
      judgeModel: run.judgeModel,
      altJudgeModel: run.altJudgeModel,
      gitSha: run.gitSha,
      config: run.config,
      summary: run.summary,
      results,
      status: "succeeded",
      source: "cli",
      progressDone: results.length,
      progressTotal: results.length,
      startedAt: run.startedAt ?? null,
      finishedAt: new Date(),
    })
    .returning({ id: evalRuns.id });
  return row.id;
}

// ---------------------------------------------------------------------------
// Jobs (runs started from the dashboard)
// ---------------------------------------------------------------------------

export type QueueOutcome = { ok: true; id: string } | { ok: false; reason: "active" | "queue_full" };

function isUniqueViolation(error: unknown): boolean {
  const cause = error instanceof Error && "cause" in error ? error.cause : error;
  return typeof cause === "object" && cause !== null && "code" in cause && cause.code === "23505";
}

/** Queues a run for a user. At most one queued or running run per user (enforced by a unique index). */
export async function queueEvalRun(db: Database, run: Meta & { userId: string; total: number }): Promise<QueueOutcome> {
  try {
    return await db.transaction(async (tx) => {
      // One lock for the queue, so two requests can't both take the last free place.
      await tx.execute(sql`select pg_advisory_xact_lock(hashtext('eval_runs_queue'))`);
      const [{ count }] = await tx.select({ count: sql<number>`count(*)::int` }).from(evalRuns).where(eq(evalRuns.status, "queued"));
      if (count >= MAX_QUEUED_RUNS) return { ok: false, reason: "queue_full" } as const;
      const [row] = await tx
        .insert(evalRuns)
        .values({
          mode: run.mode,
          judgeModel: run.judgeModel,
          altJudgeModel: run.altJudgeModel,
          gitSha: run.gitSha,
          config: run.config,
          results: [],
          status: "queued",
          source: "dashboard",
          triggeredBy: run.userId,
          progressTotal: run.total,
        })
        .returning({ id: evalRuns.id });
      return { ok: true, id: row.id } as const;
    });
  } catch (error) {
    if (isUniqueViolation(error)) return { ok: false, reason: "active" };
    throw error;
  }
}

export type ClaimedRun = { id: string; config: EvalRunRequest; total: number };

/**
 * Starts the oldest queued run if fewer than `maxRunning` runs are running (across every process, under a lock).
 * Returns null when there's nothing to start or no free place. A queued run with an unreadable config fails.
 */
export async function claimNextEvalRun(db: Database, maxRunning: number): Promise<ClaimedRun | null> {
  return db.transaction(async (tx) => {
    await tx.execute(sql`select pg_advisory_xact_lock(hashtext('eval_runs_queue'))`);
    const [{ running }] = await tx.select({ running: sql<number>`count(*)::int` }).from(evalRuns).where(eq(evalRuns.status, "running"));
    if (running >= maxRunning) return null;
    const [next] = await tx
      .select({ id: evalRuns.id, config: evalRuns.config, total: evalRuns.progressTotal })
      .from(evalRuns)
      .where(eq(evalRuns.status, "queued"))
      .orderBy(evalRuns.createdAt)
      .limit(1);
    if (!next) return null;
    const config = evalRunRequestSchema.safeParse(next.config);
    if (!config.success) {
      await tx.update(evalRuns).set({ status: "failed", error: "The run's settings are invalid.", finishedAt: new Date() }).where(eq(evalRuns.id, next.id));
      return null;
    }
    await tx.update(evalRuns).set({ status: "running", startedAt: new Date(), heartbeatAt: new Date() }).where(eq(evalRuns.id, next.id));
    return { id: next.id, config: config.data, total: next.total };
  });
}

/**
 * Adds one result to a running run and counts it. Returns false when the run is no longer running (it was
 * cancelled or marked interrupted), so the worker stops it. A result that would make the document too large is
 * saved without its slides.
 */
export async function appendEvalResult(db: Database, id: string, result: CaseResult): Promise<boolean> {
  const [row] = await db
    .select({ size: sql<number>`octet_length(${evalRuns.results}::text)` })
    .from(evalRuns)
    .where(eq(evalRuns.id, id));
  const full = JSON.stringify(result);
  const stored = row && row.size + full.length > MAX_EVAL_RESULTS_BYTES - 1024 ? slim(result) : result;
  const updated = await db
    .update(evalRuns)
    .set({
      results: sql`${evalRuns.results} || jsonb_build_array(${JSON.stringify(stored)}::jsonb)`,
      progressDone: sql`least(${evalRuns.progressDone} + 1, ${evalRuns.progressTotal})`,
      heartbeatAt: new Date(),
    })
    .where(and(eq(evalRuns.id, id), eq(evalRuns.status, "running")))
    .returning({ id: evalRuns.id });
  return updated.length > 0;
}

/** Shows the run is still being worked on. False when it is no longer running (cancelled). */
export async function touchEvalRun(db: Database, id: string): Promise<boolean> {
  const updated = await db
    .update(evalRuns)
    .set({ heartbeatAt: new Date() })
    .where(and(eq(evalRuns.id, id), eq(evalRuns.status, "running")))
    .returning({ id: evalRuns.id });
  return updated.length > 0;
}

/** Ends a running run. Does nothing if it was cancelled meanwhile. */
export async function finishEvalRun(
  db: Database,
  id: string,
  outcome: { status: "succeeded"; summary: RunSummary } | { status: "failed" | "interrupted"; error: string },
): Promise<void> {
  await db
    .update(evalRuns)
    .set({
      status: outcome.status,
      finishedAt: new Date(),
      ...(outcome.status === "succeeded" ? { summary: outcome.summary } : { error: outcome.error.slice(0, 500) }),
    })
    .where(and(eq(evalRuns.id, id), eq(evalRuns.status, "running")));
}

/** Cancels a user's own queued or running run. False when there's no such active run. */
export async function cancelEvalRun(db: Database, id: string, userId: string): Promise<boolean> {
  const updated = await db
    .update(evalRuns)
    .set({ status: "cancelled", finishedAt: new Date() })
    .where(and(eq(evalRuns.id, id), eq(evalRuns.triggeredBy, userId), inArray(evalRuns.status, ["queued", "running"])))
    .returning({ id: evalRuns.id });
  return updated.length > 0;
}

/** Marks running runs whose process stopped (no heartbeat for STALE_AFTER_SECONDS) as interrupted. Returns how many. */
export async function markStaleEvalRuns(db: Database, now = new Date()): Promise<number> {
  const cutoff = new Date(now.getTime() - STALE_AFTER_SECONDS * 1000);
  const updated = await db
    .update(evalRuns)
    .set({ status: "interrupted", finishedAt: now, error: "The server stopped while this run was in progress. Start it again." })
    .where(and(eq(evalRuns.status, "running"), lt(evalRuns.heartbeatAt, cutoff)))
    .returning({ id: evalRuns.id });
  return updated.length;
}

// ---------------------------------------------------------------------------
// Reading
// ---------------------------------------------------------------------------

const rowColumns = {
  id: evalRuns.id,
  createdAt: evalRuns.createdAt,
  mode: evalRuns.mode,
  judgeModel: evalRuns.judgeModel,
  altJudgeModel: evalRuns.altJudgeModel,
  gitSha: evalRuns.gitSha,
  config: evalRuns.config,
  status: evalRuns.status,
  source: evalRuns.source,
  triggeredById: evalRuns.triggeredBy,
  triggeredByName: users.name,
  progressDone: evalRuns.progressDone,
  progressTotal: evalRuns.progressTotal,
  summary: evalRuns.summary,
  error: evalRuns.error,
  startedAt: evalRuns.startedAt,
  finishedAt: evalRuns.finishedAt,
};

type SelectedRow = {
  id: string;
  createdAt: Date;
  mode: "mock" | "live";
  judgeModel: string;
  altJudgeModel: string;
  gitSha: string | null;
  config: unknown;
  status: EvalRunStatus;
  source: "cli" | "dashboard";
  triggeredById: string | null;
  triggeredByName: string | null;
  progressDone: number;
  progressTotal: number;
  summary: unknown;
  error: string | null;
  startedAt: Date | null;
  finishedAt: Date | null;
};

const iso = (date: Date | null) => (date ? date.toISOString() : null);

function toRow(row: SelectedRow): EvalRunRow | null {
  const summary = row.summary === null ? { success: true as const, data: null } : runSummarySchema.safeParse(row.summary);
  const config = row.config === null ? { success: true as const, data: null } : evalRunRequestSchema.safeParse(row.config);
  if (!summary.success || !config.success) {
    console.error(`Evaluation run ${row.id} is invalid and was skipped.`);
    return null;
  }
  return {
    id: row.id,
    createdAt: row.createdAt.toISOString(),
    mode: row.mode,
    judgeModel: row.judgeModel,
    altJudgeModel: row.altJudgeModel,
    gitSha: row.gitSha,
    config: config.data,
    status: row.status,
    source: row.source,
    triggeredBy: row.triggeredById && row.triggeredByName ? { id: row.triggeredById, name: row.triggeredByName } : null,
    progress: { done: row.progressDone, total: row.progressTotal },
    summary: summary.data,
    error: row.error,
    startedAt: iso(row.startedAt),
    finishedAt: iso(row.finishedAt),
  };
}

/** The latest runs without their results, newest first. */
export async function listEvalRuns(db: Database, limit = 30): Promise<EvalRunRow[]> {
  const rows = await db.select(rowColumns).from(evalRuns).leftJoin(users, eq(users.id, evalRuns.triggeredBy)).orderBy(desc(evalRuns.createdAt)).limit(limit);
  return rows.flatMap((row) => toRow(row) ?? []);
}

const resultsSchema = z.array(caseResultSchema);

export async function readEvalRun(db: Database, id: string): Promise<EvalRun | null> {
  if (!z.uuid().safeParse(id).success) return null;
  const [row] = await db
    .select({ ...rowColumns, results: evalRuns.results })
    .from(evalRuns)
    .leftJoin(users, eq(users.id, evalRuns.triggeredBy))
    .where(eq(evalRuns.id, id))
    .limit(1);
  if (!row) return null;
  const base = toRow(row);
  const results = resultsSchema.safeParse(row.results);
  if (!base || !results.success) {
    if (!results.success) console.error(`Evaluation run ${id} has invalid results and was skipped:`, z.prettifyError(results.error));
    return null;
  }
  return { ...base, results: results.data };
}

/** The results of many runs at once (for "compared with the previous run"), validated. */
export async function readEvalResults(db: Database, ids: string[]): Promise<Map<string, CaseResult[]>> {
  if (ids.length === 0) return new Map();
  const rows = await db.select({ id: evalRuns.id, results: evalRuns.results }).from(evalRuns).where(inArray(evalRuns.id, ids));
  return new Map(rows.flatMap((row) => {
    const parsed = resultsSchema.safeParse(row.results);
    return parsed.success ? [[row.id, parsed.data] as const] : [];
  }));
}
