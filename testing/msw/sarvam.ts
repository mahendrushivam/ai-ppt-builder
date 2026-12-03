import { http, HttpResponse } from "msw";
import { PROFILES } from "@/services/ai/providers/profiles";

/** Sarvam's chat completions URL, for tests that answer it directly. */
export const SARVAM_CHAT_URL = PROFILES.sarvam.url;
import { server } from "./server";

// The wire-format builder lives in app code, because the mock AI mode (`AI_MODE=mock`) uses it too.
export { sarvamSse, type SarvamStreamPart } from "@/services/ai/mock/sarvam-sse";

/**
 * Answers successive Sarvam requests with one SSE body per model round (the last body is
 * reused if more requests arrive) and records each request body for assertions.
 */
export function mockSarvamRounds(...rounds: string[]): { requests: unknown[] } {
  const requests: unknown[] = [];
  server.use(
    http.post(SARVAM_CHAT_URL, async ({ request }) => {
      requests.push(await request.json());
      const body = rounds[Math.min(requests.length - 1, rounds.length - 1)];
      return new HttpResponse(body, { headers: { "Content-Type": "text/event-stream; charset=utf-8" } });
    }),
  );
  return { requests };
}
