import "server-only";
import type { Database } from "@/services/db/client";
import { readAiSettings, type StoredAiSettings } from "@/services/db/ai-settings";
import { type AiConfig, getAiConfig, mergeUserConfig, PROVIDER_IDS, type ProviderId, type UserAiOverrides } from "./config";
import { decryptApiKey } from "./secrets";

/*
 * The AI configuration for one signed-in user (Phase 2, M3b): their own keys and model lists from Settings → AI
 * providers, over the server's environment. Used by every AI route and by the model chooser; `npm run eval` uses the
 * environment only.
 */

/** Decrypts the user's keys; a key that can't be decrypted (e.g. AI_KEYS_SECRET changed) is left out and reported. */
export function userOverrides(userId: string, stored: StoredAiSettings): { overrides: UserAiOverrides; unreadable: ProviderId[] } {
  const unreadable: ProviderId[] = [];
  const providers: UserAiOverrides["providers"] = {};
  for (const provider of PROVIDER_IDS) {
    const key = stored.keys[provider];
    const apiKey = key ? decryptApiKey(key.encryptedKey, { userId, provider }) : null;
    if (key && apiKey === null) unreadable.push(provider);
    const models = stored.providers[provider];
    if (apiKey || models) providers[provider] = { ...(apiKey ? { apiKey } : {}), ...(models ?? {}) };
  }
  return { overrides: { defaultModel: stored.defaultModel, providers }, unreadable };
}

/**
 * The user's configuration. An invalid environment throws (a server problem); if the user's settings can't be read,
 * the environment's configuration is used, so AI keeps working.
 */
export async function getUserAiConfig(getDb: () => Database, userId: string): Promise<AiConfig> {
  const env = getAiConfig();
  let stored: StoredAiSettings;
  try {
    stored = await readAiSettings(getDb(), userId);
  } catch (error) {
    console.error("The user's AI settings couldn't be read; using the server's configuration:", error);
    return env;
  }
  const { overrides, unreadable } = userOverrides(userId, stored);
  if (unreadable.length > 0) console.error(`Saved API keys of user ${userId} couldn't be decrypted (${unreadable.join(", ")}); they were ignored.`);
  return mergeUserConfig(env, overrides);
}
