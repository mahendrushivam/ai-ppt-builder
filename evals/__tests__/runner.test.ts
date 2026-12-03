import { afterEach, describe, expect, test, vi } from "vitest";
import { parseModelKey } from "@/services/ai/providers/config";
import { type CaseResult, caseResultSchema } from "@/features/evals/schema";
import { contentSlide, deckWith, paragraph } from "@/testing/fixtures";
import { mockProviderRounds, providerSse } from "@/testing/msw/providers";
import { SlideVisual } from "@/features/ai/types";
import { slideChecks } from "../checks";
import { loadEvalConfig } from "../config";
import { runCase, runEvaluation, summarizeRun } from "../runner";
import type { EvalCase } from "../types";

afterEach(() => vi.unstubAllEnvs());

function mockMode() {
  vi.stubEnv("AI_MODE", "mock");
  vi.stubEnv("AI_MOCK_LATENCY_MS", "0");
}

const outlineCase = (checkPasses: boolean, dimensions: EvalCase["judge"] = { dimensions: ["J1"] }): EvalCase => ({
  id: "EC-99",
  title: "Test case",
  task: "outline",
  input: { kind: "outline", prompt: "Our Q3 roadmap", slideCount: 3, brief: { audience: "", tone: "neutral", length: "balanced" } },
  checks: [{ id: "always", label: "A check", run: () => ({ passed: checkPasses, detail: checkPasses ? undefined : "It didn't hold" }) }],
  judge: dimensions,
});

const model = (key: string) => {
  const parsed = parseModelKey(key);
  if (!parsed) throw new Error(key);
  return parsed;
};

describe("runCase", () => {
  test("runs the real outline agent, checks the output and has it judged by another provider", async () => {
    mockMode();
    const config = loadEvalConfig({});

    const result = await runCase(outlineCase(true), model("gemini:gemini-3.8-flash"), 1, config);

    expect(result).toMatchObject({ caseId: "EC-99", model: "gemini:gemini-3.8-flash", status: "passed", checks: [{ id: "always", passed: true }] });
    expect(result.judge).toMatchObject({ status: "judged", model: "groq:openai/gpt-oss-120b", mean: 4, required: ["J1"], passed: true });
    expect(result.output.outline?.slides).toHaveLength(3);
    expect(result.callMs).toHaveLength(1);
    // What the runner produces must pass the validation the dashboard reads runs with.
    expect(caseResultSchema.safeParse(result).success).toBe(true);
  });

  test("a failed check fails the case and says why", async () => {
    mockMode();

    const result = await runCase(outlineCase(false), model("sarvam:sarvam-105b"), 1, loadEvalConfig({}));

    expect(result.status).toBe("failed");
    expect(result.checks).toEqual([{ id: "always", label: "A check", passed: false, detail: "It didn't hold" }]);
  });

  test("an exhausted quota is 'not run', and evaluations never fall back to another model", async () => {
    const { requests } = mockProviderRounds("gemini", 429);

    const result = await runCase(outlineCase(true), model("gemini:gemini-3.8-flash"), 1, loadEvalConfig({}));

    expect(result).toMatchObject({ status: "not_run", error: "Gemini is busy right now. Wait a moment and try again." });
    expect(new Set(requests.map((request) => request.body.model))).toEqual(new Set(["gemini-3.8-flash"]));
  });

  test("any other provider failure is an error, and nothing is judged", async () => {
    const { requests } = mockProviderRounds("gemini", 500);

    const result = await runCase(outlineCase(true), model("gemini:gemini-3.8-flash"), 1, loadEvalConfig({}));

    expect(result).toMatchObject({ status: "error", judge: null, error: "Gemini is unavailable. Try again in a moment." });
    expect(requests.length).toBeGreaterThan(0);
  });

  test("records a chat turn's tool calls and reply", async () => {
    mockMode();
    const chatCase: EvalCase = {
      id: "EC-98",
      title: "Chat",
      task: "chat",
      input: { kind: "chat", deck: deckWith(contentSlide("slide_a", [paragraph("Hello there friends")])), message: "Add a slide about pricing", selectedSlideId: null },
      checks: [{ id: "reply", label: "Replies", run: ({ output }) => ({ passed: (output.reply ?? "") !== "" }) }],
      judge: null,
    };

    const result = await runCase(chatCase, model("sarvam:sarvam-105b"), 1, loadEvalConfig({}));

    expect(result.status).toBe("passed");
    expect(result.output.reply).not.toBe("");
    expect(result.output.operations).toBeGreaterThan(0);
    expect(caseResultSchema.safeParse(result).success).toBe(true);
  });
});

