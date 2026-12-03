import { test } from "vitest";
import { getDb } from "@/services/db/client";
import { saveEvalRun } from "@/services/db/eval-runs";
import { EVAL_CASES } from "./cases";
import { loadEvalConfig, requestOf } from "./config";
import { gitSha } from "./git-sha";
import { formatResult, formatSummary, writeResultsFile } from "./report";
import { runEvaluation } from "./runner";

/*
 * `npm run eval` (Phase 2, M4): runs the evaluation cases on the configured models, judges each output, prints a
 * summary, writes evals/out/<time>/results.json and saves the run in the app database for the dashboard.
 * Settings: EVAL_JUDGE_MODEL, EVAL_ALT_JUDGE_MODEL, EVAL_MODELS, EVAL_REPEATS, EVAL_CASES (see evals/config.ts).
 */

const print = (text: string) => process.stdout.write(`${text}\n`);

test("evaluation run", async () => {
  const config = loadEvalConfig();
  const cases = config.caseIds ? EVAL_CASES.filter((evalCase) => config.caseIds?.includes(evalCase.id)) : EVAL_CASES;
  if (cases.length === 0) throw new Error(`EVAL_CASES matches no case. Cases: ${EVAL_CASES.map((evalCase) => evalCase.id).join(", ")}.`);

  print(`\nEvaluating ${config.models.map((model) => model.key).join(", ")} on ${cases.length} case(s) × ${config.repeats} (${config.mode})\n`);
  const startedAt = new Date();
  const { results, summary } = await runEvaluation(config, cases, (result) => {
    print(formatResult(result));
  });

  const meta = { mode: config.mode, judge: config.judge.key, altJudge: config.altJudge.key };
  print(`\n${formatSummary(summary, meta)}\n`);
  const run = {
    mode: config.mode,
    judgeModel: config.judge.key,
    altJudgeModel: config.altJudge.key,
    gitSha: gitSha(),
    config: requestOf(config, cases.map((evalCase) => evalCase.id)),
    summary,
    results,
  };
  print(`Wrote ${writeResultsFile(run)}`);
  try {
    const id = await saveEvalRun(getDb(), { ...run, startedAt });
    print(`Saved run ${id} in the app database · open /evals to see every case\n`);
  } catch (error) {
    print(`The run couldn't be saved in the database (${error instanceof Error ? error.message : String(error)}); results.json has everything.\n`);
  }
});
