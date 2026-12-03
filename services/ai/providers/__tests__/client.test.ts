import { http, HttpResponse } from "msw";
import { afterEach, describe, expect, test, vi } from "vitest";
import { collectCompletion } from "@/features/ai/utils/chat-stream";
import { server } from "@/testing/msw/server";
import { sarvamSse } from "@/testing/msw/sarvam";
import { AiProviderError, AiProviderErrorKind, type ChatTool, streamCompletion } from "../client";
import type { ModelRef } from "../config";
import { PROFILES } from "../profiles";

/*
 * Mocked providers (review 3): MSW answers each provider's URL, and the keys are the dummies from .env.test.
 */

const TOOL: ChatTool = { type: "function", function: { name: "create_slide", description: "Write a slide.", parameters: { type: "object" } } };
const SSE_HEADERS = { "Content-Type": "text/event-stream; charset=utf-8" };
const okStream = () => sarvamSse([{ toolCall: { id: "call_1", name: "create_slide", arguments: "{}" } }, { finish: "tool_calls" }]);

type Captured = { url: string; headers: Headers; body: Record<string, unknown> };

/** Answers the provider's URL and records each request. `statuses` are answered in order (200 once they run out). */
function answer(provider: keyof typeof PROFILES, statuses: number[] = []): Captured[] {
  const captured: Captured[] = [];
  server.use(
    http.post(PROFILES[provider].url, async ({ request }) => {
      captured.push({ url: request.url, headers: request.headers, body: (await request.json()) as Record<string, unknown> });
      const status = statuses[captured.length - 1] ?? 200;
      return status === 200 ? new HttpResponse(okStream(), { headers: SSE_HEADERS }) : HttpResponse.json({ error: { message: "quota" } }, { status });
    }),
  );
  return captured;
}

const model = (key: string): ModelRef => {
  const [provider, ...rest] = key.split(":");
  if (provider !== "sarvam" && provider !== "groq" && provider !== "gemini") throw new Error(key);
  return { key, provider, modelId: rest.join(":") };
};

function forcedCall(options: Partial<Parameters<typeof streamCompletion>[0]> = {}) {
  return collectCompletion(
    streamCompletion({
      messages: [{ role: "user", content: "Write slide 1" }],
      tools: [TOOL],
      toolChoice: { name: "create_slide" },
      reasoning: "off",
      maxTokens: 4096,
      signal: new AbortController().signal,
      retryDelayMs: 0,
      ...options,
    }),
  );
}

afterEach(() => vi.unstubAllEnvs());

describe("requests per provider", () => {
  test("Sarvam: unchanged from Phase 1 (default model, subscription-key header, named tool, reasoning off as null)", async () => {
    const requests = answer("sarvam");

    const completion = await forcedCall();

    expect(completion.toolCalls.map((call) => call.name)).toEqual(["create_slide"]);
    expect(requests[0].headers.get("api-subscription-key")).toBe("test-sarvam-key");
    expect(requests[0].body).toMatchObject({
      model: "sarvam-105b",
      tool_choice: { type: "function", function: { name: "create_slide" } },
      reasoning_effort: null,
      max_tokens: 4096,
      stream: true,
    });
  });

  test("Groq gpt-oss-120b: bearer key, named tool, lowest reasoning effort and output headroom", async () => {
    const requests = answer("groq");

    await forcedCall({ model: model("groq:openai/gpt-oss-120b") });

    expect(requests[0].headers.get("authorization")).toBe("Bearer test-groq-key");
    expect(requests[0].body).toMatchObject({
      model: "openai/gpt-oss-120b",
      tool_choice: { type: "function", function: { name: "create_slide" } },
      reasoning_effort: "low",
      max_tokens: 8192,
    });
  });

  test("Groq non-reasoning models get no reasoning field", async () => {
    const requests = answer("groq");

    await forcedCall({ model: model("groq:llama-3.3-70b-versatile") });

    expect(requests[0].body).not.toHaveProperty("reasoning_effort");
    expect(requests[0].body).toMatchObject({ max_tokens: 4096 });
  });

  test("Gemini: bearer key, the single tool forced with \"required\", and the lowest thinking level the model allows", async () => {
    const requests = answer("gemini");

    await forcedCall({ model: model("gemini:gemini-3.8-flash") });
    await forcedCall({ model: model("gemini:gemini-3.5-flash") });
    await forcedCall({ model: model("gemini:gemini-3.8-flash"), reasoning: "low", toolChoice: "auto" });

    expect(requests[0].headers.get("authorization")).toBe("Bearer test-gemini-key");
    expect(requests[0].body).toMatchObject({ model: "gemini-3.8-flash", tool_choice: "required", reasoning_effort: "low", max_tokens: 8192 });
    expect(requests[1].body).toMatchObject({ model: "gemini-3.5-flash", reasoning_effort: "minimal" });
    expect(requests[2].body).toMatchObject({ tool_choice: "auto", reasoning_effort: "low" });
  });

  test("a provider without a key fails with the variable to set", async () => {
    vi.stubEnv("GROQ_API_KEY", "");

    await expect(forcedCall({ model: model("groq:openai/gpt-oss-120b") })).rejects.toThrow("GROQ_API_KEY is not set");
  });
});

