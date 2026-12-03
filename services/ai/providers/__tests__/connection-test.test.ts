import { http, HttpResponse } from "msw";
import { describe, expect, test, vi } from "vitest";
import { server } from "@/testing/msw/server";
import { testConnection } from "../connection-test";
import { PROFILES } from "../profiles";

function answerGroq(status: number) {
  const requests: { headers: Headers; body: Record<string, unknown> }[] = [];
  server.use(
    http.post(PROFILES.groq.url, async ({ request }) => {
      requests.push({ headers: request.headers, body: (await request.json()) as Record<string, unknown> });
      return HttpResponse.json(status === 200 ? { choices: [{ message: { content: "OK" } }] } : { error: { message: "no" } }, { status });
    }),
  );
  return requests;
}

describe("testConnection", () => {
  test("sends one small, non-streamed request with the key and the provider's first model", async () => {
    const requests = answerGroq(200);

    expect(await testConnection("groq", "gsk_user_key", "moonshotai/kimi-k2-instruct-0905")).toEqual({
      ok: true,
      message: "Connected: Groq answered with Kimi K2 Instruct (moonshotai/kimi-k2-instruct-0905).",
    });
    expect(requests[0].headers.get("authorization")).toBe("Bearer gsk_user_key");
    expect(requests[0].body).toMatchObject({ model: "moonshotai/kimi-k2-instruct-0905", stream: false, max_tokens: 64 });
  });

  test.each([
    [401, false, "Groq rejected this key."],
    [404, false, "The key works, but Groq doesn't offer GPT-OSS 120B (openai/gpt-oss-120b) to it. Change the model list."],
    [429, true, "The key works, but Groq is rate limiting it right now."],
    [503, false, "Groq is unavailable right now (503). Try again later."],
  ])("explains a %s answer", async (status, ok, message) => {
    answerGroq(status);
    vi.spyOn(console, "warn").mockImplementation(() => {});

    expect(await testConnection("groq", "gsk_user_key", "openai/gpt-oss-120b")).toEqual({ ok, message });
  });

  test("never logs the key", async () => {
    answerGroq(401);
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});

    await testConnection("groq", "gsk_secret_value", "openai/gpt-oss-120b");

    expect(JSON.stringify(warn.mock.calls)).not.toContain("gsk_secret_value");
  });
});
