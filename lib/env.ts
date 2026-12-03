import "server-only";
import { z } from "zod";

const databaseEnvSchema = z.object({
  DATABASE_URL: z
    .string()
    .trim()
    .min(1, "DATABASE_URL is not set. Copy .env.example to .env.local and start the database with `npm run db:up`.")
    .refine((url) => /^postgres(ql)?:\/\//.test(url), { error: "DATABASE_URL must be a postgres:// URL." }),
});

/** Database settings, kept apart from the AI settings (services/ai/providers/config.ts) so the database never needs an AI key. */
export function getDatabaseEnv(): z.infer<typeof databaseEnvSchema> {
  const parsed = databaseEnvSchema.safeParse(process.env);
  if (!parsed.success) throw new Error(z.prettifyError(parsed.error));
  return parsed.data;
}

export type AiMode = "live" | "mock";

/**
 * Which AI the server talks to. `live` (the default) calls the configured providers (Sarvam, Groq, Gemini; see
 * services/ai/providers/config.ts); `mock` replays canned responses for every model, for local development without keys
 * (`services/ai/mock`). Mock mode is refused in production builds, so it can't ship by accident.
 */
export function getAiMode(): AiMode {
  const raw = (process.env.AI_MODE ?? "").trim().toLowerCase() || "live";
  if (raw !== "live" && raw !== "mock") {
    throw new Error(`AI_MODE must be "live" or "mock", not "${raw}".`);
  }
  if (raw === "mock" && process.env.NODE_ENV === "production") {
    throw new Error("AI_MODE=mock is only for local development and is refused when NODE_ENV=production.");
  }
  return raw;
}
