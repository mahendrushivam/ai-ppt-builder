import type { EvalRunRequest } from "@/features/evals/schema";
import { type AiConfig, getAiConfig, type ModelRef, parseModelKey, PROVIDER_IDS } from "@/services/ai/providers/config";

/*
 * `npm run eval` settings, from the environment only (never a user's own keys):
 *   EVAL_JUDGE_MODEL       the judge (default gemini:gemini-3.8-flash)
 *   EVAL_ALT_JUDGE_MODEL   judges outputs written by the judge's own provider (default groq:openai/gpt-oss-120b)
 *   EVAL_MODELS            models under test, comma-separated provider:model keys; any model of a provider whose
 *                          key is set (not only the chooser's lists); empty = every offered model that has a key
 *   EVAL_REPEATS           1–3 runs of each case per model (default 1)
 *   EVAL_CASES             optional, e.g. "EC-01,EC-05": run only these cases
 */

export type EvalConfig = {
  ai: AiConfig;
  models: ModelRef[];
  judge: ModelRef;
  altJudge: ModelRef;
  repeats: number;
  caseIds: string[] | null;
  mode: "mock" | "live";
};

const DEFAULT_JUDGE = "gemini:gemini-3.8-flash";
const DEFAULT_ALT_JUDGE = "groq:openai/gpt-oss-120b";

function list(value: string | undefined): string[] {
  return (value ?? "")
    .split(",")
    .map((item) => item.trim())
    .filter((item) => item !== "");
}

function modelFrom(variable: string, value: string): ModelRef {
  const model = parseModelKey(value);
  if (!model) throw new Error(`${variable}: "${value}" is not a provider:model key (providers: ${PROVIDER_IDS.join(", ")}).`);
  return model;
}

function hasKey(ai: AiConfig, model: ModelRef): boolean {
  return ai.mock || ai.providers[model.provider].apiKey !== null;
}

/** The judges (EVAL_JUDGE_MODEL, EVAL_ALT_JUDGE_MODEL); throws when they're invalid or of the same provider. */
export function readJudges(env: Record<string, string | undefined> = process.env): { judge: ModelRef; altJudge: ModelRef } {
  const judge = modelFrom("EVAL_JUDGE_MODEL", env.EVAL_JUDGE_MODEL?.trim() || DEFAULT_JUDGE);
  const altJudge = modelFrom("EVAL_ALT_JUDGE_MODEL", env.EVAL_ALT_JUDGE_MODEL?.trim() || DEFAULT_ALT_JUDGE);
  if (judge.provider === altJudge.provider) {
    throw new Error("EVAL_JUDGE_MODEL and EVAL_ALT_JUDGE_MODEL must be from different providers, so no output is judged by its own provider.");
  }
  return { judge, altJudge };
}

/** Reads the settings; throws an error naming the variable when something is wrong, before any model is called. */
export function loadEvalConfig(env: Record<string, string | undefined> = process.env): EvalConfig {
  const ai = getAiConfig();
  const { judge, altJudge } = readJudges(env);

  const requested = list(env.EVAL_MODELS).map((key) => modelFrom("EVAL_MODELS", key));
  const models = requested.length > 0 ? requested : PROVIDER_IDS.flatMap((provider) => ai.providers[provider].models.map((modelId) => ({ key: `${provider}:${modelId}`, provider, modelId })));
  const usable = models.filter((model) => hasKey(ai, model));
  const missing = requested.filter((model) => !hasKey(ai, model));
  if (missing.length > 0) {
    throw new Error(`EVAL_MODELS lists ${missing.map((model) => model.key).join(", ")}, but ${[...new Set(missing.map((model) => ai.providers[model.provider].envKey))].join(", ")} is not set.`);
  }
  if (usable.length === 0) throw new Error("No model to evaluate: set a provider key (e.g. GROQ_API_KEY) or EVAL_MODELS.");

  const repeats = Number(env.EVAL_REPEATS?.trim() || "1");
  if (!Number.isInteger(repeats) || repeats < 1 || repeats > 3) throw new Error("EVAL_REPEATS must be 1, 2 or 3.");

  const caseIds = list(env.EVAL_CASES);
  return { ai, models: usable, judge, altJudge, repeats, caseIds: caseIds.length > 0 ? caseIds : null, mode: ai.mock ? "mock" : "live" };
}

/**
 * The settings for a run started from the dashboard (M6): the environment's judges and keys, with the models, cases
 * and repeats the user chose. Throws like `loadEvalConfig` when a model's provider has no key.
 */
export function evalConfigForRequest(request: EvalRunRequest, env: Record<string, string | undefined> = process.env): EvalConfig {
  return loadEvalConfig({ ...env, EVAL_MODELS: request.models.join(","), EVAL_CASES: request.caseIds.join(","), EVAL_REPEATS: String(request.repeats) });
}

/** What a run asked for, recorded with it. */
export function requestOf(config: EvalConfig, caseIds: string[]): EvalRunRequest {
  return { models: config.models.map((model) => model.key), caseIds, repeats: config.repeats };
}

/**
 * The judge for an output: the main judge, or the alternate one when the output was written by the main judge's
 * provider. Null when that judge's provider has no key, so the output is "not judged" rather than self-judged.
 */
export function judgeFor(config: Pick<EvalConfig, "ai" | "judge" | "altJudge">, model: ModelRef): ModelRef | null {
  const judge = model.provider === config.judge.provider ? config.altJudge : config.judge;
  return hasKey(config.ai, judge) ? judge : null;
}
