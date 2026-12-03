import { z } from "zod";
import { AI_RUN_KINDS, AI_RUN_STATUSES, type AiStreamEvent, type ChatRequest, type GenerateRequest, type Outline, type OutlineRequest } from "@/features/ai/types";
import { outlineSchema } from "@/features/ai/utils/slide-input";
import { aiStepSchema, readStreamEvents } from "@/features/ai/utils/stream-protocol";
import { currentModelChoice } from "@/features/ai/hooks/use-model-choice";

export class AiRequestError extends Error {
  constructor(
    message: string,
    readonly retryable: boolean,
  ) {
    super(message);
    this.name = "AiRequestError";
  }
}

/**
 * Identifies an AI request to the server's run log (M5): the browser picks the run id, so the steps it
 * shows live are the same run the Activity view loads later. `deckId` links the run to a presentation.
 */
export type RunContext = { runId: string; deckId: string | null };

export function newRunContext(deckId: string | null): RunContext {
  return { runId: crypto.randomUUID(), deckId };
}

/**
 * Adds the model the user chose (Phase 2) unless the request names one. Without a choice the server uses its
 * default, so every AI request goes through here rather than each caller remembering to add it.
 */
function withModelChoice<T extends { model?: string }>(request: T): T {
  const model = request.model ?? currentModelChoice();
  return model === undefined ? request : { ...request, model };
}

/** Sends one chat turn and yields its validated stream events. */
export function streamChat(request: ChatRequest, signal: AbortSignal, run?: RunContext): AsyncGenerator<AiStreamEvent> {
  return streamEvents("/api/ai/chat", withModelChoice(request), signal, run);
}

/** Generates outline items and yields validated stream events as slides are written. */
export function streamGeneration(request: GenerateRequest, signal: AbortSignal, run?: RunContext): AsyncGenerator<AiStreamEvent> {
  return streamEvents("/api/ai/generate", withModelChoice(request), signal, run);
}

const outlineResponseSchema = z.object({ outline: outlineSchema });
const aiFailureResponseSchema = z.object({
  error: z.object({ message: z.string().max(500), retryable: z.boolean() }),
});

/** Drafts an outline for the user to review. The response is validated like any AI output. */
export async function requestOutline(request: OutlineRequest, signal: AbortSignal, run?: RunContext): Promise<Outline> {
  const response = await post("/api/ai/outline", withModelChoice(request), signal, run);
  const body: unknown = await response.json().catch(() => null);

  if (response.ok) {
    const parsed = outlineResponseSchema.safeParse(body);
    if (parsed.success) return parsed.data.outline;
    console.error("The outline response was invalid:", z.prettifyError(parsed.error));
    throw new AiRequestError("The AI returned an outline that couldn't be used. Try again.", true);
  }

  const failure = aiFailureResponseSchema.safeParse(body);
  if (failure.success) throw new AiRequestError(failure.data.error.message, failure.data.error.retryable);
  throw unexpectedResponse(response.status, body);
}

/**
 * Posts a request and yields its validated NDJSON events. Lines that fail validation are
 * logged and skipped. The generator ends when the response ends; callers decide what a
 * stream without `done` or `error` means.
 */
async function* streamEvents(path: string, body: unknown, signal: AbortSignal, run?: RunContext): AsyncGenerator<AiStreamEvent> {
  const response = await post(path, body, signal, run);
  if (!response.ok || !response.body) {
    throw unexpectedResponse(response.status, await response.text().catch(() => ""));
  }

  for await (const line of readStreamEvents(response.body, signal)) {
    if (line.ok) yield line.event;
    else console.error("Ignored an invalid AI stream event:", line.message);
  }
  // A stopped request ends the stream early; report it as an abort, not as a lost connection.
  signal.throwIfAborted();
}

function post(path: string, body: unknown, signal: AbortSignal, run?: RunContext): Promise<Response> {
  const headers: Record<string, string> = { "Content-Type": "application/json" };
  if (run) headers["x-run-id"] = run.runId;
  if (run?.deckId) headers["x-deck-id"] = run.deckId;
  return fetch(new URL(path, window.location.href), {
    method: "POST",
    headers,
    body: JSON.stringify(body),
    signal,
  });
}

const pastRunSchema = z.object({
  id: z.string().max(64),
  kind: z.enum(AI_RUN_KINDS),
  status: z.enum(AI_RUN_STATUSES),
  title: z.string().max(300),
  createdAt: z.iso.datetime(),
  finishedAt: z.iso.datetime().nullable(),
  steps: z.array(aiStepSchema).max(500),
});
/** An earlier AI run of a deck, as the server logged it (at most 7 days old). */
export type PastRun = z.infer<typeof pastRunSchema>;

export type PastRunsResult = { ok: true; runs: PastRun[] } | { ok: false; message: string };

/** The deck's logged AI runs, newest first. A run that fails validation is left out. */
export async function fetchPastRuns(deckId: string, signal?: AbortSignal): Promise<PastRunsResult> {
  const failed = { ok: false, message: "Earlier AI activity couldn't be loaded." } as const;
  let response: Response;
  try {
    response = await fetch(new URL(`/api/decks/${encodeURIComponent(deckId)}/runs`, window.location.href), { signal, cache: "no-store" });
  } catch {
    return failed;
  }
  const body: unknown = await response.json().catch(() => null);
  if (!response.ok) return response.status === 401 ? { ok: false, message: SESSION_ENDED_MESSAGE } : failed;
  const list = z.object({ runs: z.array(z.unknown()) }).safeParse(body);
  if (!list.success) return failed;
  return {
    ok: true,
    runs: list.data.runs.flatMap((candidate) => {
      const parsed = pastRunSchema.safeParse(candidate);
      return parsed.success ? [parsed.data] : [];
    }),
  };
}

/** Shown when a request is refused because the session has ended (the server answered 401). */
export const SESSION_ENDED_MESSAGE = "Your session has ended. Sign in again to continue.";

function unexpectedResponse(status: number, detail: unknown): AiRequestError {
  if (status === 401) return new AiRequestError(SESSION_ENDED_MESSAGE, false);
  console.error(`AI request failed with ${status}:`, typeof detail === "string" ? detail.slice(0, 500) : detail);
  return status >= 500
    ? new AiRequestError("The server couldn't handle the request. Try again.", true)
    : new AiRequestError("The request was rejected. Reload the page and try again.", false);
}
