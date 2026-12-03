import "server-only";
import { compareResults } from "@/features/evals/compare";
import { type EvalRunDetail, type EvalRunListItem, type EvalRunRequest, isActiveStatus } from "@/features/evals/schema";
import { EVAL_CASES } from "@/evals/cases";
import { evalConfigForRequest, readJudges } from "@/evals/config";
import { gitSha } from "@/evals/git-sha";
import { summarizeRun } from "@/evals/runner";
import { parseModelKey } from "@/services/ai/providers/config";
import type { Database } from "@/services/db/client";
import { cancelEvalRun, type EvalRun, type EvalRunRow, listEvalRuns, queueEvalRun, readEvalResults, readEvalRun } from "@/services/db/eval-runs";
import { dashboardRunsEnabled, evalRunOptions } from "./options";
import { kickEvalWorker } from "./worker";

/*
 * The evaluation dashboard's server side (Phase 2, M6): starting, listing, reading and cancelling runs. Every
 * signed-in user sees every run (the data is synthetic); only the user who started a run can cancel it.
 */

export type StartOutcome = { ok: true; id: string } | { ok: false; status: 400 | 403 | 409 | 429; message: string };

export async function startEvalRun(db: Database, userId: string, request: EvalRunRequest): Promise<StartOutcome> {
  if (!dashboardRunsEnabled()) return { ok: false, status: 403, message: "Starting evaluations from the dashboard is turned off on this server." };
  let judges: ReturnType<typeof readJudges>;
  try {
    judges = readJudges();
  } catch (error) {
    return { ok: false, status: 400, message: error instanceof Error ? error.message : String(error) };
  }
  const options = evalRunOptions({ judge: judges.judge.key, altJudge: judges.altJudge.key });
  const unknownModel = request.models.find((key) => !options.models.some((model) => model.key === key && model.configured));
  if (unknownModel) return { ok: false, status: 400, message: `${unknownModel} can't be evaluated on this server.` };
  const unknownCase = request.caseIds.find((id) => !EVAL_CASES.some((evalCase) => evalCase.id === id));
  if (unknownCase) return { ok: false, status: 400, message: `There is no case ${unknownCase}.` };

  const models = [...new Set(request.models)];
  const caseIds = EVAL_CASES.map((evalCase) => evalCase.id).filter((id) => request.caseIds.includes(id));
  const config = { models, caseIds, repeats: request.repeats };
  let mode: "mock" | "live";
  try {
    mode = evalConfigForRequest(config).mode;
  } catch (error) {
    return { ok: false, status: 400, message: error instanceof Error ? error.message : String(error) };
  }

  const queued = await queueEvalRun(db, {
    userId,
    mode,
    judgeModel: judges.judge.key,
    altJudgeModel: judges.altJudge.key,
    gitSha: gitSha(),
    config,
    total: models.length * caseIds.length * request.repeats,
  });
  if (!queued.ok) {
    return queued.reason === "active"
      ? { ok: false, status: 409, message: "You already have an evaluation queued or running. Wait for it to finish, or cancel it." }
      : { ok: false, status: 429, message: "Too many evaluations are waiting. Try again when the queue is shorter." };
  }
  kickEvalWorker();
  return { ok: true, id: queued.id };
}

function modelsOf(run: EvalRunRow): string[] {
  return run.config?.models ?? run.summary?.models.map((model) => model.model) ?? [];
}

function listItem(run: EvalRunRow, userId: string): EvalRunListItem {
  return {
    id: run.id,
    createdAt: run.createdAt,
    status: run.status,
    source: run.source,
    mode: run.mode,
    gitSha: run.gitSha,
    triggeredBy: run.triggeredBy?.name ?? null,
    mine: run.triggeredBy?.id === userId,
    progress: run.progress,
    models: modelsOf(run),
    summary: run.summary,
    error: run.error,
    startedAt: run.startedAt,
    finishedAt: run.finishedAt,
  };
}

/** The latest runs, newest first. Also starts queued runs and sweeps stopped ones (e.g. after a restart). */
export async function listRunsFor(db: Database, userId: string, limit = 30): Promise<EvalRunListItem[]> {
  kickEvalWorker();
  return (await listEvalRuns(db, limit)).map((run) => listItem(run, userId));
}

/** A run that didn't finish has no saved summary; it is computed from the results it has. */
function summaryOf(run: EvalRun) {
  if (run.summary || run.results.length === 0) return run.summary;
  const models = modelsOf(run).flatMap((key) => parseModelKey(key) ?? []);
  const caseIds = run.config?.caseIds ?? [...new Set(run.results.map((result) => result.caseId))];
  return summarizeRun(run.results, { models, repeats: run.config?.repeats ?? 1 }, caseIds);
}

/** The previous finished run of the same mode that has a model in common, compared per model on the shared cases. */
async function comparisonFor(db: Database, run: EvalRun, runs: EvalRunRow[]): Promise<EvalRunDetail["comparison"]> {
  if (run.results.length === 0) return null;
  const models = new Set(modelsOf(run));
  const previous = runs.find(
    (other) => other.id !== run.id && other.status === "succeeded" && other.mode === run.mode && other.createdAt < run.createdAt && modelsOf(other).some((key) => models.has(key)),
  );
  if (!previous) return null;
  const results = (await readEvalResults(db, [previous.id])).get(previous.id);
  if (!results) return null;
  const deltas = compareResults(run.results, results);
  return Object.keys(deltas).length === 0 ? null : { runId: previous.id, createdAt: previous.createdAt, models: deltas };
}

export async function readRunFor(db: Database, id: string, userId: string): Promise<EvalRunDetail | null> {
  const run = await readEvalRun(db, id);
  if (!run) return null;
  const runs = await listEvalRuns(db, 100);
  return {
    ...listItem(run, userId),
    summary: summaryOf(run),
    judgeModel: run.judgeModel,
    altJudgeModel: run.altJudgeModel,
    config: run.config,
    results: run.results,
    comparison: isActiveStatus(run.status) ? null : await comparisonFor(db, run, runs),
  };
}

export async function cancelRunFor(db: Database, id: string, userId: string): Promise<boolean> {
  return cancelEvalRun(db, id, userId);
}

export type ModelEvalStats = { runId: string; createdAt: string; mode: "mock" | "live"; passed: number; total: number; judgeMean: number | null };

/**
 * Each model's result in the latest finished run of this mode that has it (for the model chooser). Mock results only
 * in mock mode, so canned answers are never shown as a real model's quality. Never throws: without the database the
 * chooser just has no stats.
 */
export async function latestEvalStats(getDatabase: () => Database, mode: "mock" | "live"): Promise<Map<string, ModelEvalStats>> {
  const stats = new Map<string, ModelEvalStats>();
  try {
    for (const run of await listEvalRuns(getDatabase(), 30)) {
      if (run.status !== "succeeded" || run.mode !== mode || !run.summary) continue;
      for (const model of run.summary.models) {
        if (stats.has(model.model)) continue;
        stats.set(model.model, { runId: run.id, createdAt: run.createdAt, mode, passed: model.passed, total: model.total, judgeMean: model.judgeMean });
      }
    }
  } catch (error) {
    console.error("Evaluation results for the model chooser couldn't be read:", error);
  }
  return stats;
}
