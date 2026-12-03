import { http, HttpResponse } from "msw";
import type { ProviderId } from "@/services/ai/providers/config";
import { PROFILES } from "@/services/ai/providers/profiles";
import { sarvamSse, type SarvamStreamPart } from "@/services/ai/mock/sarvam-sse";
import { server } from "./server";

/*
 * Mocked AI providers for tests (Phase 2, review 3): each provider's URL answers in that provider's streaming shape,
 * and every request is recorded with its headers, so tests can check the model and the dummy key from .env.test.
 * The Groq shape (one complete chunk) and Gemini's (incremental chunks) were confirmed by the team with real keys (review 5).
 */

export type StreamPart = SarvamStreamPart;

function sse(chunks: object[]): string {
  return [...chunks.map((chunk) => `data: ${JSON.stringify(chunk)}\n\n`), "data: [DONE]\n\n"].join("");
}

const chunk = (model: string, delta: object, finishReason: string | null = null, extra: object = {}) => ({
  id: "chatcmpl-mock",
  object: "chat.completion.chunk",
  model,
  choices: [{ index: 0, delta, finish_reason: finishReason }],
  ...extra,
});

/**
 * Groq: the whole answer arrives in one chunk (verified by the team with real keys, review 5): content or complete
 * tool calls (with `index`), the finish reason and `x_groq.usage` together. Reasoning, if any, is in `delta.reasoning`.
 */
export function groqSse(parts: StreamPart[], model = "openai/gpt-oss-120b"): string {
  const reasoning = parts.flatMap((part) => ("reasoning" in part ? [part.reasoning] : [])).join("");
  const content = parts.flatMap((part) => ("content" in part ? [part.content] : [])).join("");
  const toolCalls = parts.flatMap((part) => ("toolCall" in part ? [part.toolCall] : []));
  const finish = parts.flatMap((part) => ("finish" in part ? [part.finish] : [])).at(-1) ?? "stop";
  const delta = {
    role: "assistant",
    ...(reasoning ? { reasoning } : {}),
    ...(content ? { content } : {}),
    ...(toolCalls.length > 0
      ? { tool_calls: toolCalls.map(({ id, name, arguments: args }, index) => ({ index, id, type: "function", function: { name, arguments: args } })) }
      : {}),
  };
  return sse([chunk(model, delta, finish, { x_groq: { id: "req_mock", usage: { prompt_tokens: 120, completion_tokens: 30, total_tokens: 150 } } })]);
}

/**
 * Gemini (OpenAI-compatible endpoint): streams incrementally, one chunk per piece of content or tool call (verified
 * by the team, review 5); each tool call arrives whole in its chunk, without `index`; usage on the last chunk.
 */
export function geminiSse(parts: StreamPart[], model = "gemini-3.8-flash"): string {
  const chunks: object[] = [];
  for (const part of parts) {
    if ("reasoning" in part) continue; // thinking isn't streamed back here
    if ("content" in part) chunks.push(chunk(model, { role: "assistant", content: part.content }));
    else if ("finish" in part) chunks.push(chunk(model, {}, part.finish, { usage: { prompt_tokens: 110, completion_tokens: 25, total_tokens: 135 } }));
    else chunks.push(chunk(model, { role: "assistant", tool_calls: [{ id: part.toolCall.id, type: "function", function: { name: part.toolCall.name, arguments: part.toolCall.arguments } }] }));
  }
  return sse(chunks);
}

export function providerSse(provider: ProviderId, parts: StreamPart[]): string {
  if (provider === "groq") return groqSse(parts);
  if (provider === "gemini") return geminiSse(parts);
  return sarvamSse(parts);
}

export type RecordedRequest = { body: Record<string, unknown>; headers: Headers };

/**
 * Answers successive requests to one provider with one SSE body per model round (the last body is reused),
 * recording each request. A round given as a number is answered with that HTTP status instead.
 */
export function mockProviderRounds(provider: ProviderId, ...rounds: (string | number)[]): { requests: RecordedRequest[] } {
  const requests: RecordedRequest[] = [];
  server.use(
    http.post(PROFILES[provider].url, async ({ request }) => {
      requests.push({ body: (await request.json()) as Record<string, unknown>, headers: request.headers });
      const round = rounds[Math.min(requests.length - 1, rounds.length - 1)];
      return typeof round === "number"
        ? HttpResponse.json({ error: { message: "mocked failure" } }, { status: round })
        : new HttpResponse(round, { headers: { "Content-Type": "text/event-stream; charset=utf-8" } });
    }),
  );
  return { requests };
}
