import { z } from "zod";
import { readLines } from "./stream-protocol";

/*
 * Parsing of the OpenAI-style streaming chat response that Sarvam, Groq and Gemini send. The Sarvam shape was
 * recorded from the live API (see `testing/recordings/sarvam-tool-calls.sse`):
 * - every delta repeats all keys, with `null` for values that are absent;
 * - tool calls arrive as fragments sharing an `index`; only the first carries `id` and `name`;
 * - a last chunk has empty `choices` and carries `usage`, followed by `data: [DONE]`.
 * Tolerated for the other providers (their official SDK types, to be confirmed live): reasoning in
 * `delta.reasoning` (Groq) instead of `delta.reasoning_content`, tool-call fragments without `index` (a call can
 * arrive whole in one chunk), and token usage in `x_groq.usage` (Groq).
 */

const toolCallDeltaSchema = z.object({
  index: z.int().min(0).nullish(),
  id: z.string().nullish(),
  function: z.object({ name: z.string().nullish(), arguments: z.string().nullish() }).nullish(),
});

const usageSchema = z.object({ prompt_tokens: z.int().min(0), completion_tokens: z.int().min(0) }).nullish();

const chatChunkSchema = z.object({
  choices: z.array(
    z.object({
      delta: z
        .object({
          content: z.string().nullish(),
          reasoning_content: z.string().nullish(),
          reasoning: z.string().nullish(),
          tool_calls: z.array(toolCallDeltaSchema).nullish(),
        })
        .nullish(),
      finish_reason: z.string().nullish(),
    }),
  ),
  usage: usageSchema.catch(null),
  x_groq: z.object({ usage: usageSchema }).nullish().catch(null),
});

export type ChatChunk = z.infer<typeof chatChunkSchema>;
type ToolCallDelta = z.infer<typeof toolCallDeltaSchema>;
export type AssembledToolCall = { id: string; name: string; arguments: string };
export type TokenUsage = { inputTokens: number; outputTokens: number };

/**
 * Yields validated chunks until `data: [DONE]`. A stream that ends without `[DONE]` simply
 * stops yielding; callers detect that from the missing `finish_reason`. A malformed chunk
 * throws, because the rest of the response can no longer be trusted.
 */
export async function* readChatChunks(body: ReadableStream<Uint8Array>): AsyncGenerator<ChatChunk> {
  for await (const line of readLines(body)) {
    // Skips blank event separators, `:` comments and SSE fields other than data.
    if (!line.startsWith("data:")) continue;

    const data = line.slice("data:".length).trim();
    if (data === "[DONE]") return;

    let json: unknown;
    try {
      json = JSON.parse(data);
    } catch {
      throw new Error("The AI stream contained a chunk that is not valid JSON.");
    }
    const parsed = chatChunkSchema.safeParse(json);
    if (!parsed.success) {
      throw new Error(`The AI stream contained an unexpected chunk: ${z.prettifyError(parsed.error)}`);
    }
    yield parsed.data;
  }
}

/** Whether a chunk's delta carries model reasoning (only ever turned into a "Thinking" status, never shown). */
export function hasReasoning(delta: ChatChunk["choices"][number]["delta"]): boolean {
  return Boolean(delta?.reasoning_content || delta?.reasoning);
}

/** Token usage reported by a chunk, if any (usually the last one). */
export function usageOf(chunk: ChatChunk): TokenUsage | null {
  const usage = chunk.usage ?? chunk.x_groq?.usage;
  return usage ? { inputTokens: usage.prompt_tokens, outputTokens: usage.completion_tokens } : null;
}

export type CompletionResult = { content: string; toolCalls: AssembledToolCall[]; finishReason: string | null; usage?: TokenUsage | null };

/** Reads a whole streamed completion, for calls whose result is only used once it is complete. */
export async function collectCompletion(chunks: AsyncIterable<ChatChunk>): Promise<CompletionResult> {
  const result: CompletionResult = { content: "", toolCalls: [], finishReason: null, usage: null };
  for await (const chunk of chunks) {
    for (const { delta, finish_reason: finishReason } of chunk.choices) {
      if (delta?.tool_calls) result.toolCalls = mergeToolCallDeltas(result.toolCalls, delta.tool_calls);
      result.content += delta?.content ?? "";
      if (finishReason) result.finishReason = finishReason;
    }
    result.usage = usageOf(chunk) ?? result.usage;
  }
  return result;
}

/**
 * Adds streamed fragments to the tool calls assembled so far. Fragments are matched by `index`. A fragment
 * without one belongs to the call with the same `id`, starts a new call when it has a new `id`, and otherwise
 * continues the last call.
 */
export function mergeToolCallDeltas(calls: AssembledToolCall[], deltas: ToolCallDelta[]): AssembledToolCall[] {
  const merged = [...calls];
  for (const delta of deltas) {
    const index = delta.index ?? positionWithoutIndex(merged, delta.id);
    while (merged.length <= index) merged.push({ id: "", name: "", arguments: "" });
    const current = merged[index];
    merged[index] = {
      id: delta.id || current.id,
      name: current.name + (delta.function?.name ?? ""),
      arguments: current.arguments + (delta.function?.arguments ?? ""),
    };
  }
  return merged;
}

function positionWithoutIndex(calls: AssembledToolCall[], id: string | null | undefined): number {
  if (id) {
    const existing = calls.findIndex((call) => call.id === id);
    return existing === -1 ? calls.length : existing;
  }
  return Math.max(calls.length - 1, 0);
}
