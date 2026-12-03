import { describe, expect, test } from "vitest";
import { mockSarvamRounds } from "@/testing/msw/sarvam";
import { POST as chat } from "../ai/chat/route";
import { POST as generate } from "../ai/generate/route";
import { GET as models } from "../ai/models/route";
import { POST as outline } from "../ai/outline/route";
import { POST as cancelEvalRun } from "../evals/runs/[runId]/cancel/route";
import { GET as readEvalRun } from "../evals/runs/[runId]/route";
import { GET as listEvalRuns, POST as startEvalRun } from "../evals/runs/route";
import { POST as imageSearch } from "../images/search/route";

/*
 * Every protected API route runs the REAL guard (not mocked here). Without a session cookie it must
 * answer 401 before doing any work, and a browser request from another site must get 403.
 */

const ROUTES = [
  { path: "/api/ai/chat", handler: chat },
  { path: "/api/ai/outline", handler: outline },
  { path: "/api/ai/generate", handler: generate },
  { path: "/api/images/search", handler: imageSearch },
  { path: "/api/evals/runs", handler: startEvalRun },
  { path: "/api/evals/runs/x/cancel", handler: (request: Request) => cancelEvalRun(request, { params: Promise.resolve({ runId: "x" }) }) },
];

function post(path: string, headers: Record<string, string> = {}): Request {
  return new Request(`http://localhost:3000${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...headers },
    body: JSON.stringify({ prompt: "Q3 roadmap", slideCount: 4 }),
  });
}

describe.each(ROUTES)("POST $path", ({ path, handler }) => {
  test("answers 401 without a session, and never calls the AI", async () => {
    const sarvam = mockSarvamRounds("data: [DONE]\n\n");

    const response = await handler(post(path));

    expect(response.status).toBe(401);
    expect(await response.json()).toMatchObject({
      error: { code: "unauthenticated", message: "Your session has ended. Sign in again to continue.", retryable: false },
    });
    expect(sarvam.requests).toHaveLength(0);
  });

  test("answers 403 to a browser request from another site, even with a cookie", async () => {
    const response = await handler(post(path, { origin: "https://evil.example", cookie: "session=x" }));

    expect(response.status).toBe(403);
  });
});

describe.each([
  { path: "/api/evals/runs", handler: (request: Request) => listEvalRuns(request) },
  { path: "/api/evals/runs/x", handler: (request: Request) => readEvalRun(request, { params: Promise.resolve({ runId: "x" }) }) },
])("GET $path", ({ path, handler }) => {
  test("answers 401 without a session", async () => {
    expect((await handler(new Request(`http://localhost:3000${path}`))).status).toBe(401);
  });
});

describe("GET /api/ai/models", () => {
  test("answers 401 without a session", async () => {
    const response = await models(new Request("http://localhost:3000/api/ai/models"));

    expect(response.status).toBe(401);
  });
});
