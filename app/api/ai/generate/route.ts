import { eventStreamResponse, generateRequestSchema } from "@/features/ai/utils/stream-protocol";
import { parseRequestBody } from "@/lib/request";
import { generateSlides } from "@/services/ai/agents/slide-generator";
import { requireUser } from "@/services/auth/guard";
import { openRunLog, runIdentity, runOutcome } from "@/services/ai/run-log";
import { createSteps } from "@/services/ai/steps";
import { AiStreamEventType } from "@/features/ai/types";
import { modelSession } from "@/services/ai/providers/client";
import { modelSwitchMessage, resolveRequestModel } from "@/services/ai/providers/models";
import { getDb } from "@/services/db/client";

/** Vercel Hobby's limit. Slides are generated one at a time, a few seconds each, for at most 12 slides. */
export const maxDuration = 300;

export async function POST(request: Request): Promise<Response> {
  const auth = await requireUser(request);
  if (!auth.ok) return auth.response;

  const body = await parseRequestBody(request, generateRequestSchema);
  if (!body.ok) return body.response;
  const requested = await resolveRequestModel(body.data.model, auth.user.id);
  if (!requested.ok) return requested.response;

  const { runId, deckId } = runIdentity(request);
  const log = await openRunLog(getDb, { runId, userId: auth.user.id, deckId, kind: "generate", request: body.data });

  // `request.signal` aborts when the browser disconnects or presses Stop, which also cancels the Sarvam request.
  return eventStreamResponse(async (send) => {
    const outcome = runOutcome();
    const emit: typeof send = (event) => {
      outcome.observe(event);
      send(event);
    };
    // An exhausted quota moves the rest of the run to the provider's next model, and the user is told.
    const model = modelSession(requested.model, (from, to) => emit({ type: AiStreamEventType.Warning, message: modelSwitchMessage(from, to) }), { config: requested.config });
    const steps = createSteps({ emit, log, modelKey: () => model.model.key });
    await generateSlides({ ...body.data, signal: request.signal, emit, steps, model });
    await log?.finish(outcome.status(request.signal.aborted));
  });
}
