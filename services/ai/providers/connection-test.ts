import "server-only";
import type { ProviderId } from "./config";
import { modelLabel } from "./models";
import { PROFILES } from "./profiles";

/*
 * Settings → AI providers → Test connection (Phase 2, M3b): one small, non-streamed request with the key and the
 * provider's first model, so users learn right away whether the key works and the model is available to it. The
 * key is never logged; only the HTTP status is.
 */

export type ConnectionResult = { ok: boolean; message: string };

const TIMEOUT_MS = 20_000;

export async function testConnection(provider: ProviderId, apiKey: string, modelId: string): Promise<ConnectionResult> {
  const profile = PROFILES[provider];
  const model = `${modelLabel(modelId)} (${modelId})`;
  let response: Response;
  try {
    response = await fetch(profile.url, {
      method: "POST",
      headers: { "Content-Type": "application/json", ...profile.headers(apiKey) },
      body: JSON.stringify({
        model: modelId,
        messages: [{ role: "user", content: "Reply with OK." }],
        stream: false,
        ...profile.reasoning(modelId, "off"),
        max_tokens: profile.maxTokens(modelId, 64),
      }),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
  } catch {
    return { ok: false, message: `Couldn't reach ${profile.label}. Check the server's internet connection and try again.` };
  }
  await response.text().catch(() => "");
  if (response.ok) return { ok: true, message: `Connected: ${profile.label} answered with ${model}.` };
  console.warn(`Connection test for ${profile.label} (${modelId}) answered ${response.status}.`);
  if (response.status === 401 || response.status === 403) return { ok: false, message: `${profile.label} rejected this key.` };
  if (response.status === 404) return { ok: false, message: `The key works, but ${profile.label} doesn't offer ${model} to it. Change the model list.` };
  if (response.status === 429) return { ok: true, message: `The key works, but ${profile.label} is rate limiting it right now.` };
  if (response.status === 400) return { ok: false, message: `${profile.label} refused the request for ${model} (400). The model id may be wrong.` };
  return { ok: false, message: `${profile.label} is unavailable right now (${response.status}). Try again later.` };
}
