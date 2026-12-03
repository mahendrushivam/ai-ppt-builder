import { z } from "zod";
import { deckSchema } from "@/features/deck/utils/schema";
import { outlineSchema } from "@/features/ai/utils/slide-input";

/*
 * What one `npm run eval` run records (Phase 2, M4): written by the runner (evals/), saved in `eval_runs`, read and
 * validated by the evaluation dashboard (M6). Browser-safe: no server imports.
 */

/** The judge's rubric (docs/phase-2/08 §2.3). */
export const JUDGE_DIMENSIONS = ["J1", "J2", "J3", "J4", "J5", "J6", "J7"] as const;
export type JudgeDimension = (typeof JUDGE_DIMENSIONS)[number];

export const JUDGE_DIMENSION_LABELS: Record<JudgeDimension, string> = {
  J1: "Relevance & coverage",
  J2: "Audience fit",
  J3: "Tone fit",
  J4: "Narrative flow",
  J5: "Clarity & concision",
  J6: "Visual fit",
  J7: "Claims & accuracy",
};

/** A case passes its judge part when every required dimension scores at least this. */
export const JUDGE_PASS_SCORE = 4;

export const EVAL_TASKS = ["outline", "slides", "chat"] as const;
export type EvalTask = (typeof EVAL_TASKS)[number];

const modelKeySchema = z.string().max(120);
const scoreSchema = z.object({ score: z.int().min(1).max(5), reason: z.string().max(400) });

export const judgeResultSchema = z.discriminatedUnion("status", [
  z.object({
    status: z.literal("judged"),
    model: modelKeySchema,
    scores: z.record(z.enum(JUDGE_DIMENSIONS), scoreSchema),
    mean: z.number().min(1).max(5),
    /** The dimensions this case requires at least JUDGE_PASS_SCORE on. */
    required: z.array(z.enum(JUDGE_DIMENSIONS)),
    passed: z.boolean(),
  }),
  /** No independent judge was available (e.g. its key is missing) or the judge's answer stayed invalid. */
  z.object({ status: z.literal("not_judged"), model: modelKeySchema.nullable(), reason: z.string().max(300) }),
]);
export type JudgeResult = z.infer<typeof judgeResultSchema>;

export const checkResultSchema = z.object({ id: z.string().max(60), label: z.string().max(200), passed: z.boolean(), detail: z.string().max(500).optional() });
export type CheckResult = z.infer<typeof checkResultSchema>;

export const EVAL_STATUSES = ["passed", "failed", "not_run", "error"] as const;

export const caseResultSchema = z.object({
  caseId: z.string().regex(/^EC-\d{2}$/),
  caseTitle: z.string().max(120),
  task: z.enum(EVAL_TASKS),
  model: modelKeySchema,
  rep: z.int().min(1).max(3),
  /** `not_run`: the model's quota was used up (never counted as failed); `error`: the provider failed otherwise. */
  status: z.enum(EVAL_STATUSES),
  checks: z.array(checkResultSchema).max(20),
  judge: judgeResultSchema.nullable(),
  durationMs: z.int().min(0),
  /** Duration of each model call (outline, slide or chat round). */
  callMs: z.array(z.int().min(0)).max(50),
  usage: z.object({ inputTokens: z.int().min(0), outputTokens: z.int().min(0) }),
  input: z.object({ prompt: z.string().max(2000), message: z.string().max(4000).optional() }),
  output: z.object({
    outline: outlineSchema.optional(),
    deck: deckSchema.optional(),
    reply: z.string().max(4000).optional(),
    operations: z.int().min(0),
  }),
  error: z.string().max(500).optional(),
});
export type CaseResult = z.infer<typeof caseResultSchema>;

export const modelSummarySchema = z.object({
  model: modelKeySchema,
  label: z.string().max(120),
  providerLabel: z.string().max(40),
  passed: z.int().min(0),
  failed: z.int().min(0),
  notRun: z.int().min(0),
  total: z.int().min(0),
  /** Mean of the judge's means over the judged cases, or null when none was judged. */
  judgeMean: z.number().min(1).max(5).nullable(),
  judgedBy: z.array(modelKeySchema).max(2),
  p95CallMs: z.int().min(0).nullable(),
  inputTokens: z.int().min(0),
  outputTokens: z.int().min(0),
});
export type ModelSummary = z.infer<typeof modelSummarySchema>;

