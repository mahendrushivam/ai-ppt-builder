import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, test } from "vitest";
import { collectCompletion, hasReasoning, mergeToolCallDeltas, readChatChunks } from "../chat-stream";

/*
 * Shapes the other providers send (their official SDK types; confirmed by the live check): Groq puts reasoning in
 * `delta.reasoning` and usage in `x_groq.usage`; compatibility layers may send a tool call whole, without `index`.
 */

function sse(...chunks: object[]): ReadableStream<Uint8Array> {
  const text = chunks.map((chunk) => `data: ${JSON.stringify(chunk)}\n\n`).join("") + "data: [DONE]\n\n";
  return new ReadableStream({
    start(controller) {
      controller.enqueue(new TextEncoder().encode(text));
      controller.close();
    },
  });
}

describe("other providers' stream shapes", () => {
  test("Groq: reasoning in delta.reasoning, usage in x_groq", async () => {
    const chunks = [];
    for await (const chunk of readChatChunks(
      sse(
        { choices: [{ delta: { reasoning: "Planning the slide" }, finish_reason: null }] },
        { choices: [{ delta: { content: "Done." }, finish_reason: "stop" }], x_groq: { usage: { prompt_tokens: 900, completion_tokens: 40 } } },
      ),
    )) {
      chunks.push(chunk);
    }

    expect(hasReasoning(chunks[0].choices[0].delta)).toBe(true);
    expect(hasReasoning(chunks[1].choices[0].delta)).toBe(false);
    const completion = await collectCompletion((async function* () { yield* chunks; })());
    expect(completion).toMatchObject({ content: "Done.", finishReason: "stop", usage: { inputTokens: 900, outputTokens: 40 } });
  });

  test("Groq: a complete answer in a single chunk (how Groq answers, verified with real keys)", async () => {
    const completion = await collectCompletion(
      readChatChunks(
        sse({
          choices: [
            {
              delta: {
                role: "assistant",
                tool_calls: [
                  { index: 0, id: "a", type: "function", function: { name: "update_slide", arguments: '{"slideId":"s1"}' } },
                  { index: 1, id: "b", type: "function", function: { name: "add_slide", arguments: '{"title":"FAQ"}' } },
                ],
              },
              finish_reason: "tool_calls",
            },
          ],
          x_groq: { usage: { prompt_tokens: 500, completion_tokens: 60 } },
        }),
      ),
    );

    expect(completion).toMatchObject({
      toolCalls: [
        { id: "a", name: "update_slide", arguments: '{"slideId":"s1"}' },
        { id: "b", name: "add_slide", arguments: '{"title":"FAQ"}' },
      ],
      finishReason: "tool_calls",
      usage: { inputTokens: 500, outputTokens: 60 },
    });
  });

  test("tool calls sent whole, one per chunk and without index, stay separate calls", async () => {
    const completion = await collectCompletion(
      readChatChunks(
        sse(
          { choices: [{ delta: { tool_calls: [{ id: "a", function: { name: "update_slide", arguments: '{"slideId":"s1"}' } }] }, finish_reason: null }] },
          { choices: [{ delta: { tool_calls: [{ id: "b", function: { name: "add_slide", arguments: '{"title":"FAQ"}' } }] }, finish_reason: "tool_calls" }] },
        ),
      ),
    );

    expect(completion.toolCalls).toEqual([
      { id: "a", name: "update_slide", arguments: '{"slideId":"s1"}' },
      { id: "b", name: "add_slide", arguments: '{"title":"FAQ"}' },
    ]);
  });

  test("fragments without index or id continue the last call", () => {
    const calls = mergeToolCallDeltas(
      mergeToolCallDeltas([], [{ id: "a", function: { name: "create_slide", arguments: '{"ti' } }]),
      [{ function: { arguments: 'tle":"Hi"}' } }],
    );

    expect(calls).toEqual([{ id: "a", name: "create_slide", arguments: '{"title":"Hi"}' }]);
  });

  test("Sarvam's recorded usage chunk is read too", async () => {
    const recording = readFileSync(join(process.cwd(), "testing/recordings/sarvam-tool-calls.sse"), "utf8");
    const body = new ReadableStream<Uint8Array>({
      start(controller) {
        controller.enqueue(new TextEncoder().encode(recording));
        controller.close();
      },
    });

    expect((await collectCompletion(readChatChunks(body))).usage).toEqual({ inputTokens: 261, outputTokens: 320 });
  });
});
