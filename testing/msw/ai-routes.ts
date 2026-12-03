import { http, HttpResponse } from "msw";
import type { AiErrorCode, AiStreamEvent, Outline } from "@/features/ai/types";
import type { PastRun } from "@/services/ai/api/api";
import { encodeStreamEvent, NDJSON_CONTENT_TYPE } from "@/features/ai/utils/stream-protocol";
import { server } from "./server";

const CHAT_ROUTE = "*/api/ai/chat";
const OUTLINE_ROUTE = "*/api/ai/outline";
const GENERATE_ROUTE = "*/api/ai/generate";

/**
 * Answers successive requests to a streaming AI route with one list of events per request (the
 * last list is reused if more requests arrive) and records each request body for assertions.
 */
function mockEventStreamRoute(route: string, responses: AiStreamEvent[][]): RecordedRequests {
  const requests: unknown[] = [];
  const runs: RunHeaders[] = [];
  server.use(
    http.post(route, async ({ request }) => {
      requests.push(await request.json());
      runs.push(runHeaders(request));
      const events = responses[Math.min(requests.length - 1, responses.length - 1)];
      return new HttpResponse(events.map(encodeStreamEvent).join(""), {
        headers: { "Content-Type": NDJSON_CONTENT_TYPE },
      });
    }),
  );
  return { requests, runs };
}

/** Request bodies, and the run headers each request carried (see `RunContext`). */
type RecordedRequests = { requests: unknown[]; runs: RunHeaders[] };
type RunHeaders = { runId: string | null; deckId: string | null };

function runHeaders(request: Request): RunHeaders {
  return { runId: request.headers.get("x-run-id"), deckId: request.headers.get("x-deck-id") };
}

export function mockChatRoute(...responses: AiStreamEvent[][]): RecordedRequests {
  return mockEventStreamRoute(CHAT_ROUTE, responses);
}

export function mockGenerateRoute(...responses: AiStreamEvent[][]): RecordedRequests {
  return mockEventStreamRoute(GENERATE_ROUTE, responses);
}

type OutlineRouteResponse =
  | { outline: Outline }
  | { error: { code: AiErrorCode; message: string; retryable: boolean } };

/** Answers outline requests like the real route: 200 with the outline, or 502 with an AI failure. */
export function mockOutlineRoute(response: OutlineRouteResponse): RecordedRequests {
  const requests: unknown[] = [];
  const runs: RunHeaders[] = [];
  server.use(
    http.post(OUTLINE_ROUTE, async ({ request }) => {
      requests.push(await request.json());
      runs.push(runHeaders(request));
      return "outline" in response ? HttpResponse.json(response) : HttpResponse.json(response, { status: 502 });
    }),
  );
  return { requests, runs };
}

/**
 * Answers a chat request with a stream that stays open, so a test can check the UI in the
 * middle of a turn and then send the rest of the events.
 */
export function mockOpenChatStream(...initialEvents: AiStreamEvent[]) {
  const encoder = new TextEncoder();
  let controller: ReadableStreamDefaultController<Uint8Array> | undefined;

  const enqueue = (events: AiStreamEvent[]) => {
    for (const event of events) controller?.enqueue(encoder.encode(encodeStreamEvent(event)));
  };

  server.use(
    http.post(
      CHAT_ROUTE,
      () =>
        new HttpResponse(
          new ReadableStream<Uint8Array>({
            start(streamController) {
              controller = streamController;
              enqueue(initialEvents);
            },
          }),
          { headers: { "Content-Type": NDJSON_CONTENT_TYPE } },
        ),
    ),
  );

  return {
    send: (...events: AiStreamEvent[]) => enqueue(events),
    close: () => controller?.close(),
  };
}

/** Answers `GET /api/decks/:id/runs` (the Activity view's earlier runs) with the given runs, or none. */
export function mockPastRuns(runs: PastRun[] = [], { status = 200 }: { status?: number } = {}): { requests: string[] } {
  const requests: string[] = [];
  server.use(
    http.get("*/api/decks/:id/runs", ({ params }) => {
      requests.push(String(params.id));
      return status === 200 ? HttpResponse.json({ runs }) : HttpResponse.json({ error: { code: "unavailable", message: "Down" } }, { status });
    }),
  );
  return { requests };
}