describe("fallback when a quota is exhausted", () => {
  test("moves to the provider's next fallback model after retries, and reports the switch", async () => {
    // 3 attempts (1 + MAX_RETRIES) on gemini-3.8-flash, all 429; then gemini-3.7-flash answers.
    const requests = answer("gemini", [429, 429, 429]);
    const onModelSwitch = vi.fn();

    const completion = await forcedCall({ model: model("gemini:gemini-3.8-flash"), onModelSwitch });

    expect(completion.toolCalls).toHaveLength(1);
    expect(requests.map((request) => request.body.model)).toEqual(["gemini-3.8-flash", "gemini-3.8-flash", "gemini-3.8-flash", "gemini-3.7-flash"]);
    expect(onModelSwitch).toHaveBeenCalledWith(model("gemini:gemini-3.8-flash"), model("gemini:gemini-3.7-flash"));
  });

  test("is off when the caller says so (evaluations), so the error names the exhausted provider", async () => {
    answer("gemini", [429, 429, 429]);

    const error = await forcedCall({ model: model("gemini:gemini-3.8-flash"), allowFallback: false }).catch((caught: unknown) => caught);

    expect(error).toBeInstanceOf(AiProviderError);
    expect(error).toMatchObject({ kind: AiProviderErrorKind.RateLimited, provider: "gemini" });
  });

  test("never happens for other errors", async () => {
    const requests = answer("gemini", [500, 500, 500]);

    await expect(forcedCall({ model: model("gemini:gemini-3.8-flash") })).rejects.toMatchObject({ kind: AiProviderErrorKind.Unavailable });
    expect(requests.every((request) => request.body.model === "gemini-3.8-flash")).toBe(true);
  });

  test("stops when the fallback list runs out", async () => {
    const requests = answer("gemini", Array(9).fill(429));

    await expect(forcedCall({ model: model("gemini:gemini-3.8-flash") })).rejects.toMatchObject({ kind: AiProviderErrorKind.RateLimited });
    expect(new Set(requests.map((request) => request.body.model))).toEqual(new Set(["gemini-3.8-flash", "gemini-3.7-flash", "gemini-3.5-flash"]));
  });
});

describe("mock mode", () => {
  test("answers for any model without calling a provider", async () => {
    vi.stubEnv("AI_MODE", "mock");
    vi.stubEnv("AI_MOCK_LATENCY_MS", "0");

    const completion = await forcedCall({ model: model("gemini:gemini-3.8-flash"), toolChoice: "auto" });

    // MSW fails the run on any unmocked request, so reaching here means no provider was called.
    expect(completion.finishReason).not.toBeNull();
  });
});
