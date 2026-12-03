import { requireUser } from "@/services/auth/guard";
import { describeModels, requestAiConfig } from "@/services/ai/providers/models";
import { getDb } from "@/services/db/client";
import { latestEvalStats } from "@/services/evals/runs";

/**
 * The models the chooser offers to this user: their own model lists and keys (Settings → AI providers) over the
 * server's (`<PROVIDER>_MODELS`), whether each can be used now, and their default. Never includes keys; fallback
 * models are never offered. Each model carries its result in the latest evaluation run, when there is one (M6).
 */
export async function GET(request: Request): Promise<Response> {
  const auth = await requireUser(request);
  if (!auth.ok) return auth.response;

  const loaded = await requestAiConfig(auth.user.id);
  if (!loaded.ok) return loaded.response;
  const { config } = loaded;
  const stats = await latestEvalStats(getDb, config.mock ? "mock" : "live");
  const models = describeModels(config).map((model) => {
    const evaluation = stats.get(model.key);
    return evaluation ? { ...model, evaluation } : model;
  });
  return Response.json({ models, defaultModel: config.defaultModel.key, mock: config.mock });
}