export const runSummarySchema = z.object({
  cases: z.array(z.string().regex(/^EC-\d{2}$/)).max(50),
  repeats: z.int().min(1).max(3),
  models: z.array(modelSummarySchema).max(20),
});
export type RunSummary = z.infer<typeof runSummarySchema>;

// ---------------------------------------------------------------------------
// Runs, as the dashboard lists and shows them (M6)
// ---------------------------------------------------------------------------

export const EVAL_RUN_STATUSES = ["queued", "running", "succeeded", "failed", "cancelled", "interrupted"] as const;
export type EvalRunStatus = (typeof EVAL_RUN_STATUSES)[number];
/** Queued and running runs are "active": they still change. */
export const isActiveStatus = (status: EvalRunStatus) => status === "queued" || status === "running";

const caseIdSchema = z.string().regex(/^EC-\d{2}$/);

/** What a user asks for when starting a run from the dashboard; also recorded for `npm run eval` runs. */
export const evalRunRequestSchema = z.object({
  models: z.array(modelKeySchema).min(1, "Choose at least one model.").max(6, "Choose at most 6 models."),
  caseIds: z.array(caseIdSchema).min(1, "Choose at least one case.").max(50),
  repeats: z.int().min(1).max(3),
});
export type EvalRunRequest = z.infer<typeof evalRunRequestSchema>;

export const evalRunListItemSchema = z.object({
  id: z.uuid(),
  createdAt: z.iso.datetime({ offset: true }),
  status: z.enum(EVAL_RUN_STATUSES),
  source: z.enum(["cli", "dashboard"]),
  mode: z.enum(["mock", "live"]),
  gitSha: z.string().max(40).nullable(),
  /** Who started it from the dashboard (null for `npm run eval`, or when the account was deleted). */
  triggeredBy: z.string().max(80).nullable(),
  /** Whether the signed-in user started it (only they can cancel it). */
  mine: z.boolean(),
  progress: z.object({ done: z.int().min(0), total: z.int().min(0) }),
  models: z.array(modelKeySchema).max(20),
  /** The summary; for a run that didn't finish, computed from the results it has. */
  summary: runSummarySchema.nullable(),
  error: z.string().max(500).nullable(),
  startedAt: z.iso.datetime({ offset: true }).nullable(),
  finishedAt: z.iso.datetime({ offset: true }).nullable(),
});
export type EvalRunListItem = z.infer<typeof evalRunListItemSchema>;

const modelDeltaSchema = z.object({ sharedCases: z.int().min(1), passed: z.int(), judgeMean: z.number().nullable() });

export const evalRunDetailSchema = evalRunListItemSchema.extend({
  judgeModel: modelKeySchema,
  altJudgeModel: modelKeySchema,
  config: evalRunRequestSchema.nullable(),
  results: z.array(caseResultSchema),
  /** The change per model since the previous finished run of the same mode that shares cases with this one. */
  comparison: z
    .object({
      runId: z.uuid(),
      createdAt: z.iso.datetime({ offset: true }),
      models: z.record(modelKeySchema, modelDeltaSchema),
    })
    .nullable(),
});
export type EvalRunDetail = z.infer<typeof evalRunDetailSchema>;

export const evalRunListSchema = z.object({ runs: z.array(evalRunListItemSchema).max(100) });

/** What the dashboard's "Run an evaluation" form offers; built on the server from its environment. */
export type EvalRunOptions = {
  /** False when EVAL_DASHBOARD_RUNS=off. */
  enabled: boolean;
  mode: "mock" | "live";
  judge: string;
  altJudge: string;
  models: Array<{ key: string; label: string; providerLabel: string; note: string | null; configured: boolean }>;
  cases: Array<{ id: string; title: string; task: EvalTask }>;
  limits: { maxRunning: number; maxQueued: number };
};
