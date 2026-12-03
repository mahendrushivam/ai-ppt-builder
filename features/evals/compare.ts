import type { CaseResult } from "./schema";

/*
 * "Compared with the previous run" on the dashboard (Phase 2, M6). Two runs may cover different cases, so each model is
 * compared on the cases both runs have for it. Browser-safe and pure.
 */

export type ModelDelta = {
  /** Cases both runs have for this model. */
  sharedCases: number;
  /** Change in passed cases on the shared cases (runs with different repeats are compared by pass rate). */
  passed: number;
  /** Change in the judge's mean on the shared cases; null when either run has no judged result there. */
  judgeMean: number | null;
};

function rates(results: CaseResult[]) {
  const decided = results.length;
  const passed = results.filter((result) => result.status === "passed").length;
  const judged = results.flatMap((result) => (result.judge?.status === "judged" ? [result.judge.mean] : []));
  return { rate: decided === 0 ? 0 : passed / decided, judgeMean: judged.length === 0 ? null : judged.reduce((sum, mean) => sum + mean, 0) / judged.length };
}

/** Per model in `current`: the change since `previous`, or nothing when they share no case for that model. */
export function compareResults(current: CaseResult[], previous: CaseResult[]): Record<string, ModelDelta> {
  const deltas: Record<string, ModelDelta> = {};
  for (const model of new Set(current.map((result) => result.model))) {
    const now = current.filter((result) => result.model === model);
    const before = previous.filter((result) => result.model === model);
    const shared = [...new Set(now.map((result) => result.caseId))].filter((caseId) => before.some((result) => result.caseId === caseId));
    if (shared.length === 0) continue;
    const a = rates(now.filter((result) => shared.includes(result.caseId)));
    const b = rates(before.filter((result) => shared.includes(result.caseId)));
    deltas[model] = {
      sharedCases: shared.length,
      passed: Math.round((a.rate - b.rate) * shared.length),
      judgeMean: a.judgeMean === null || b.judgeMean === null ? null : Math.round((a.judgeMean - b.judgeMean) * 100) / 100,
    };
  }
  return deltas;
}
