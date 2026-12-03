import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { fallbackModels, getAiConfig, isAvailable, mergeUserConfig, parseModelKey } from "../config";

const PROVIDER_VARIABLES = [
  "SARVAM_API_KEY", "GROQ_API_KEY", "GEMINI_API_KEY",
  "SARVAM_MODELS", "GROQ_MODELS", "GEMINI_MODELS",
  "SARVAM_FALLBACK_MODELS", "GROQ_FALLBACK_MODELS", "GEMINI_FALLBACK_MODELS",
  "AI_DEFAULT_MODEL",
];

// Each test starts from an empty provider configuration (the dummy keys from .env.test are cleared).
beforeEach(() => {
  for (const name of PROVIDER_VARIABLES) vi.stubEnv(name, "");
});
afterEach(() => vi.unstubAllEnvs());

describe("getAiConfig", () => {
  test("uses the agreed default models when nothing is configured", () => {
    const config = getAiConfig();

    expect(config.providers.sarvam.models).toEqual(["sarvam-105b"]);
    expect(config.providers.groq.models).toEqual(["openai/gpt-oss-120b"]);
    expect(config.providers.gemini.models).toEqual(["gemini-3.8-flash"]);
    expect(config.providers.gemini.fallbackModels).toEqual(["gemini-3.7-flash", "gemini-3.5-flash"]);
    // A Sarvam-only or empty setup keeps today's default, so the missing-key error still names SARVAM_API_KEY.
    expect(config.defaultModel).toEqual({ key: "sarvam:sarvam-105b", provider: "sarvam", modelId: "sarvam-105b" });
  });

  test("reads comma-separated model lists and trims them", () => {
    vi.stubEnv("GROQ_MODELS", " openai/gpt-oss-120b , llama-3.3-70b-versatile ,");
    vi.stubEnv("GEMINI_FALLBACK_MODELS", "gemini-3.5-flash");

    const config = getAiConfig();

    expect(config.providers.groq.models).toEqual(["openai/gpt-oss-120b", "llama-3.3-70b-versatile"]);
    expect(config.providers.gemini.fallbackModels).toEqual(["gemini-3.5-flash"]);
  });

  test("names the variable when a model list is invalid", () => {
    vi.stubEnv("GEMINI_MODELS", "gemini 3.8 flash");

    expect(() => getAiConfig()).toThrow("GEMINI_MODELS");
  });

  test("uses AI_DEFAULT_MODEL when it is one of the configured models", () => {
    vi.stubEnv("AI_DEFAULT_MODEL", "gemini:gemini-3.8-flash");

    expect(getAiConfig().defaultModel.key).toBe("gemini:gemini-3.8-flash");
  });

  test("rejects an AI_DEFAULT_MODEL that isn't configured, naming the variable", () => {
    vi.stubEnv("AI_DEFAULT_MODEL", "groq:llama-3.3-70b-versatile");

    expect(() => getAiConfig()).toThrow(/AI_DEFAULT_MODEL "groq:llama-3.3-70b-versatile" is not one of the configured models/);
  });

  test("without AI_DEFAULT_MODEL, defaults to the first provider that has a key", () => {
    vi.stubEnv("GROQ_API_KEY", "a-key");

    expect(getAiConfig().defaultModel.key).toBe("groq:openai/gpt-oss-120b");
  });
});

describe("isAvailable", () => {
  test("needs a listed model and its provider's key", () => {
    vi.stubEnv("GROQ_API_KEY", "a-key");
    const config = getAiConfig();

    expect(isAvailable(config, { key: "groq:openai/gpt-oss-120b", provider: "groq", modelId: "openai/gpt-oss-120b" })).toBe(true);
    expect(isAvailable(config, { key: "groq:other", provider: "groq", modelId: "other" })).toBe(false);
    expect(isAvailable(config, { key: "gemini:gemini-3.8-flash", provider: "gemini", modelId: "gemini-3.8-flash" })).toBe(false);
  });

  test("makes every listed model available in mock mode, without keys", () => {
    vi.stubEnv("AI_MODE", "mock");

    expect(isAvailable(getAiConfig(), { key: "gemini:gemini-3.8-flash", provider: "gemini", modelId: "gemini-3.8-flash" })).toBe(true);
  });
});

