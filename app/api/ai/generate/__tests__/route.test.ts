import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { NDJSON_CONTENT_TYPE } from "@/features/ai/utils/stream-protocol";
import { mockSarvamRounds, sarvamSse } from "@/testing/msw/sarvam";
import { POST } from "../route";
import { TEST_USER } from "@/testing/mocks/auth";
// Route tests run as a signed-in user; authentication itself is tested in app/api/__tests__/auth-required.test.ts.
vi.mock("@/services/auth/guard", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/services/auth/guard")>()),
  requireUser: vi.fn(async () => ({ ok: true, user: TEST_USER })),
}));


const outline = { deckTitle: "Q3 Roadmap", slides: [{ title: "Q3 Roadmap", layout: "title" }] };

function generateRequest(body: unknown): Request {
  return new Request("http://localhost:3000/api/ai/generate", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

beforeEach(() => {
  vi.stubEnv("SARVAM_API_KEY", "test-key");
});

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("POST /api/ai/generate", () => {
  test("rejects outline indexes that are not in the outline", async () => {
    const response = await POST(
      generateRequest({ prompt: "Our Q3 roadmap", outline, outlineIndexes: [3], afterSlideId: null }),
    );

    expect(response.status).toBe(400);
  });

  test("streams the generated slides as NDJSON events", async () => {
    mockSarvamRounds(
      sarvamSse([
        {
          toolCall: {
            id: "call_1",
            name: "create_slide",
            arguments: JSON.stringify({ layout: "title", title: "Q3 Roadmap" }),
          },
        },
        { finish: "tool_calls" },
      ]),
    );

    const response = await POST(
      generateRequest({ prompt: "Our Q3 roadmap", outline, outlineIndexes: [0], afterSlideId: null }),
    );

    expect(response.headers.get("Content-Type")).toBe(NDJSON_CONTENT_TYPE);
    const events = (await response.text())
      .trim()
      .split("\n")
      .map((line) => JSON.parse(line));
    // Each slide is also an execution step (M5): started, then finished, before its slide is added.
    expect(events.map((event) => event.type)).toEqual(["slide_progress", "step", "step", "operation", "slide_progress", "done"]);
    expect(events[1]).toMatchObject({ step: { seq: 0, kind: "slide_generate", status: "running", label: "Slide 1 · Q3 Roadmap" } });
    expect(events[2]).toMatchObject({ step: { seq: 0, status: "succeeded", attempts: 1 } });
    expect(events[3]).toMatchObject({ operation: { type: "slide.add", afterSlideId: null, slide: { title: "Q3 Roadmap" } } });
  });
});
