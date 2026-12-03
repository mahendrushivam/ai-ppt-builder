import { afterEach, describe, expect, test, vi } from "vitest";
import { contentSlide, deckWith } from "@/testing/fixtures";
import { TEST_USER } from "@/testing/mocks/auth";
import { mockProviderRounds, providerSse } from "@/testing/msw/providers";
import type { ProviderId } from "@/services/ai/providers/config";
import { POST as chat } from "../chat/route";
import { POST as generate } from "../generate/route";
import { GET as models } from "../models/route";
import { POST as outline } from "../outline/route";

/*
 * Phase 2 M2, checkpoint B: the three AI routes run on the model the request names, against mocked providers with
 * the dummy keys from .env.test (review 3).
 */

// Route tests run as a signed-in user; authentication itself is tested in app/api/__tests__/auth-required.test.ts.
vi.mock("@/services/auth/guard", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/services/auth/guard")>()),
  requireUser: vi.fn(async () => ({ ok: true, user: TEST_USER })),
}));

afterEach(() => vi.unstubAllEnvs());

function post(path: string, body: unknown): Request {
  return new Request(`http://localhost:3000${path}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
}

async function eventsOf(response: Response): Promise<Array<{ type: string; [key: string]: unknown }>> {
  return (await response.text())
    .trim()
    .split("\n")
    .map((line) => JSON.parse(line));
}

const toolCall = (name: string, args: unknown) => ({ toolCall: { id: `call_${name}`, name, arguments: JSON.stringify(args) } });
const titleOutline = { deckTitle: "Q3 Roadmap", slides: [{ title: "Q3 Roadmap", layout: "title" }] };

const CASES: Array<{ provider: ProviderId; model: string; authHeader: [string, string] }> = [
  { provider: "sarvam", model: "sarvam:sarvam-105b", authHeader: ["api-subscription-key", "test-sarvam-key"] },
  { provider: "groq", model: "groq:openai/gpt-oss-120b", authHeader: ["authorization", "Bearer test-groq-key"] },
  { provider: "gemini", model: "gemini:gemini-3.8-flash", authHeader: ["authorization", "Bearer test-gemini-key"] },
];

describe.each(CASES)("on $model", ({ provider, model, authHeader }) => {
  const modelId = model.slice(model.indexOf(":") + 1);

  test("drafts an outline", async () => {
    const { requests } = mockProviderRounds(provider, providerSse(provider, [toolCall("create_outline", titleOutline), { finish: "tool_calls" }]));

    const response = await outline(post("/api/ai/outline", { prompt: "Our Q3 roadmap", slideCount: 1, model }));

    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({ outline: { deckTitle: "Q3 Roadmap" } });
    expect(requests[0].body.model).toBe(modelId);
    expect(requests[0].headers.get(authHeader[0])).toBe(authHeader[1]);
  });

  test("generates slides", async () => {
    const { requests } = mockProviderRounds(provider, providerSse(provider, [toolCall("create_slide", { layout: "title", title: "Q3 Roadmap" }), { finish: "tool_calls" }]));

    const response = await generate(post("/api/ai/generate", { prompt: "Our Q3 roadmap", outline: titleOutline, outlineIndexes: [0], afterSlideId: null, model }));

    const events = await eventsOf(response);
    expect(events.find((event) => event.type === "operation")).toMatchObject({ operation: { type: "slide.add", slide: { title: "Q3 Roadmap" } } });
    expect(events.at(-1)).toEqual({ type: "done" });
    expect(requests[0].body.model).toBe(modelId);
  });

  test("runs a chat turn", async () => {
    const { requests } = mockProviderRounds(provider, providerSse(provider, [{ content: "Your deck has one slide." }, { finish: "stop" }]));

    const response = await chat(
      post("/api/ai/chat", { deck: deckWith(contentSlide("slide_a")), messages: [{ role: "user", content: "How many slides?" }], selectedSlideId: null, model }),
    );

    expect((await eventsOf(response)).slice(-2)).toEqual([{ type: "message", text: "Your deck has one slide." }, { type: "done" }]);
    expect(requests[0].body.model).toBe(modelId);
    expect(requests[0].headers.get(authHeader[0])).toBe(authHeader[1]);
  });
});

describe("choosing a model", () => {
  test("without a model, the request uses the default, as before Phase 2", async () => {
    const { requests } = mockProviderRounds("sarvam", providerSse("sarvam", [toolCall("create_outline", titleOutline), { finish: "tool_calls" }]));

    expect((await outline(post("/api/ai/outline", { prompt: "Our Q3 roadmap", slideCount: 1 }))).status).toBe(200);
    expect(requests[0].body.model).toBe("sarvam-105b");
  });

  test.each([
    ["a model that isn't offered", "groq:llama-3.3-70b-versatile", "isn't offered"],
    ["an unknown provider", "openai:gpt-4o", "isn't offered"],
    ["a malformed key", "gemini-3.8-flash", "isn't offered"],
  ])("rejects %s with 400 and calls no provider", async (_name, model, message) => {
    const sarvam = mockProviderRounds("sarvam", "data: [DONE]\n\n");

    const response = await outline(post("/api/ai/outline", { prompt: "Our Q3 roadmap", slideCount: 1, model }));

    expect(response.status).toBe(400);
    expect(await response.json()).toMatchObject({ error: expect.stringContaining(message) });
    expect(sarvam.requests).toHaveLength(0);
  });

  test("rejects a model whose provider has no key", async () => {
    vi.stubEnv("GEMINI_API_KEY", "");

    const response = await chat(
      post("/api/ai/chat", { deck: deckWith(contentSlide("slide_a")), messages: [{ role: "user", content: "Hi" }], selectedSlideId: null, model: "gemini:gemini-3.8-flash" }),
    );

    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({ error: "Gemini 3.8 Flash isn't set up: add a Gemini key in AI provider settings, or choose another model." });
  });

  test("an exhausted Gemini quota moves the rest of the run to the next model and warns the user once", async () => {
    const twoSlides = { deckTitle: "Q3", slides: [{ title: "One", layout: "title" }, { title: "Two", layout: "title" }] };
    const slide = (title: string) => providerSse("gemini", [toolCall("create_slide", { layout: "title", title }), { finish: "tool_calls" }]);
    // gemini-3.8-flash answers 429 to the first request and both retries; then gemini-3.7-flash writes both slides.
    const { requests } = mockProviderRounds("gemini", 429, 429, 429, slide("One"), slide("Two"));

    const response = await generate(post("/api/ai/generate", { prompt: "Q3", outline: twoSlides, outlineIndexes: [0, 1], afterSlideId: null, model: "gemini:gemini-3.8-flash" }));
    const events = await eventsOf(response);

    expect(requests.map((request) => request.body.model)).toEqual(["gemini-3.8-flash", "gemini-3.8-flash", "gemini-3.8-flash", "gemini-3.7-flash", "gemini-3.7-flash"]);
    expect(events.filter((event) => event.type === "warning")).toEqual([
      { type: "warning", message: "Gemini 3.8 Flash has used up its quota. This run continues with Gemini 3.7 Flash (Gemini)." },
    ]);
    expect(events.filter((event) => event.type === "operation")).toHaveLength(2);
    expect(events.at(-1)).toEqual({ type: "done" });
  });
});

describe("GET /api/ai/models", () => {
  test("lists the offered models, which can be used, and the default, without keys or fallback models", async () => {
    vi.stubEnv("GEMINI_API_KEY", "");

    const response = await models(new Request("http://localhost:3000/api/ai/models"));
    const text = await response.text();

    expect(JSON.parse(text)).toEqual({
      models: [
        { key: "sarvam:sarvam-105b", provider: "sarvam", providerLabel: "Sarvam", modelId: "sarvam-105b", label: "Sarvam 105B", available: true, isDefault: true },
        { key: "groq:openai/gpt-oss-120b", provider: "groq", providerLabel: "Groq", modelId: "openai/gpt-oss-120b", label: "GPT-OSS 120B", available: true, isDefault: false },
        {
          key: "gemini:gemini-3.8-flash", provider: "gemini", providerLabel: "Gemini", modelId: "gemini-3.8-flash", label: "Gemini 3.8 Flash",
          available: false, isDefault: false, missingKey: "GEMINI_API_KEY",
        },
      ],
      defaultModel: "sarvam:sarvam-105b",
      mock: false,
    });
    expect(text).not.toContain("test-groq-key");
    expect(text).not.toContain("gemini-3.7-flash");
  });
});
