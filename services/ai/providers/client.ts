import "server-only";
import { getAiMode } from "@/lib/env";
import { type ChatChunk, readChatChunks, type TokenUsage, usageOf } from "@/features/ai/utils/chat-stream";
import { mockResponseBody } from "../mock/mock-model";
import { type AiConfig, fallbackModels, getAiConfig, type ModelRef, type ProviderId } from "./config";
import { PROFILES, type ReasoningEffort } from "./profiles";

const MAX_RETRIES = 2;

type ChatToolCall = { id: string; type: "function"; function: { name: string; arguments: string } };

/** A message in the OpenAI-compatible chat format that all three providers accept. */
export type ChatMessage =
  | { role: "system" | "user"; content: string }
  | { role: "assistant"; content: string | null; tool_calls?: ChatToolCall[] }
  | { role: "tool"; tool_call_id: string; content: string };

export type ChatTool = {
  type: "function";
  function: { name: string; description: string; parameters: Record<string, unknown> };
};

export enum AiProviderErrorKind {
  /** Still rate limited (or out of quota) after retries. */
  RateLimited = "rate_limited",
  /** Network failure or provider error; worth retrying later. */
  Unavailable = "unavailable",
  /** The provider refused the request (bad key, invalid request); retrying won't help. */
  Rejected = "rejected",
}

export class AiProviderError extends Error {
  constructor(
    message: string,
    readonly kind: AiProviderErrorKind,
    readonly status: number | null,
    readonly provider: ProviderId,
  ) {
    super(message);
    this.name = "AiProviderError";
  }
}

/**
 * The model of one run (an outline, a generation, a chat turn). When a request moves to a fallback model, the
 * switch sticks for the rest of the run, so the remaining slides are written in one voice.
 */
export type ModelSession = {
  readonly model: ModelRef;
  readonly onModelSwitch: (from: ModelRef, to: ModelRef) => void;
  /** The signed-in user's configuration (their keys and models, M3b); the environment's when absent. */
  readonly config?: AiConfig;
  /** False for evaluations: a score must belong to the model it names, so an exhausted quota is an error. */
  readonly allowFallback?: boolean;
  /** Called with each response's token usage, when the provider reports it (evaluations count tokens). */
  readonly onUsage?: (usage: TokenUsage) => void;
};

type SessionOptions = { config?: AiConfig; allowFallback?: boolean; onUsage?: (usage: TokenUsage) => void };

export function modelSession(initial: ModelRef, onSwitch?: (from: ModelRef, to: ModelRef) => void, { config, allowFallback, onUsage }: SessionOptions = {}): ModelSession {
  let current = initial;
  return {
    config,
    allowFallback,
    onUsage,
    get model() {
      return current;
    },
    onModelSwitch(from, to) {
      current = to;
      onSwitch?.(from, to);
    },
  };
}

type StreamCompletionOptions = {
  messages: ChatMessage[];
  tools: ChatTool[];
  /** Includes reasoning tokens, which the providers count as completion tokens. */
  maxTokens: number;
  /**
   * `off` skips reasoning where the model allows it. Measured on Sarvam on 2026-09-13 for a reply-only follow-up
   * round: about 0.6s without reasoning, about 22s with low reasoning. Forced tool calls need `off`: on 2026-09-14 a
   * forced outline call with low reasoning spent all 4096 output tokens reasoning and never called the tool.
   * Models that can't turn reasoning off get their lowest level (see profiles.ts).
   */
  reasoning: ReasoningEffort;
  /** `auto` lets the model decide; naming a tool forces exactly that call. */
  toolChoice?: "auto" | { name: string };
  signal: AbortSignal;
  /** Base delay for exponential backoff between retries. */
  retryDelayMs?: number;
  /** The model to use; the configured default (AI_DEFAULT_MODEL) when absent. */
  model?: ModelRef;
  /**
   * Whether an exhausted quota may switch to the provider's fallback models (default true). Evaluations turn it
   * off, so a score always belongs to the model it names.
   */
  allowFallback?: boolean;
  /** Called when the request moved to a fallback model, before streaming from it starts. */
  onModelSwitch?: (from: ModelRef, to: ModelRef) => void;
  /** The configuration to use (a user's own keys and models); the environment's when absent. */
  config?: AiConfig;
  /** Called with the response's token usage, when the provider reports it. */
  onUsage?: (usage: TokenUsage) => void;
};

/**
 * Streams one chat completion from the chosen model. Rate limits, server errors and network failures are
 * retried with exponential backoff before streaming starts. If the model is still rate limited (an exhausted
 * quota), the same request goes to the next model of the provider's fallback list. Aborting `signal` cancels the
 * upstream request, including a pending retry.
 */
