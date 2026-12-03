import type { CaseResult, EvalRunListItem, EvalRunStatus } from "../schema";

/*
 * How the evaluation dashboard words and groups things (Phase 2, M6). Pure, so it's tested on its own.
 */

export const STATUS_LABELS: Record<EvalRunStatus, string> = {
  queued: "Queued",
  running: "Running",
  succeeded: "Finished",
  failed: "Failed",
  cancelled: "Cancelled",
  interrupted: "Interrupted",
};

export function formatTokens(count: number): string {
  if (count < 1000) return String(count);
  if (count < 10_000) return `${(count / 1000).toFixed(1)}K`;
  return `${Math.round(count / 1000)}K`;
}

export function formatSeconds(ms: number | null): string {
  return ms === null ? "–" : `${(ms / 1000).toFixed(1)} s`;
}

export function formatRunDate(iso: string, now = new Date()): string {
  const date = new Date(iso);
  const sameYear = date.getFullYear() === now.getFullYear();
  return date.toLocaleString("en-GB", { day: "numeric", month: "short", ...(sameYear ? {} : { year: "numeric" }), hour: "2-digit", minute: "2-digit" });
}

/** "Sarvam 105B" from the run's summary or the known labels, else the model id from its key. */
export function modelName(run: { summary: EvalRunListItem["summary"] }, key: string, labels: Record<string, string> = {}): string {
  return run.summary?.models.find((model) => model.model === key)?.label ?? labels[key] ?? key.slice(key.indexOf(":") + 1);
}

export type CellSummary =
  | { kind: "pending" }
  | { kind: "passed"; judgeMean: number | null; reps: number }
  | { kind: "failed"; reason: string; passedReps: number; reps: number }
  | { kind: "not_run"; reason: string }
  | { kind: "error"; reason: string };

const short = (text: string, max = 36) => (text.length <= max ? text : `${text.slice(0, max - 1)}…`);

/** Why one result failed, in a few words: a short check detail ("Lost: 90"), the number of failed checks, or the judge's low dimension. */
export function failureReason(result: CaseResult): string {
  const failed = result.checks.filter((item) => !item.passed);
  if (failed.length === 1 && failed[0].detail && failed[0].detail.length <= 28) return failed[0].detail;
  if (failed.length > 0) return `${failed.length} check${failed.length === 1 ? "" : "s"} failed`;
  if (result.judge?.status === "judged") {
    const low = result.judge.required.find((dimension) => result.judge?.status === "judged" && result.judge.scores[dimension].score < 4);
    if (low) return `${low} scored ${result.judge.scores[low].score}`;
  }
  return "Failed";
}

/** One matrix cell: every repeat of a case on a model, summed up. */
export function summarizeCell(results: CaseResult[], expectedReps: number): CellSummary {
  if (results.length === 0) return { kind: "pending" };
  const failed = results.filter((result) => result.status === "failed");
  const errors = results.filter((result) => result.status === "error");
  const notRun = results.filter((result) => result.status === "not_run");
  const passed = results.filter((result) => result.status === "passed");
  if (failed.length > 0) return { kind: "failed", reason: failureReason(failed[0]), passedReps: passed.length, reps: Math.max(results.length, expectedReps) };
  if (errors.length > 0) return { kind: "error", reason: short(errors[0].error ?? "The provider failed") };
  if (passed.length === 0 && notRun.length > 0) return { kind: "not_run", reason: short(notRun[0].error ?? "Not run") };
  if (results.length < expectedReps) return { kind: "pending" };
  const means = passed.flatMap((result) => (result.judge?.status === "judged" ? [result.judge.mean] : []));
  return { kind: "passed", judgeMean: means.length === 0 ? null : means.reduce((sum, mean) => sum + mean, 0) / means.length, reps: passed.length };
}

export function signed(value: number, digits = 0): string {
  const text = Math.abs(value).toFixed(digits);
  return value > 0 ? `+${text}` : value < 0 ? `−${text}` : `±${text}`;
}
