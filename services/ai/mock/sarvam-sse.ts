/*
 * Builds response bodies in Sarvam's streaming wire format, as recorded from the live API
 * (`testing/recordings/sarvam-tool-calls.sse`): null-filled deltas, tool calls split into
 * fragments that share an `index`, a trailing usage chunk and `data: [DONE]`.
 *
 * Used by the mock AI mode (`AI_MODE=mock`) and by the tests, so both speak exactly the
 * format the real client parses.
 */

export type SarvamStreamPart =
  | { reasoning: string }
  | { content: string }
  | { toolCall: { id: string; name: string; arguments: string } }
  | { finish: "stop" | "tool_calls" | "length" };

const EMPTY_DELTA = {
  content: null,
  function_call: null,
  refusal: null,
  role: null,
  tool_calls: null,
  reasoning_content: null,
};

function chunk(delta: Record<string, unknown>, finishReason: string | null = null) {
  return {
    id: "req_mock",
    object: "chat.completion.chunk",
    model: "sarvam-105b",
    choices: [{ index: 0, delta: { ...EMPTY_DELTA, ...delta }, finish_reason: finishReason }],
    usage: null,
  };
}

/** One SSE event (`data: …\n\n`) per streamed chunk, ending with `data: [DONE]`. */
export function sarvamSseEvents(parts: SarvamStreamPart[]): string[] {
  const chunks: object[] = [];
  let toolIndex = 0;

  for (const part of parts) {
    if ("reasoning" in part) chunks.push(chunk({ reasoning_content: part.reasoning }));
    else if ("content" in part) chunks.push(chunk({ content: part.content }));
    else if ("finish" in part) chunks.push(chunk({}, part.finish));
    else {
      const index = toolIndex++;
      const { id, name, arguments: args } = part.toolCall;
      chunks.push(chunk({ tool_calls: [{ index, id, type: "function", function: { name, arguments: "" } }] }));
      const middle = Math.ceil(args.length / 2);
      for (const fragment of [args.slice(0, middle), args.slice(middle)]) {
        chunks.push(
          chunk({ tool_calls: [{ index, id: null, type: "function", function: { name: null, arguments: fragment } }] }),
        );
      }
    }
  }
  chunks.push({
    id: "req_mock",
    object: "chat.completion.chunk",
    model: "sarvam-105b",
    choices: [],
    usage: { completion_tokens: 20, prompt_tokens: 100, total_tokens: 120 },
  });

  return [...chunks.map((entry) => `data: ${JSON.stringify(entry)}\n\n`), "data: [DONE]\n\n"];
}

/** The whole SSE body as one string. */
export function sarvamSse(parts: SarvamStreamPart[]): string {
  return sarvamSseEvents(parts).join("");
}
