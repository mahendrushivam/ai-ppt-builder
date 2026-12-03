import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import type { CaseResult, RunSummary } from "@/features/evals/schema";

/* What `npm run eval` prints and writes next to the database save (Phase 2, M4). */

const pad = (text: string, width: number) => text.padEnd(width);
const tokens = (count: number) => (count < 10_000 ? String(count) : `${Math.round(count / 1000)}K`);

export function formatSummary(summary: RunSummary, meta: { mode: string; judge: string; altJudge: string }): string {
  const rows = summary.models.map((model) => [
    model.model,
    `${model.passed}/${model.total}${model.notRun > 0 ? ` (${model.notRun} not run)` : ""}`,
    model.judgeMean === null ? "–" : model.judgeMean.toFixed(1),
    model.p95CallMs === null ? "–" : `${(model.p95CallMs / 1000).toFixed(1)} s`,
    `${tokens(model.inputTokens)} / ${tokens(model.outputTokens)}`,
    model.judgedBy.join(", ") || "not judged",
  ]);
  const header = ["model", "passed", "judge", "p95/call", "tokens in/out", "judged by"];
  const widths = header.map((title, column) => Math.max(title.length, ...rows.map((row) => row[column].length)) + 2);
  return [
    `Judges ${meta.judge} · ${meta.altJudge} for its own provider's outputs · mode ${meta.mode} · repeats ${summary.repeats}`,
    `Cases ${summary.cases.join(", ")}`,
    "",
    header.map((title, column) => pad(title, widths[column])).join(""),
    ...rows.map((row) => row.map((cell, column) => pad(cell, widths[column])).join("")),
  ].join("\n");
}

export function formatResult(result: CaseResult): string {
  const mark = { passed: "✔", failed: "✘", not_run: "–", error: "!" }[result.status];
  const failedChecks = result.checks.filter((check) => !check.passed).map((check) => check.label);
  const judge = result.judge?.status === "judged" ? ` · judge ${result.judge.mean.toFixed(1)}` : "";
  const why = failedChecks.length > 0 ? ` · failed: ${failedChecks.join("; ")}` : result.error ? ` · ${result.error}` : "";
  return `${mark} ${result.caseId} ${result.model} (run ${result.rep}) ${(result.durationMs / 1000).toFixed(1)} s${judge}${why}`;
}

/** Writes evals/out/<timestamp>/results.json (git-ignored) and returns its path. */
export function writeResultsFile(payload: unknown, now = new Date()): string {
  const directory = join(process.cwd(), "evals", "out", now.toISOString().replace(/[:.]/g, "-"));
  mkdirSync(directory, { recursive: true });
  const path = join(directory, "results.json");
  writeFileSync(path, JSON.stringify(payload, null, 2));
  return path;
}
