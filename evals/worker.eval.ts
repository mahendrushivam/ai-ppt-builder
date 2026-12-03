import { test } from "vitest";
import { getDb } from "@/services/db/client";
import { runEvalWorkerLoop } from "@/services/evals/worker";

/*
 * `npm run eval:worker` (Phase 2, M6): runs the evaluations queued from the dashboard, for deployments where the web
 * server can't run them itself (EVAL_WORKER=external, e.g. serverless hosting). Stops on Ctrl+C; a run it was working
 * on is marked "interrupted". Uses the environment's keys (.env.local), like `npm run eval`.
 */

// No real limit: the worker runs until it is stopped.
const FOREVER_MS = 2 ** 31 - 1;

test(
  "evaluation worker",
  async () => {
    const controller = new AbortController();
    for (const signal of ["SIGINT", "SIGTERM"] as const) process.once(signal, () => controller.abort());
    await runEvalWorkerLoop(getDb(), controller.signal);
  },
  FOREVER_MS,
);