describe("fallbackModels", () => {
  test("lists the provider's fallback models in order, without the model itself", () => {
    const config = getAiConfig();
    const flash37 = { key: "gemini:gemini-3.7-flash", provider: "gemini" as const, modelId: "gemini-3.7-flash" };

    expect(fallbackModels(config, { key: "gemini:gemini-3.8-flash", provider: "gemini", modelId: "gemini-3.8-flash" }).map((model) => model.key)).toEqual([
      "gemini:gemini-3.7-flash",
      "gemini:gemini-3.5-flash",
    ]);
    expect(fallbackModels(config, flash37).map((model) => model.key)).toEqual(["gemini:gemini-3.5-flash"]);
    expect(fallbackModels(config, { key: "groq:openai/gpt-oss-120b", provider: "groq", modelId: "openai/gpt-oss-120b" })).toEqual([]);
  });
});

describe("parseModelKey", () => {
  test("splits provider and model, and rejects unknown providers and malformed keys", () => {
    expect(parseModelKey("groq:openai/gpt-oss-120b")).toEqual({ key: "groq:openai/gpt-oss-120b", provider: "groq", modelId: "openai/gpt-oss-120b" });
    expect(parseModelKey("openai:gpt-4o")).toBeNull();
    expect(parseModelKey("gemini-3.8-flash")).toBeNull();
    expect(parseModelKey("gemini:<script>")).toBeNull();
  });
});

describe("mergeUserConfig (a user's own settings, M3b)", () => {
  test("the user's key and models replace the environment's for that provider only", () => {
    vi.stubEnv("GROQ_API_KEY", "server-key");
    const config = mergeUserConfig(getAiConfig(), {
      defaultModel: null,
      providers: { groq: { apiKey: "user-key", models: ["moonshotai/kimi-k2-instruct-0905"], fallbackModels: [] } },
    });

    expect(config.providers.groq).toMatchObject({ apiKey: "user-key", keySource: "user", models: ["moonshotai/kimi-k2-instruct-0905"], modelsSource: "user" });
    expect(config.providers.gemini).toMatchObject({ apiKey: null, keySource: null, models: ["gemini-3.8-flash"], modelsSource: "server" });
  });

  test("a key alone keeps the server's models, and models alone keep the server's key", () => {
    vi.stubEnv("GEMINI_API_KEY", "server-key");
    const config = mergeUserConfig(getAiConfig(), {
      defaultModel: null,
      providers: { groq: { apiKey: "user-key" }, gemini: { models: ["gemini-3.5-flash"], fallbackModels: [] } },
    });

    expect(config.providers.groq).toMatchObject({ apiKey: "user-key", models: ["openai/gpt-oss-120b"], modelsSource: "server" });
    expect(config.providers.gemini).toMatchObject({ apiKey: "server-key", keySource: "server", models: ["gemini-3.5-flash"], fallbackModels: [] });
  });

  test("uses the user's default model when they can use it, and never fails on a stale one", () => {
    const withKey = { providers: { groq: { apiKey: "user-key" } } };

    expect(mergeUserConfig(getAiConfig(), { defaultModel: "groq:openai/gpt-oss-120b", ...withKey }).defaultModel.key).toBe("groq:openai/gpt-oss-120b");
    // Listed nowhere any more: the first provider that can answer is used instead.
    expect(mergeUserConfig(getAiConfig(), { defaultModel: "groq:removed-model", ...withKey }).defaultModel.key).toBe("groq:openai/gpt-oss-120b");
    expect(mergeUserConfig(getAiConfig(), { defaultModel: "gemini:gemini-3.8-flash", ...withKey }).defaultModel.key).toBe("groq:openai/gpt-oss-120b");
  });
});
