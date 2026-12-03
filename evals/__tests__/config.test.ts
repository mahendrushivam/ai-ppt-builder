import { afterEach, describe, expect, test, vi } from "vitest";
import { parseModelKey } from "@/services/ai/providers/config";
import { judgeFor, loadEvalConfig } from "../config";

afterEach(() => vi.unstubAllEnvs());

const model = (key: string) => {
  const parsed = parseModelKey(key);
  if (!parsed) throw new Error(key);
  return parsed;
};

describe("loadEvalConfig", () => {
  test("defaults: Gemini judges, GPT-OSS 120B judges Gemini's outputs, every offered model with a key is evaluated", () => {
    const config = loadEvalConfig({});

    expect(config.judge.key).toBe("gemini:gemini-3.8-flash");
    expect(config.altJudge.key).toBe("groq:openai/gpt-oss-120b");
    // The dummy keys from .env.test are set for all three providers.
    expect(config.models.map((entry) => entry.key)).toEqual(["sarvam:sarvam-105b", "groq:openai/gpt-oss-120b", "gemini:gemini-3.8-flash"]);
    expect(config).toMatchObject({ repeats: 1, caseIds: null, mode: "live" });
  });

  test("EVAL_MODELS can name any model of a provider with a key, not only the chooser's lists", () => {
    const config = loadEvalConfig({ EVAL_MODELS: "groq:moonshotai/kimi-k2-instruct-0905, gemini:gemini-3.5-flash", EVAL_REPEATS: "3", EVAL_CASES: "EC-01,EC-05" });

    expect(config.models.map((entry) => entry.key)).toEqual(["groq:moonshotai/kimi-k2-instruct-0905", "gemini:gemini-3.5-flash"]);
    expect(config).toMatchObject({ repeats: 3, caseIds: ["EC-01", "EC-05"] });
  });

  test.each([
    [{ EVAL_JUDGE_MODEL: "gemini:a", EVAL_ALT_JUDGE_MODEL: "gemini:b" }, "must be from different providers"],
    [{ EVAL_JUDGE_MODEL: "openai:gpt-4o" }, "EVAL_JUDGE_MODEL"],
    [{ EVAL_MODELS: "groq" }, "EVAL_MODELS"],
    [{ EVAL_REPEATS: "5" }, "EVAL_REPEATS must be 1, 2 or 3"],
  ])("rejects %o, naming the problem", (env, message) => {
    expect(() => loadEvalConfig(env)).toThrow(message);
  });

  test("names the missing key for a model under test", () => {
    vi.stubEnv("GROQ_API_KEY", "");

    expect(() => loadEvalConfig({ EVAL_MODELS: "groq:openai/gpt-oss-120b" })).toThrow("EVAL_MODELS lists groq:openai/gpt-oss-120b, but GROQ_API_KEY is not set.");
  });
});

describe("judgeFor", () => {
  test("never picks the output's own provider, and gives up rather than self-judge", () => {
    const config = loadEvalConfig({});

    expect(judgeFor(config, model("sarvam:sarvam-105b"))?.key).toBe("gemini:gemini-3.8-flash");
    expect(judgeFor(config, model("groq:openai/gpt-oss-120b"))?.key).toBe("gemini:gemini-3.8-flash");
    expect(judgeFor(config, model("gemini:gemini-3.5-flash"))?.key).toBe("groq:openai/gpt-oss-120b");

    vi.stubEnv("GROQ_API_KEY", "");
    expect(judgeFor(loadEvalConfig({ EVAL_MODELS: "gemini:gemini-3.8-flash" }), model("gemini:gemini-3.8-flash"))).toBeNull();
  });
});
