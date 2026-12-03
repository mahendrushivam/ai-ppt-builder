import "server-only";
import { z } from "zod";
import { getAiMode } from "@/lib/env";

/*
 * Which AI providers and models the server may use, read from the environment on every call (like the other
 * server settings), so a missing key fails the request that needs it instead of the build.
 *
 *   <PROVIDER>_API_KEY           enables the provider (mock mode needs no keys)
 *   <PROVIDER>_MODELS            models offered in the chooser, comma-separated; the first is the provider's default
 *   <PROVIDER>_FALLBACK_MODELS   used only when a model's quota is exhausted, in order (never offered)
 *   AI_DEFAULT_MODEL             provider:model used when the request names none
 *
 * See docs/phase-2/06-phase-2-plan.md §3.
 */

export const PROVIDER_IDS = ["sarvam", "groq", "gemini"] as const;
export type ProviderId = (typeof PROVIDER_IDS)[number];

/** A configured model. `key` is what the browser and the logs use, e.g. "groq:openai/gpt-oss-120b". */
export type ModelRef = { key: string; provider: ProviderId; modelId: string };

/** The prefix of each provider's environment variables. */
const ENV_PREFIX = { sarvam: "SARVAM", groq: "GROQ", gemini: "GEMINI" } as const satisfies Record<ProviderId, string>;

export type ProviderConfig = {
  id: ProviderId;
  /** Null when the key isn't set. */
  apiKey: string | null;
  /** The variable that holds the key, for error messages and the "Not configured" hint. */
  envKey: `${(typeof ENV_PREFIX)[ProviderId]}_API_KEY`;
  /** Whose key `apiKey` is (Phase 2, M3b): the user's own key from settings, or the server's environment. */
  keySource: "user" | "server" | null;
  /** Whether the model lists come from the user's settings or the environment. */
  modelsSource: "user" | "server";
  models: string[];
  fallbackModels: string[];
};

export type AiConfig = {
  providers: Record<ProviderId, ProviderConfig>;
  defaultModel: ModelRef;
  /** Mock mode answers for every listed model without keys. */
  mock: boolean;
};

/** Defaults when a variable is missing (agreed in review 3). */
const DEFAULT_MODELS: Record<ProviderId, string[]> = {
  sarvam: ["sarvam-105b"],
  groq: ["openai/gpt-oss-120b"],
  gemini: ["gemini-3.8-flash"],
};
const DEFAULT_FALLBACK_MODELS: Record<ProviderId, string[]> = {
  sarvam: [],
  groq: [],
  gemini: ["gemini-3.7-flash", "gemini-3.5-flash"],
};

const MODEL_ID_PATTERN = /^[A-Za-z0-9._/-]{1,100}$/;
const MODEL_KEY_PATTERN = new RegExp(`^(${PROVIDER_IDS.join("|")}):([A-Za-z0-9._/-]{1,100})$`);

const modelListSchema = (variable: string) =>
  z
    .string()
    .transform((value) =>
      value
        .split(",")
        .map((id) => id.trim())
        .filter((id) => id !== ""),
    )
    .refine((ids) => ids.every((id) => MODEL_ID_PATTERN.test(id)), {
      error: `${variable} must be a comma-separated list of model ids (letters, digits and . _ / - only).`,
    });

export function modelKey(provider: ProviderId, modelId: string): string {
  return `${provider}:${modelId}`;
}

/** Parses "provider:model" into its parts, or null when it isn't one. Doesn't check that it's configured. */
export function parseModelKey(key: string): ModelRef | null {
  const match = MODEL_KEY_PATTERN.exec(key.trim());
  if (!match) return null;
  const provider = PROVIDER_IDS.find((id) => id === match[1]);
  return provider ? { key: modelKey(provider, match[2]), provider, modelId: match[2] } : null;
}

function readList(name: string, fallback: string[]): string[] {
  const raw = process.env[name];
  if (raw === undefined || raw.trim() === "") return fallback;
  const parsed = modelListSchema(name).safeParse(raw);
  if (!parsed.success) throw new Error(z.prettifyError(parsed.error));
  return parsed.data;
}

