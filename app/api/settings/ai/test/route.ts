import { z } from "zod";
import { parseRequestBody } from "@/lib/request";
import { requireUser } from "@/services/auth/guard";
import { PROVIDER_IDS } from "@/services/ai/providers/config";
import { testConnection } from "@/services/ai/providers/connection-test";
import { requestAiConfig } from "@/services/ai/providers/models";
import { API_KEY_PATTERN } from "@/services/ai/providers/secrets";

/** A key typed in the form (before saving it), or none to test the key the user's requests would use now. */
const testRequestSchema = z.object({
  provider: z.enum(PROVIDER_IDS),
  apiKey: z.string().trim().regex(API_KEY_PATTERN, "That doesn't look like an API key.").optional(),
});

/** Settings → AI providers → Test connection (Phase 2, M3b). */
export async function POST(request: Request): Promise<Response> {
  const auth = await requireUser(request);
  if (!auth.ok) return auth.response;
  const body = await parseRequestBody(request, testRequestSchema);
  if (!body.ok) return body.response;

  const loaded = await requestAiConfig(auth.user.id);
  if (!loaded.ok) return loaded.response;
  const provider = loaded.config.providers[body.data.provider];
  const apiKey = body.data.apiKey ?? provider.apiKey;
  if (!apiKey) return Response.json({ ok: false, message: "There's no key to test. Paste a key first." });
  return Response.json(await testConnection(body.data.provider, apiKey, provider.models[0]));
}
