import { create } from "zustand";
import type { AiRunKind, AiRunStatus, AiStep } from "../types";

/*
 * AI runs started in this browser tab, with their execution steps as they stream in (M5). The
 * Activity view shows these live and merges them with the runs the server logged earlier.
 * Nothing here is persisted: after a reload the server's log is the source.
 */

export type ActivityRun = {
  id: string;
  deckId: string;
  kind: AiRunKind;
  status: AiRunStatus;
  title: string;
  startedAt: string;
  finishedAt: string | null;
  steps: AiStep[];
  /** Labels of the steps the run will take that haven't started yet, e.g. "Slide 5 · Timeline". */
  planned: string[];
};

type ActivityState = {
  runs: ActivityRun[];
  startRun: (run: { id: string; deckId: string; kind: AiRunKind; title: string; planned?: string[] }) => void;
  recordStep: (runId: string, step: AiStep) => void;
  finishRun: (runId: string, status: Exclude<AiRunStatus, "running">) => void;
};

/** Only the latest runs are kept in memory; older ones are still in the server's log. */
const MAX_RUNS = 50;

export const useActivityStore = create<ActivityState>()((set) => ({
  runs: [],
  startRun: ({ id, deckId, kind, title, planned = [] }) =>
    set((state) => ({
      runs: [
        { id, deckId, kind, title, planned, status: "running" as const, startedAt: new Date().toISOString(), finishedAt: null, steps: [] },
        ...state.runs.filter((run) => run.id !== id),
      ].slice(0, MAX_RUNS),
    })),
  recordStep: (runId, step) => set((state) => ({ runs: state.runs.map((run) => (run.id === runId ? withStep(run, step) : run)) })),
  finishRun: (runId, status) =>
    set((state) => ({
      runs: state.runs.map((run) =>
        run.id === runId && run.status === "running"
          ? { ...run, status, finishedAt: new Date().toISOString(), steps: run.steps.map(settle) }
          : run,
      ),
    })),
}));

function withStep(run: ActivityRun, step: AiStep): ActivityRun {
  const steps = run.steps.some((existing) => existing.seq === step.seq)
    ? run.steps.map((existing) => (existing.seq === step.seq ? step : existing))
    : [...run.steps, step].sort((a, b) => a.seq - b.seq);
  return { ...run, steps, planned: run.planned.filter((label) => label !== step.label) };
}

/** A step still running when its run ended (the connection dropped or the user stopped) didn't finish. */
function settle(step: AiStep): AiStep {
  return step.status === "running" ? { ...step, status: "skipped", detail: step.detail ?? "Stopped" } : step;
}