function readProvider(id: ProviderId): ProviderConfig {
  const prefix = ENV_PREFIX[id];
  const key = process.env[`${prefix}_API_KEY`]?.trim() ?? "";
  const models = readList(`${prefix}_MODELS`, DEFAULT_MODELS[id]);
  if (models.length === 0) throw new Error(`${prefix}_MODELS must list at least one model.`);
  return {
    id,
    apiKey: key === "" ? null : key,
    envKey: `${prefix}_API_KEY`,
    keySource: key === "" ? null : "server",
    modelsSource: "server",
    models,
    fallbackModels: readList(`${prefix}_FALLBACK_MODELS`, DEFAULT_FALLBACK_MODELS[id]),
  };
}

/** The providers as the server's environment configures them. Throws an error naming the variable when invalid. */
export function readEnvProviders(): Record<ProviderId, ProviderConfig> {
  return { sarvam: readProvider("sarvam"), groq: readProvider("groq"), gemini: readProvider("gemini") };
}

/** The AI provider configuration from the environment. Throws an error that names the variable when it is invalid. */
export function getAiConfig(): AiConfig {
  const providers = readEnvProviders();
  const mock = getAiMode() === "mock";
  return { providers, defaultModel: resolveDefaultModel(providers, mock), mock };
}

/** A user's own provider settings (M3b), already validated and decrypted. Anything missing falls back to the environment. */
export type UserAiOverrides = {
  defaultModel: string | null;
  providers: Partial<Record<ProviderId, { apiKey?: string; models?: string[]; fallbackModels?: string[] }>>;
};

/**
 * The configuration for one user: their keys and model lists replace the environment's, provider by provider.
 * Unlike the environment, a user's settings never make the configuration invalid: a default model they can no
 * longer use is skipped, then the environment's default, then the first provider that can answer.
 */
export function mergeUserConfig(env: AiConfig, user: UserAiOverrides): AiConfig {
  const providers = { ...env.providers };
  for (const id of PROVIDER_IDS) {
    const own = user.providers[id];
    if (!own) continue;
    providers[id] = {
      ...env.providers[id],
      ...(own.apiKey ? { apiKey: own.apiKey, keySource: "user" as const } : {}),
      ...(own.models && own.models.length > 0 ? { models: own.models, fallbackModels: own.fallbackModels ?? [], modelsSource: "user" as const } : {}),
    };
  }
  const merged = { providers, mock: env.mock, defaultModel: env.defaultModel };
  const usable = (key: string | null) => {
    const model = key === null ? null : parseModelKey(key);
    return model && isAvailable(merged, model) ? model : null;
  };
  return { ...merged, defaultModel: usable(user.defaultModel) ?? usable(env.defaultModel.key) ?? firstAnswering(providers, env.mock) };
}

function resolveDefaultModel(providers: Record<ProviderId, ProviderConfig>, mock: boolean): ModelRef {
  const raw = process.env.AI_DEFAULT_MODEL?.trim() ?? "";
  if (raw !== "") {
    const parsed = parseModelKey(raw);
    if (!parsed || !providers[parsed.provider].models.includes(parsed.modelId)) {
      throw new Error(`AI_DEFAULT_MODEL "${raw}" is not one of the configured models (provider:model from the *_MODELS lists).`);
    }
    return parsed;
  }
  return firstAnswering(providers, mock);
}

function firstAnswering(providers: Record<ProviderId, ProviderConfig>, mock: boolean): ModelRef {
  // The first provider that can answer, in order. Sarvam comes first, so a Sarvam-only
  // setup behaves exactly as before Phase 2, and with no key at all the error still names SARVAM_API_KEY.
  const provider = PROVIDER_IDS.find((id) => mock || providers[id].apiKey !== null) ?? "sarvam";
  const modelId = providers[provider].models[0];
  return { key: modelKey(provider, modelId), provider, modelId };
}

/** Whether the model can be used now: it is listed, and its provider has a key (or mock mode is on). */
export function isAvailable(config: AiConfig, model: ModelRef): boolean {
  const provider = config.providers[model.provider];
  return provider.models.includes(model.modelId) && (config.mock || provider.apiKey !== null);
}

/** The models to try after `model` when its quota is exhausted: its provider's fallback list, without itself. */
export function fallbackModels(config: AiConfig, model: ModelRef): ModelRef[] {
  return config.providers[model.provider].fallbackModels
    .filter((modelId) => modelId !== model.modelId)
    .map((modelId) => ({ key: modelKey(model.provider, modelId), provider: model.provider, modelId }));
}
