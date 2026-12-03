import "server-only";
import { and, eq, sql } from "drizzle-orm";
import { z } from "zod";
import type { Database } from "./client";
import { AI_PROVIDER_IDS, userAiKeys, userAiSettings } from "./schema";

/*
 * A user's AI provider settings (Phase 2, M3b): model lists and a default model (`user_ai_settings`), and their own
 * encrypted API keys (`user_ai_keys`). Every query is scoped by user id. The JSON document is untrusted and
 * validated on read; encryption and decryption happen in services/ai/providers (never here).
 */

export type AiProviderId = (typeof AI_PROVIDER_IDS)[number];

const modelIdSchema = z.string().regex(/^[A-Za-z0-9._/-]{1,100}$/);
export const MODEL_LIST_LIMITS = { models: 10, fallbackModels: 5 } as const;

export const providerModelsSchema = z.object({
  models: z.array(modelIdSchema).min(1).max(MODEL_LIST_LIMITS.models),
  fallbackModels: z.array(modelIdSchema).max(MODEL_LIST_LIMITS.fallbackModels),
});
export type ProviderModels = z.infer<typeof providerModelsSchema>;

const providersDocSchema = z.object({
  sarvam: providerModelsSchema.optional(),
  groq: providerModelsSchema.optional(),
  gemini: providerModelsSchema.optional(),
} satisfies Record<AiProviderId, z.ZodType>);
type ProvidersDoc = Partial<Record<AiProviderId, ProviderModels>>;

export type StoredKey = { encryptedKey: string; last4: string };

export type StoredAiSettings = {
  defaultModel: string | null;
  providers: ProvidersDoc;
  keys: Partial<Record<AiProviderId, StoredKey>>;
};

export async function readAiSettings(db: Database, userId: string): Promise<StoredAiSettings> {
  const [settingsRows, keyRows] = await Promise.all([
    db.select().from(userAiSettings).where(eq(userAiSettings.userId, userId)).limit(1),
    db.select().from(userAiKeys).where(eq(userAiKeys.userId, userId)),
  ]);
  const row = settingsRows[0];
  let providers: ProvidersDoc = {};
  if (row) {
    const parsed = providersDocSchema.safeParse(row.providers);
    if (parsed.success) providers = parsed.data;
    else console.error(`AI settings of user ${userId} are invalid and were ignored:`, z.prettifyError(parsed.error));
  }
  return {
    defaultModel: row?.defaultModel ?? null,
    providers,
    keys: Object.fromEntries(keyRows.map((key) => [key.provider, { encryptedKey: key.encryptedKey, last4: key.last4 }])),
  };
}

/** Replaces one provider's model lists (`null` goes back to the server's lists). */
export async function saveProviderModels(db: Database, userId: string, provider: AiProviderId, models: ProviderModels | null): Promise<void> {
  const change = models === null ? sql`${userAiSettings.providers} - ${provider}` : sql`${userAiSettings.providers} || ${JSON.stringify({ [provider]: models })}::jsonb`;
  const initial = models === null ? {} : { [provider]: models };
  await db
    .insert(userAiSettings)
    .values({ userId, providers: initial })
    .onConflictDoUpdate({ target: userAiSettings.userId, set: { providers: change, updatedAt: sql`now()` } });
}

export async function saveDefaultModel(db: Database, userId: string, defaultModel: string | null): Promise<void> {
  await db
    .insert(userAiSettings)
    .values({ userId, defaultModel })
    .onConflictDoUpdate({ target: userAiSettings.userId, set: { defaultModel, updatedAt: sql`now()` } });
}

export async function saveKey(db: Database, userId: string, provider: AiProviderId, key: StoredKey): Promise<void> {
  await db
    .insert(userAiKeys)
    .values({ userId, provider, ...key })
    .onConflictDoUpdate({ target: [userAiKeys.userId, userAiKeys.provider], set: { ...key, updatedAt: sql`now()` } });
}

export async function deleteKey(db: Database, userId: string, provider: AiProviderId): Promise<void> {
  await db.delete(userAiKeys).where(and(eq(userAiKeys.userId, userId), eq(userAiKeys.provider, provider)));
}