export async function* streamCompletion({
  messages,
  tools,
  maxTokens,
  reasoning,
  toolChoice = "auto",
  signal,
  retryDelayMs = 1000,
  model,
  allowFallback = true,
  onModelSwitch,
  config: givenConfig,
  onUsage,
}: StreamCompletionOptions): AsyncGenerator<ChatChunk> {
  if (getAiMode() === "mock") {
    // Local development without keys: the mock model answers the same request for every model, in the same wire
    // format, and the same parser reads it (services/ai/mock/mock-model.ts).
    const request = { messages, toolNames: tools.map((tool) => tool.function.name), toolChoice, reasoning };
    yield* withUsage(readChatChunks(mockResponseBody(request, signal)), onUsage);
    return;
  }

  const config = givenConfig ?? getAiConfig();
  const first = model ?? config.defaultModel;
  const candidates = allowFallback ? [first, ...fallbackModels(config, first)] : [first];

  for (let index = 0; index < candidates.length; index++) {
    const current = candidates[index];
    const body = requestBody(current, { messages, tools, maxTokens, reasoning, toolChoice });
    let response: Response;
    try {
      response = await requestWithRetry(config, current, body, signal, retryDelayMs);
    } catch (error) {
      const next = candidates[index + 1];
      if (next && error instanceof AiProviderError && error.kind === AiProviderErrorKind.RateLimited && !signal.aborted) {
        console.warn(`${current.key} is rate limited or out of quota; trying ${next.key}.`);
        onModelSwitch?.(current, next);
        continue;
      }
      throw error;
    }
    if (!response.body) {
      throw new AiProviderError("The AI service returned an empty response.", AiProviderErrorKind.Unavailable, response.status, current.provider);
    }
    yield* withUsage(readChatChunks(response.body), onUsage);
    return;
  }
}

async function* withUsage(chunks: AsyncGenerator<ChatChunk>, onUsage: ((usage: TokenUsage) => void) | undefined): AsyncGenerator<ChatChunk> {
  for await (const chunk of chunks) {
    const usage = onUsage ? usageOf(chunk) : null;
    if (usage) onUsage?.(usage);
    yield chunk;
  }
}

function requestBody(
  model: ModelRef,
  options: Pick<StreamCompletionOptions, "messages" | "tools" | "maxTokens" | "reasoning"> & { toolChoice: "auto" | { name: string } },
): string {
  const profile = PROFILES[model.provider];
  return JSON.stringify({
    model: model.modelId,
    messages: options.messages,
    tools: options.tools,
    tool_choice: options.toolChoice === "auto" ? "auto" : profile.forcedToolChoice(options.toolChoice.name),
    stream: true,
    ...profile.reasoning(model.modelId, options.reasoning),
    max_tokens: profile.maxTokens(model.modelId, options.maxTokens),
  });
}

async function requestWithRetry(config: AiConfig, model: ModelRef, body: string, signal: AbortSignal, retryDelayMs: number): Promise<Response> {
  const profile = PROFILES[model.provider];
  const provider = config.providers[model.provider];
  if (provider.apiKey === null) throw new Error(`${provider.envKey} is not set. Add it to .env.local.`);

  for (let attempt = 0; ; attempt++) {
    const isLastAttempt = attempt >= MAX_RETRIES;
    let response: Response;
    try {
      response = await fetch(profile.url, {
        method: "POST",
        headers: { "Content-Type": "application/json", ...profile.headers(provider.apiKey) },
        body,
        signal,
      });
    } catch (error) {
      if (signal.aborted || isLastAttempt) throw signal.aborted ? error : networkError(model, error);
      await delay(retryDelayMs * 2 ** attempt, signal);
      continue;
    }

    if (response.ok) return response;
    const retryable = response.status === 429 || response.status >= 500;
    if (!retryable || isLastAttempt) throw await errorFromResponse(model, response);
    // Reading the small error body releases the connection; if that fails, the retry still proceeds.
    await response.text().catch(() => "");
    await delay(retryDelayMs * 2 ** attempt, signal);
  }
}

function networkError(model: ModelRef, cause: unknown): AiProviderError {
  console.error(`Could not reach ${PROFILES[model.provider].label}:`, cause);
  return new AiProviderError("Could not reach the AI service.", AiProviderErrorKind.Unavailable, null, model.provider);
}

async function errorFromResponse(model: ModelRef, response: Response): Promise<AiProviderError> {
  const detail = await response.text().catch(() => "");
  // Logged server-side only: provider messages can mention keys or quotas and are not shown to users.
  console.error(`${PROFILES[model.provider].label} request for ${model.key} failed with ${response.status}:`, detail.slice(0, 500));

  if (response.status === 429) {
    return new AiProviderError("The AI service is rate limited.", AiProviderErrorKind.RateLimited, 429, model.provider);
  }
  if (response.status >= 500) {
    return new AiProviderError("The AI service is unavailable.", AiProviderErrorKind.Unavailable, response.status, model.provider);
  }
  return new AiProviderError("The AI service rejected the request.", AiProviderErrorKind.Rejected, response.status, model.provider);
}

function delay(milliseconds: number, signal: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal.aborted) {
      reject(signal.reason);
      return;
    }
    const onAbort = () => {
      clearTimeout(timer);
      reject(signal.reason);
    };
    const timer = setTimeout(() => {
      signal.removeEventListener("abort", onAbort);
      resolve();
    }, milliseconds);
    signal.addEventListener("abort", onAbort, { once: true });
  });
}
