import "server-only";
import type { EvalRunOptions } from "@/features/evals/schema";
import { EVAL_CASES } from "@/evals/cases";
import { getAiConfig, modelKey, PROVIDER_IDS } from "@/services/ai/providers/config";
import { modelLabel } from "@/services/ai/providers/models";
import { PROFILES } from "@/services/ai/providers/profiles";
import { MODEL_SUGGESTIONS } from "@/services/ai/providers/settings";
import { MAX_QUEUED_RUNS } from "@/services/db/eval-runs";

/*
 * What the dashboard's "Run an evaluation" form offers (Phase 2, M6). Runs use the SERVER's configuration only (never
 * a user's own keys): the models listed in <PROVIDER>_MODELS plus the suggested models of each provider whose key is
 * set on the server, every case, and the environment's judges.
 */

/** At most this many runs evaluate at once, across all users; more wait in the queue. */
export const MAX_RUNNING_RUNS = 3;

/** EVAL_DASHBOARD_RUNS=off hides the form (e.g. to stop users spending the server's provider quota). */
export function dashboardRunsEnabled(env: Record<string, string | undefined> = process.env): boolean {
  return (env.EVAL_DASHBOARD_RUNS ?? "on").trim().toLowerCase() !== "off";
}

export function evalRunOptions(judges: { judge: string; altJudge: string }, env: Record<string, string | undefined> = process.env): EvalRunOptions {
  const ai = getAiConfig();
  const models = PROVIDER_IDS.flatMap((provider) => {
    const settings = ai.providers[provider];
    const configured = ai.mock || settings.apiKey !== null;
    const suggested = configured ? MODEL_SUGGESTIONS[provider].map((suggestion) => suggestion.modelId) : [];
    const ids = [...new Set([...settings.models, ...suggested])];
    return ids.map((modelId) => ({
      key: modelKey(provider, modelId),
      label: modelLabel(modelId),
      providerLabel: PROFILES[provider].label,
      note: configured
        ? settings.models.includes(modelId)
          ? null
          : (MODEL_SUGGESTIONS[provider].find((suggestion) => suggestion.modelId === modelId)?.note ?? null)
        : `${settings.envKey} isn't set on the server`,
      configured,
    }));
  });
  return {
    enabled: dashboardRunsEnabled(env),
    mode: ai.mock ? "mock" : "live",
    judge: judges.judge,
    altJudge: judges.altJudge,
    models,
    cases: EVAL_CASES.map((evalCase) => ({ id: evalCase.id, title: evalCase.title, task: evalCase.task })),
    limits: { maxRunning: MAX_RUNNING_RUNS, maxQueued: MAX_QUEUED_RUNS },
  };
}
