import "server-only";
import { z } from "zod";
import type { Database } from "@/services/db/client";
import {
  deleteKey,
  MODEL_LIST_LIMITS,
  providerModelsSchema,
  readAiSettings,
  saveDefaultModel,
  saveKey,
  saveProviderModels,
} from "@/services/db/ai-settings";
import { getAiConfig, isAvailable, mergeUserConfig, parseModelKey, PROVIDER_IDS, type ProviderId } from "./config";
import { describeModels, type ModelOption } from "./models";
import { PROFILES } from "./profiles";
import { API_KEY_PATTERN, canStoreKeys, encryptApiKey, lastFour } from "./secrets";
import { userOverrides } from "./user-config";

/*
 * Settings → AI providers (Phase 2, M3b): what the page shows and the changes it can make. API keys go in and never
 * come out: the page only ever gets the last 4 characters of a saved key.
 */

/** One-click suggestions from each provider's model list (official SDKs, 2026-11). Availability is per key: use Test connection. */
export const MODEL_SUGGESTIONS: Record<ProviderId, Array<{ modelId: string; note: string }>> = {
  sarvam: [{ modelId: "sarvam-105b", note: "Tuned for Indian languages" }],
  groq: [
    { modelId: "moonshotai/kimi-k2-instruct-0905", note: "Built for tool use, no reasoning step" },
    { modelId: "openai/gpt-oss-120b", note: "Always reasons a little (lowest level: low)" },
    { modelId: "openai/gpt-oss-20b", note: "Smaller gpt-oss, always reasons a little" },
    { modelId: "llama-3.3-70b-versatile", note: "No reasoning step" },
  ],
  gemini: [
    { modelId: "gemini-3.5-flash", note: "Thinking can go down to minimal" },
    { modelId: "gemini-3.5-flash-lite", note: "Lightest Flash model" },
    { modelId: "gemini-3.8-flash", note: "Always thinks a little (lowest level: low)" },
    { modelId: "gemini-3.7-flash", note: "Always thinks a little (lowest level: low)" },
  ],
};

export type ProviderSettingsView = {
  id: ProviderId;
  label: string;
  /** Whose key is used: the user's own, the server's, or none. */
  keySource: "user" | "server" | "none";
  /** The last 4 characters of the user's own key. */
  keyLast4: string | null;
  /** A saved key that can't be decrypted any more (the server's secret changed): save it again. */
  keyUnreadable: boolean;
  models: string[];
  fallbackModels: string[];
  modelsSource: "user" | "server";
  serverModels: string[];
  suggestions: Array<{ modelId: string; note: string }>;
};

export type AiSettingsView = {
  canSaveKeys: boolean;
  /** The user's own default model, or null for the server's. */
  defaultModel: string | null;
  /** The model used when nothing is chosen, after applying the user's settings. */
  effectiveDefault: string;
  models: ModelOption[];
  providers: ProviderSettingsView[];
};

export async function loadAiSettingsView(db: Database, userId: string): Promise<AiSettingsView> {
  const env = getAiConfig();
  const stored = await readAiSettings(db, userId);
  const { overrides, unreadable } = userOverrides(userId, stored);
  const config = mergeUserConfig(env, overrides);
  return {
    canSaveKeys: canStoreKeys(),
    defaultModel: stored.defaultModel,
    effectiveDefault: config.defaultModel.key,
    models: describeModels(config),
    providers: PROVIDER_IDS.map((id) => {
      const provider = config.providers[id];
      return {
        id,
        label: PROFILES[id].label,
        keySource: provider.keySource ?? "none",
        keyLast4: provider.keySource === "user" ? (stored.keys[id]?.last4 ?? null) : null,
        keyUnreadable: unreadable.includes(id),
        models: provider.models,
        fallbackModels: provider.fallbackModels,
        modelsSource: provider.modelsSource,
        serverModels: env.providers[id].models,
        suggestions: MODEL_SUGGESTIONS[id],
      };
    }),
  };
}

const providerSchema = z.enum(PROVIDER_IDS);

/** The changes Settings → AI providers can make, one per request. */
export const aiSettingsChangeSchema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("saveKey"), provider: providerSchema, apiKey: z.string().trim().regex(API_KEY_PATTERN, "That doesn't look like an API key.") }),
  z.object({ action: z.literal("removeKey"), provider: providerSchema }),
  z.object({ action: z.literal("saveModels"), provider: providerSchema, ...providerModelsSchema.shape }),
  z.object({ action: z.literal("resetModels"), provider: providerSchema }),
  z.object({ action: z.literal("setDefaultModel"), model: z.string().max(120).nullable() }),
]);
export type AiSettingsChange = z.infer<typeof aiSettingsChangeSchema>;

type ChangeResult = { ok: true } | { ok: false; status: number; message: string };

export async function applyAiSettingsChange(db: Database, userId: string, change: AiSettingsChange): Promise<ChangeResult> {
  switch (change.action) {
    case "saveKey": {
      if (!canStoreKeys()) return { ok: false, status: 409, message: "Saving API keys needs AI_KEYS_SECRET on the server. Ask your administrator." };
      const encryptedKey = encryptApiKey(change.apiKey, { userId, provider: change.provider });
      await saveKey(db, userId, change.provider, { encryptedKey, last4: lastFour(change.apiKey) });
      return { ok: true };
    }
    case "removeKey":
      await deleteKey(db, userId, change.provider);
      return { ok: true };
    case "saveModels": {
      const models = unique(change.models);
      const fallbackModels = unique(change.fallbackModels).filter((modelId) => !models.includes(modelId));
      if (models.length > MODEL_LIST_LIMITS.models) return { ok: false, status: 400, message: `List at most ${MODEL_LIST_LIMITS.models} models.` };
      await saveProviderModels(db, userId, change.provider, { models, fallbackModels });
      return { ok: true };
    }
    case "resetModels":
      await saveProviderModels(db, userId, change.provider, null);
      return { ok: true };
    case "setDefaultModel": {
      if (change.model !== null) {
        const model = parseModelKey(change.model);
        const stored = await readAiSettings(db, userId);
        const config = mergeUserConfig(getAiConfig(), userOverrides(userId, stored).overrides);
        if (!model || !isAvailable(config, model)) return { ok: false, status: 400, message: "Choose a model that is listed and has a key." };
      }
      await saveDefaultModel(db, userId, change.model);
      return { ok: true };
    }
  }
}

function unique(ids: string[]): string[] {
  return [...new Set(ids.map((id) => id.trim()).filter((id) => id !== ""))];
}
