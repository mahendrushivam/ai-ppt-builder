import { outlineRequestSchema } from "@/features/ai/utils/stream-protocol";
import { parseRequestBody } from "@/lib/request";
import { createOutline } from "@/services/ai/agents/outline-agent";
import { requireUser } from "@/services/auth/guard";
import { openRunLog, runIdentity } from "@/services/ai/run-log";
import { createSteps } from "@/services/ai/steps";
import { modelSession } from "@/services/ai/providers/client";
import { resolveRequestModel } from "@/services/ai/providers/models";
import { getDb } from "@/services/db/client";

/** One model call, plus a correction round and provider retries in the worst case. */
export const maxDuration = 60;

export async function POST(request: Request): Promise<Response> {
  const auth = await requireUser(request);
  if (!auth.ok) return auth.response;

  const body = await parseRequestBody(request, outlineRequestSchema);
  if (!body.ok) return body.response;
  const requested = await resolveRequestModel(body.data.model, auth.user.id);
  if (!requested.ok) return requested.response;

  const { runId, deckId } = runIdentity(request);
  const log = await openRunLog(getDb, { runId, userId: auth.user.id, deckId, kind: "outline", request: body.data });
  // Not streamed: the step is saved for the Activity view only. A switch to a fallback model is logged by the client.
  const model = modelSession(requested.model, undefined, { config: requested.config });
  const steps = createSteps({ emit: () => {}, log, modelKey: () => model.model.key });

  try {
    const result = await createOutline({ ...body.data, signal: request.signal, steps, model });
    await log?.finish(result.ok ? "succeeded" : "failed");
    return result.ok
      ? Response.json({ outline: result.outline })
      : Response.json({ error: result.failure }, { status: 502 });
  } catch (error) {
    // Only an aborted request throws; the browser is no longer waiting for a response.
    if (request.signal.aborted) {
      await log?.finish("cancelled");
      return new Response(null, { status: 499 });
    }
    throw error;
  }
}
