import { parseRequestBody } from "@/lib/request";
import { requireUser } from "@/services/auth/guard";
import { aiSettingsChangeSchema, applyAiSettingsChange, loadAiSettingsView } from "@/services/ai/providers/settings";
import { getDb } from "@/services/db/client";

/*
 * Settings → AI providers (Phase 2, M3b). GET shows the user's keys (last 4 characters only), models and default;
 * PATCH makes one change and answers with the updated settings. Keys are never sent back.
 */

export async function GET(request: Request): Promise<Response> {
  const auth = await requireUser(request);
  if (!auth.ok) return auth.response;
  return Response.json(await loadAiSettingsView(getDb(), auth.user.id));
}

export async function PATCH(request: Request): Promise<Response> {
  const auth = await requireUser(request);
  if (!auth.ok) return auth.response;
  const body = await parseRequestBody(request, aiSettingsChangeSchema);
  if (!body.ok) return body.response;

  const result = await applyAiSettingsChange(getDb(), auth.user.id, body.data);
  if (!result.ok) return Response.json({ error: result.message }, { status: result.status });
  return Response.json(await loadAiSettingsView(getDb(), auth.user.id));
}
