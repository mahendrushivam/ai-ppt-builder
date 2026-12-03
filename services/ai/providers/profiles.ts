import "server-only";
import type { ProviderId } from "./config";

/*
 * What differs between the providers' OpenAI-compatible chat completions APIs. Plain data and small pure
 * functions, no classes (docs/phase-2/07 §4). Sources: Sarvam as used since Phase 1 (verified live);
 * Groq and Gemini from their official SDK types (npm, inspected 2026-11-17) — to be confirmed by the live check.
 */

/** "off" is what forced tool calls ask for; "low" is the chat's planning round. */
export type ReasoningEffort = "off" | "low";

export type ProviderProfile = {
  label: string;
  url: string;
  headers: (apiKey: string) => Record<string, string>;
  /** Request fields for the wanted reasoning effort on this model. `{}` leaves the field out. */
  reasoning: (modelId: string, effort: ReasoningEffort) => Record<string, unknown>;
  /** The `tool_choice` that forces the one tool a request sends. */
  forcedToolChoice: (toolName: string) => unknown;
  /**
   * The output budget to ask for. Models that can't turn reasoning off count their reasoning as output, so a
   * forced tool call gets more room there (Phase 1 saw reasoning use up all 4096 tokens on Sarvam).
   */
  maxTokens: (modelId: string, requested: number) => number;
};

const namedToolChoice = (name: string) => ({ type: "function", function: { name } });

/** Output budget for models whose reasoning can't be turned off. */
const REASONING_MODEL_MAX_TOKENS = 8192;

/** openai/gpt-oss-20b and -120b: `reasoning_effort` is low, medium (default) or high; it can't be turned off. */
const isGptOss = (modelId: string) => modelId.startsWith("openai/gpt-oss-");
/** qwen3 models on Groq accept `reasoning_effort: "none"`. */
const isQwen3 = (modelId: string) => /(^|\/)qwen3/.test(modelId);

/** Gemini 3 Flash: thinking is set by level and can't be turned off; 3.7 and later start at "low", earlier at "minimal". */
function lowestGeminiThinkingLevel(modelId: string): "minimal" | "low" {
  const flash = /^gemini-(\d+)\.(\d+)-flash(?:$|-(?!lite))/.exec(modelId);
  if (!flash) return "low";
  const [major, minor] = [Number(flash[1]), Number(flash[2])];
  return major > 3 || (major === 3 && minor >= 7) ? "low" : "minimal";
}

export const PROFILES: Record<ProviderId, ProviderProfile> = {
  sarvam: {
    label: "Sarvam",
    url: "https://api.sarvam.ai/v1/chat/completions",
    headers: (apiKey) => ({ "api-subscription-key": apiKey }),
    // Sarvam disables reasoning with `null`; low effort keeps it from using up the output budget.
    reasoning: (_modelId, effort) => ({ reasoning_effort: effort === "off" ? null : "low" }),
    forcedToolChoice: namedToolChoice,
    maxTokens: (_modelId, requested) => requested,
  },
  groq: {
    label: "Groq",
    url: "https://api.groq.com/openai/v1/chat/completions",
    headers: (apiKey) => ({ Authorization: `Bearer ${apiKey}` }),
    reasoning: (modelId, effort) => {
      if (isGptOss(modelId)) return { reasoning_effort: "low" };
      if (isQwen3(modelId)) return { reasoning_effort: effort === "off" ? "none" : "default" };
      return {}; // e.g. llama-3.3-70b-versatile is not a reasoning model
    },
    forcedToolChoice: namedToolChoice,
    maxTokens: (modelId, requested) => (isGptOss(modelId) ? Math.max(requested, REASONING_MODEL_MAX_TOKENS) : requested),
  },
  gemini: {
    label: "Gemini",
    url: "https://generativelanguage.googleapis.com/v1beta/openai/chat/completions",
    headers: (apiKey) => ({ Authorization: `Bearer ${apiKey}` }),
    reasoning: (modelId, effort) => ({ reasoning_effort: effort === "off" ? lowestGeminiThinkingLevel(modelId) : "low" }),
    // Forced calls send exactly one tool, so "required" forces that tool without relying on named tool choice.
    forcedToolChoice: () => "required",
    maxTokens: (_modelId, requested) => Math.max(requested, REASONING_MODEL_MAX_TOKENS),
  },
};
