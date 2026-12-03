import { chatRequestSchema, eventStreamResponse } from "@/features/ai/utils/stream-protocol";
import { parseRequestBody } from "@/lib/request";
import { runChatTurn } from "@/services/ai/agents/chat-agent";
import { requireUser } from "@/services/auth/guard";
import { openRunLog, runIdentity, runOutcome } from "@/services/ai/run-log";
import { createSteps } from "@/services/ai/steps";
import { AiStreamEventType } from "@/features/ai/types";
import { modelSession } from "@/services/ai/providers/client";
import { modelSwitchMessage, resolveRequestModel } from "@/services/ai/providers/models";
import { getDb } from "@/services/db/client";

/** A turn can take several model rounds; each is usually a few seconds. */
export const maxDuration = 120;

export async function POST(request: Request): Promise<Response> {
  const auth = await requireUser(request);
  if (!auth.ok) return auth.response;

  const body = await parseRequestBody(request, chatRequestSchema);
  if (!body.ok) return body.response;
  const requested = await resolveRequestModel(body.data.model, auth.user.id);
  if (!requested.ok) return requested.response;

  // The run and its steps are saved for the Activity view (chat requests are stored without the deck).
  const { runId, deckId } = runIdentity(request);
  const { messages, selectedSlideId } = body.data;
  const log = await openRunLog(getDb, { runId, userId: auth.user.id, deckId, kind: "chat", request: { messages, selectedSlideId, model: requested.model.key } });

  // `request.signal` aborts when the browser disconnects or presses Stop, which also cancels the Sarvam request.
  return eventStreamResponse(async (send) => {
    const outcome = runOutcome();
    const emit: typeof send = (event) => {
      outcome.observe(event);
      send(event);
    };
    const model = modelSession(requested.model, (from, to) => emit({ type: AiStreamEventType.Warning, message: modelSwitchMessage(from, to) }), { config: requested.config });
    const steps = createSteps({ emit, log, modelKey: () => model.model.key });
    await runChatTurn({ ...body.data, signal: request.signal, emit, steps, model });
    await log?.finish(outcome.status(request.signal.aborted));
  });
}