describe("slides that can't be written", () => {
  test("say why in the check, so a model problem is told apart from a quota problem", async () => {
    // The model sends a table whose row is shorter than its header, twice (the first answer and the correction).
    const badTable = { layout: "content", title: "How we compare", columns: [{ blocks: [{ type: "table", header: ["Feature", "Us", "Them"], rows: [["Offline", "Yes"]] }] }] };
    mockProviderRounds("groq", providerSse("groq", [{ toolCall: { id: "call_1", name: "create_slide", arguments: JSON.stringify(badTable) } }, { finish: "tool_calls" }]));
    const slidesCase: EvalCase = {
      id: "EC-97",
      title: "Slides",
      task: "slides",
      input: {
        kind: "slides",
        prompt: "Compare us",
        outline: { deckTitle: "Compare", slides: [{ title: "How we compare", layout: "content", keyPoints: ["Offline"], visual: SlideVisual.Table }] },
        brief: { audience: "", tone: "neutral", length: "balanced" },
      },
      checks: [slideChecks.allSlidesWritten()],
      judge: null,
    };

    const result = await runCase(slidesCase, model("groq:openai/gpt-oss-120b"), 1, loadEvalConfig({}));

    expect(result.status).toBe("failed");
    expect(result.checks[0].detail).toMatch(/^0 of 1 slides written, 1 failed \(slide 1: The AI's answer was still invalid after 2 tries: .*Table row 1 has 2 cells but the header has 3/);
  });
});

describe("judge availability", () => {
  test("a Gemini output with no key for the alternate judge is 'not judged', and the case isn't decided", async () => {
    mockMode();
    const config = loadEvalConfig({});
    // Mock mode answers for every provider; remove the alternate judge's key from the configuration to simulate it.
    const withoutGroq = { ...config, ai: { ...config.ai, mock: false, providers: { ...config.ai.providers, groq: { ...config.ai.providers.groq, apiKey: null } } } };
    vi.stubEnv("AI_MODE", "mock");

    const result = await runCase(outlineCase(true), model("gemini:gemini-3.8-flash"), 1, withoutGroq);

    expect(result.judge).toEqual({ status: "not_judged", model: null, reason: "GROQ_API_KEY isn't set, so groq:openai/gpt-oss-120b can't judge Gemini outputs." });
    expect(result.status).toBe("not_run");
  });
});

const allScores = { J1: { score: 4, reason: "" }, J2: { score: 4, reason: "" }, J3: { score: 4, reason: "" }, J4: { score: 4, reason: "" }, J5: { score: 4, reason: "" }, J6: { score: 4, reason: "" }, J7: { score: 4, reason: "" } };

describe("summarizeRun", () => {
  test("counts results per model, averages judge scores and takes the p95 of call times", () => {
    const result = (status: CaseResult["status"], mean: number | null, callMs: number[]): CaseResult => ({
      caseId: "EC-01",
      caseTitle: "x",
      task: "outline",
      model: "groq:openai/gpt-oss-120b",
      rep: 1,
      status,
      checks: [],
      judge: mean === null ? null : { status: "judged", model: "gemini:gemini-3.8-flash", scores: allScores, mean, required: [], passed: true },
      durationMs: 0,
      callMs,
      usage: { inputTokens: 100, outputTokens: 10 },
      input: { prompt: "" },
      output: { operations: 0 },
    });
    const summary = summarizeRun(
      [result("passed", 4, [100, 200]), result("failed", 3, [300]), result("not_run", null, []), result("error", null, [5000])],
      { models: [model("groq:openai/gpt-oss-120b")], repeats: 1 },
      ["EC-01"],
    );

    expect(summary.models[0]).toEqual({
      model: "groq:openai/gpt-oss-120b",
      label: "GPT-OSS 120B",
      providerLabel: "Groq",
      passed: 1,
      failed: 2,
      notRun: 1,
      total: 4,
      judgeMean: 3.5,
      judgedBy: ["gemini:gemini-3.8-flash"],
      p95CallMs: 5000,
      inputTokens: 400,
      outputTokens: 40,
    });
  });
});

describe("runEvaluation", () => {
  test("waits for each result to be handled, and starts no case once stopped", async () => {
    mockMode();
    const config = { ...loadEvalConfig({}), models: [model("groq:openai/gpt-oss-120b")] };
    const controller = new AbortController();
    const handled: string[] = [];

    const { results } = await runEvaluation(
      config,
      [outlineCase(true), { ...outlineCase(true), id: "EC-98" }, { ...outlineCase(true), id: "EC-97" }],
      async (result) => {
        await new Promise((resolve) => setTimeout(resolve, 5));
        handled.push(result.caseId);
        // Stopped after the first result, as a cancelled dashboard run is.
        controller.abort();
      },
      controller.signal,
    );

    expect(handled).toEqual(["EC-99"]);
    expect(results.map((result) => result.caseId)).toEqual(["EC-99"]);
  });
});
