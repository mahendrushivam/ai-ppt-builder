import "server-only";
import { z } from "zod";
import { collectCompletion } from "@/features/ai/utils/chat-stream";
import { type ChatMessage, type ChatTool, type ModelSession, streamCompletion } from "../providers/client";

const MAX_ATTEMPTS = 2;
/** Sarvam's output cap on the Starter plan. */
const MAX_TOKENS = 4096;

/** One model attempt: what it returned for the tool and whether that passed validation (saved with the step, M5). */
export type ToolAttempt = { attempt: number; raw: string; valid: boolean; errors: string[]; finishReason: string | null };

type ForcedToolCallOptions<S extends z.ZodType> = {
  messages: ChatMessage[];
  tool: ChatTool;
  /** Validates the tool arguments. */
  schema: S;
  /** Checks beyond the schema; returns a message for the model when the input doesn't fit. */
  validate?: (input: z.output<S>) => string | null;
  signal: AbortSignal;
  retryDelayMs?: number;
  /** Called after every attempt, with the raw arguments and the validation verdict. */
  onAttempt?: (attempt: ToolAttempt) => void;
  /** The run's model; the configured default when absent. */
  model?: ModelSession;
};

type ForcedToolCallResult<T> = { ok: true; input: T } | { ok: false; problem: string };

/**
 * Forces the model to call `tool` and validates the arguments. An invalid call is sent back
 * once with the validation error, so the model can correct it. Reasoning is off: with a forced
 * tool call it used up the output budget without calling the tool. Provider errors are thrown;
 * a result that stays invalid comes back as `problem`, which is meant for logs, not users.
 */
export async function requestToolInput<S extends z.ZodType>({
  messages,
  tool,
  schema,
  validate,
  signal,
  retryDelayMs,
  onAttempt,
  model,
}: ForcedToolCallOptions<S>): Promise<ForcedToolCallResult<z.output<S>>> {
  const conversation = [...messages];
  let problem = "The AI did not call the tool.";

  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
    const completion = await collectCompletion(
      streamCompletion({
        messages: conversation,
        tools: [tool],
        toolChoice: { name: tool.function.name },
        reasoning: "off",
        maxTokens: MAX_TOKENS,
        signal,
        retryDelayMs,
        model: model?.model,
        onModelSwitch: model?.onModelSwitch,
        config: model?.config,
        allowFallback: model?.allowFallback,
        onUsage: model?.onUsage,
      }),
    );

    const call = completion.toolCalls.find((candidate) => candidate.name === tool.function.name);
    if (!call || completion.finishReason === null || completion.finishReason === "length") {
      // A missing or cut-off call has nothing to correct, so the same request is simply repeated.
      problem = completion.finishReason === "length" ? "The AI response was cut off." : "The AI did not call the tool.";
      onAttempt?.({ attempt, raw: call?.arguments ?? "", valid: false, errors: [problem], finishReason: completion.finishReason });
      continue;
    }

    const checked = checkInput(call.arguments, schema, validate);
    onAttempt?.({ attempt, raw: call.arguments, valid: checked.ok, errors: checked.ok ? [] : [checked.problem], finishReason: completion.finishReason });
    if (checked.ok) return checked;

    problem = checked.problem;
    const callId = call.id || `call_${attempt}`;
    conversation.push(
      {
        role: "assistant",
        content: null,
        tool_calls: [{ id: callId, type: "function", function: { name: call.name, arguments: call.arguments } }],
      },
      {
        role: "tool",
        tool_call_id: callId,
        content: `Error: ${problem}\nCall ${tool.function.name} again with corrected arguments.`,
      },
    );
  }

  return { ok: false, problem };
}

function checkInput<S extends z.ZodType>(
  rawArguments: string,
  schema: S,
  validate: ((input: z.output<S>) => string | null) | undefined,
): ForcedToolCallResult<z.output<S>> {
  let json: unknown;
  try {
    json = JSON.parse(rawArguments);
  } catch {
    return { ok: false, problem: "The arguments are not valid JSON." };
  }
  const parsed = schema.safeParse(json);
  if (!parsed.success) return { ok: false, problem: `Invalid arguments:\n${z.prettifyError(parsed.error)}` };
  const issue = validate?.(parsed.data) ?? null;
  return issue === null ? { ok: true, input: parsed.data } : { ok: false, problem: issue };
}
