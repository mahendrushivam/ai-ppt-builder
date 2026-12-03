import "server-only";
import { getDb } from "@/services/db/client";
import { type AiConfig, isAvailable, type ModelRef, modelKey, parseModelKey, PROVIDER_IDS, type ProviderId } from "./config";
import { PROFILES } from "./profiles";
import { getUserAiConfig } from "./user-config";

/*
 * The models as the browser sees them (the chooser and `GET /api/ai/models`), and the model a request may use.
 * Only the offered models (`<PROVIDER>_MODELS`) are listed; fallback models are never offered.
 */

/** A model in the chooser. Keys are never included. */
export type ModelOption = {
  key: string;
  provider: ProviderId;
  providerLabel: string;
  modelId: string;
  label: string;
  available: boolean;
  /** The model used when the user hasn't chosen one (`AI_DEFAULT_MODEL`). */
  isDefault: boolean;
  /** For a model that isn't available: the variable that would enable it. */
  missingKey?: string;
};

const KNOWN_LABELS: Record<string, string> = {
  "sarvam-105b": "Sarvam 105B",
  "openai/gpt-oss-120b": "GPT-OSS 120B",
  "openai/gpt-oss-20b": "GPT-OSS 20B",
  "llama-3.3-70b-versatile": "Llama 3.3 70B",
  "moonshotai/kimi-k2-instruct-0905": "Kimi K2 Instruct",
  "qwen/qwen3.6-27b": "Qwen3.6 27B",
};

/** A readable name: "gemini-3.8-flash" → "Gemini 3.8 Flash"; unknown ids are shown as they are. */
export function modelLabel(modelId: string): string {
  const known = KNOWN_LABELS[modelId];
  if (known) return known;
  const gemini = /^gemini-(\d+(?:\.\d+)?)-([a-z-]+)$/.exec(modelId);
  if (gemini) return `Gemini ${gemini[1]} ${gemini[2].split("-").map((word) => word[0].toUpperCase() + word.slice(1)).join(" ")}`;
  return modelId;
}

export function describeModels(config: AiConfig): ModelOption[] {
  return PROVIDER_IDS.flatMap((provider) =>
    config.providers[provider].models.map((modelId) => {
      const model = { key: modelKey(provider, modelId), provider, modelId };
      const available = isAvailable(config, model);
      return {
        ...model,
        providerLabel: PROFILES[provider].label,
        label: modelLabel(modelId),
        available,
        isDefault: model.key === config.defaultModel.key,
        ...(available ? {} : { missingKey: config.providers[provider].envKey }),
      };
    }),
  );
}

/** The warning users see when a run moved to a fallback model. */
export function modelSwitchMessage(from: ModelRef, to: ModelRef): string {
  return `${modelLabel(from.modelId)} has used up its quota. This run continues with ${modelLabel(to.modelId)} (${PROFILES[to.provider].label}).`;
}

type RequestModel = { ok: true; model: ModelRef; config: AiConfig } | { ok: false; response: Response };

/** The signed-in user's AI configuration (their settings over the environment), or a 500 for an invalid environment. */
export async function requestAiConfig(userId: string): Promise<{ ok: true; config: AiConfig } | { ok: false; response: Response }> {
  try {
    return { ok: true, config: await getUserAiConfig(getDb, userId) };
  } catch (error) {
    console.error("The AI provider configuration is invalid:", error);
    return { ok: false, response: Response.json({ error: "The AI isn't configured correctly on the server." }, { status: 500 }) };
  }
}

/**
 * The model an AI request asked for (the user's default when it names none), if this user may use it: it is listed
 * and its provider has a key (theirs or the server's). Otherwise a 400. Returns the user's configuration with it.
 */
export async function resolveRequestModel(key: string | undefined, userId: string): Promise<RequestModel> {
  const loaded = await requestAiConfig(userId);
  if (!loaded.ok) return loaded;
  const { config } = loaded;
  if (key === undefined) return { ok: true, model: config.defaultModel, config };

  const model = parseModelKey(key);
  if (!model || !config.providers[model.provider].models.includes(model.modelId)) {
    return { ok: false, response: Response.json({ error: `The model "${key}" isn't offered. Choose another model.` }, { status: 400 }) };
  }
  if (!isAvailable(config, model)) {
    return {
      ok: false,
      response: Response.json({ error: `${modelLabel(model.modelId)} isn't set up: add a ${PROFILES[model.provider].label} key in AI provider settings, or choose another model.` }, { status: 400 }),
    };
  }
  return { ok: true, model, config };
}
