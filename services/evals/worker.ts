import "server-only";
import { EVAL_CASES } from "@/evals/cases";
import { evalConfigForRequest } from "@/evals/config";
import { runEvaluation } from "@/evals/runner";
import { getDb, type Database } from "@/services/db/client";
import { appendEvalResult, type ClaimedRun, claimNextEvalRun, finishEvalRun, markStaleEvalRuns, touchEvalRun } from "@/services/db/eval-runs";
import { MAX_RUNNING_RUNS } from "./options";

/*
 * Runs the evaluations queued from the dashboard (Phase 2, M6), in the background.
 *
 * - EVAL_WORKER=inline (default): the web server runs them in its own process. Good for one long-running server
 *   (`npm run start`, a VM, a container).
 * - EVAL_WORKER=external: the web server only queues them; `npm run eval:worker` runs them. Needed on serverless
 *   hosting (e.g. Vercel), where work after the response is cut off.
 *
 * Limits hold across processes because claiming happens in the database under a lock: at most MAX_RUNNING_RUNS run
 * at once; the rest wait in the queue. A running run refreshes its heartbeat; when its process stops, the next
 * sweep marks it "interrupted". A cancelled run is noticed at its next heartbeat or result, and stopped.
 */

export const HEARTBEAT_MS = 15_000;
const SHUTDOWN = "shutdown";

type Job = { controller: AbortController; done: Promise<void> };
type WorkerState = { jobs: Map<string, Job>; draining: Promise<number> | null; again: boolean };

// Survives Next.js module reloads in development, like the database handle.
const globalForWorker = globalThis as typeof globalThis & { __evalWorker?: WorkerState };
const state = () => (globalForWorker.__evalWorker ??= { jobs: new Map(), draining: null, again: false });

export function workerMode(env: Record<string, string | undefined> = process.env): "inline" | "external" {
  return env.EVAL_WORKER?.trim().toLowerCase() === "external" ? "external" : "inline";
}

/** Starts queued runs in this process if it is the worker (inline mode). Never throws; returns at once. */
export function kickEvalWorker(db: () => Database = getDb): void {
  if (workerMode() !== "inline") return;
  try {
    void drainEvalQueue(db()).catch((error: unknown) => console.error("The evaluation queue couldn't be processed:", error));
  } catch (error) {
    console.error("The evaluation queue couldn't be processed:", error);
  }
}

/**
 * Marks stopped runs as interrupted, then starts queued runs while there is room. Returns how many started. A call
 * while another is in progress makes that one look again instead of running twice.
 */
export async function drainEvalQueue(db: Database): Promise<number> {
  const current = state();
  if (current.draining) {
    current.again = true;
    return 0;
  }
  const drain = (async () => {
    let started = 0;
    do {
      current.again = false;
      await markStaleEvalRuns(db);
      while (current.jobs.size < MAX_RUNNING_RUNS) {
        const claimed = await claimNextEvalRun(db, MAX_RUNNING_RUNS);
        if (!claimed) break;
        startJob(db, claimed);
        started += 1;
      }
    } while (current.again);
    return started;
  })();
  current.draining = drain;
  try {
    return await drain;
  } finally {
    current.draining = null;
  }
}

function startJob(db: Database, run: ClaimedRun): void {
  const controller = new AbortController();
  const done = runJob(db, run, controller)
    .finally(() => state().jobs.delete(run.id))
    // A place is free: start the next queued run, if any.
    .then(() => drainEvalQueue(db))
    .then(
      () => undefined,
      (error: unknown) => console.error("The evaluation queue couldn't be processed:", error),
    );
  state().jobs.set(run.id, { controller, done });
}

async function runJob(db: Database, run: ClaimedRun, controller: AbortController): Promise<void> {
  const stopIfGone = (alive: boolean) => {
    if (!alive) controller.abort();
  };
  const heartbeat = setInterval(() => {
    touchEvalRun(db, run.id)
      .then(stopIfGone)
      .catch((error: unknown) => console.error(`Evaluation run ${run.id}: heartbeat failed:`, error));
  }, HEARTBEAT_MS);
  try {
    const config = evalConfigForRequest(run.config);
    const cases = EVAL_CASES.filter((evalCase) => run.config.caseIds.includes(evalCase.id));
    const { summary } = await runEvaluation(
      config,
      cases,
      async (result) => {
        try {
          stopIfGone(await appendEvalResult(db, run.id, result));
        } catch (error) {
          console.error(`Evaluation run ${run.id}: a result couldn't be saved:`, error);
        }
      },
      controller.signal,
    );
    if (!controller.signal.aborted) await finishEvalRun(db, run.id, { status: "succeeded", summary });
    else if (controller.signal.reason === SHUTDOWN) await finishEvalRun(db, run.id, { status: "interrupted", error: "The evaluation worker stopped while this run was in progress. Start it again." });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    console.error(`Evaluation run ${run.id} failed:`, error);
    await finishEvalRun(db, run.id, { status: "failed", error: message }).catch((saveError: unknown) => console.error(saveError));
  } finally {
    clearInterval(heartbeat);
  }
}

/** Resolves when every run this process started has ended and no queue check is in progress (tests, shutdown). */
export async function evalWorkerIdle(): Promise<void> {
  const current = state();
  while (current.jobs.size > 0 || current.draining) {
    await Promise.allSettled([...[...current.jobs.values()].map((job) => job.done), current.draining]);
  }
}

/** Stops this process's runs and marks them interrupted (cancelled ones stay cancelled). For shutdown. */
export function stopEvalJobs(): void {
  for (const job of state().jobs.values()) job.controller.abort(SHUTDOWN);
}

/** `npm run eval:worker`: polls the queue until `signal` is aborted, then waits for its runs to stop. */
export async function runEvalWorkerLoop(db: Database, signal: AbortSignal, pollMs = 5000, log: (line: string) => void = console.log): Promise<void> {
  log(`Evaluation worker started: up to ${MAX_RUNNING_RUNS} runs at once, checking the queue every ${pollMs / 1000} s.`);
  while (!signal.aborted) {
    const started = await drainEvalQueue(db).catch((error: unknown) => {
      console.error("The evaluation queue couldn't be processed:", error);
      return 0;
    });
    if (started > 0) log(`Started ${started} run(s); ${state().jobs.size} running in this worker.`);
    await new Promise<void>((resolve) => {
      const timer = setTimeout(resolve, pollMs);
      signal.addEventListener("abort", () => {
        clearTimeout(timer);
        resolve();
      }, { once: true });
    });
  }
  stopEvalJobs();
  await evalWorkerIdle();
  log("Evaluation worker stopped.");
}
