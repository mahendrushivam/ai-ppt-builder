import { z } from "zod";
import { describeBrief } from "@/features/ai/utils/brief-guidance";
import { serializeDeckForModel } from "@/features/ai/utils/deck-context";
import { JUDGE_DIMENSION_LABELS, JUDGE_DIMENSIONS, type JudgeDimension } from "@/features/evals/schema";
import { requestToolInput } from "@/services/ai/agents/forced-tool-call";
import { type ChatTool, modelSession } from "@/services/ai/providers/client";
import type { AiConfig, ModelRef } from "@/services/ai/providers/config";
import { toToolParameters } from "@/services/ai/tools/slide-tools";
import type { EvalCase, EvalOutput } from "./types";

/*
 * The AI judge (docs/phase-2/08 §2.3): one forced tool call that scores the output 1–5 on seven dimensions,
 * with a reason for each. Never the output's own provider (evals/config.ts `judgeFor`), never a fallback model.
 */

export const REVIEW_TOOL_NAME = "submit_quality_review";

const scoreSchema = z.object({
  score: z.int().min(1).max(5).describe("1 to 5, using the rubric's anchors"),
  reason: z.string().min(1).max(300).describe("One sentence, citing slide numbers where it helps"),
});

export const reviewSchema = z.object({
  J1: scoreSchema.describe(JUDGE_DIMENSION_LABELS.J1),
  J2: scoreSchema.describe(JUDGE_DIMENSION_LABELS.J2),
  J3: scoreSchema.describe(JUDGE_DIMENSION_LABELS.J3),
  J4: scoreSchema.describe(JUDGE_DIMENSION_LABELS.J4),
  J5: scoreSchema.describe(JUDGE_DIMENSION_LABELS.J5),
  J6: scoreSchema.describe(JUDGE_DIMENSION_LABELS.J6),
  J7: scoreSchema.describe(JUDGE_DIMENSION_LABELS.J7),
} satisfies Record<JudgeDimension, z.ZodType>);
export type Review = z.infer<typeof reviewSchema>;

const REVIEW_TOOL: ChatTool = {
  type: "function",
  function: { name: REVIEW_TOOL_NAME, description: "Submit your scores for the presentation.", parameters: toToolParameters(reviewSchema) },
};

/** The anchors from docs/phase-2/08 §2.3. */
const RUBRIC = [
  "J1 Relevance & coverage — 5: covers everything the request asked for, nothing off-topic · 3: one requested topic thin or missing · 1: mostly off-topic",
  "J2 Audience fit — 5: depth, terms and examples fit the stated audience · 3: some jargon or over-explaining · 1: written for someone else",
  "J3 Tone fit — 5: consistently matches the requested tone · 3: mixed · 1: opposite tone",
  "J4 Narrative flow — 5: clear opening, body and close, one idea per slide, logical order · 3: order works, weak transitions · 1: no discernible structure",
  "J5 Clarity & concision — 5: short, specific, parallel bullets · 3: some vague or wordy bullets · 1: walls of text or empty phrases",
  "J6 Visual fit — 5: each chart, table and image suits its content · 3: one questionable visual · 1: visuals mislead or are decorative only",
  "J7 Claims & accuracy — 5: no invented facts presented as real, estimates labelled · 3: one unqualified claim · 1: several confident made-up facts",
];

function describeOutput(evalCase: EvalCase, output: EvalOutput): string {
  const parts: string[] = [];
  if (output.outline) {
    parts.push(
      `Outline "${output.outline.deckTitle}":`,
      ...output.outline.slides.map((slide, index) => `${index + 1}. [${slide.layout}, visual: ${slide.visual}] ${slide.title}${slide.keyPoints.length > 0 ? ` — ${slide.keyPoints.join("; ")}` : ""}`),
    );
  }
  if (output.deck && output.deck.slides.length > 0) parts.push("Slides:", serializeDeckForModel(output.deck));
  if (evalCase.input.kind === "chat") parts.push(`The user's request: ${JSON.stringify(evalCase.input.message)}`, `The assistant's reply: ${JSON.stringify(output.reply ?? "")}`);
  return parts.join("\n");
}

export type JudgeOutcome = { ok: true; review: Review } | { ok: false; problem: string };

export async function judgeOutput({
  evalCase,
  output,
  judge,
  ai,
  signal,
  onUsage,
}: {
  evalCase: EvalCase;
  output: EvalOutput;
  judge: ModelRef;
  ai: AiConfig;
  signal: AbortSignal;
  onUsage?: (usage: { inputTokens: number; outputTokens: number }) => void;
}): Promise<JudgeOutcome> {
  const input = evalCase.input;
  const brief = input.kind === "chat" ? input.deck.brief : input.brief;
  const prompt = input.kind === "chat" ? null : input.prompt;
  const system = [
    `You are a strict, fair reviewer of presentations made by an AI. Score the output with ${REVIEW_TOOL_NAME}.`,
    "Rubric (1–5 for each dimension; use the anchors, 2 and 4 lie between them):",
    ...RUBRIC,
    "Judge only what is shown. Don't reward length. Numbers not given in the request count as invented unless the slide or its notes label them as illustrative.",
    ...(evalCase.judge?.focus ? [`Focus: ${evalCase.judge.focus}`] : []),
  ].join("\n");
  const user = [
    prompt ? `The request: ${JSON.stringify(prompt)}` : null,
    ...(brief ? describeBrief(brief) : []),
    describeOutput(evalCase, output),
  ]
    .filter((line): line is string => line !== null)
    .join("\n");

  const result = await requestToolInput({
    messages: [
      { role: "system", content: system },
      { role: "user", content: user },
    ],
    tool: REVIEW_TOOL,
    schema: reviewSchema,
    signal,
    retryDelayMs: 1000,
    model: modelSession(judge, undefined, { config: ai, allowFallback: false, onUsage }),
  });
  return result.ok ? { ok: true, review: result.input } : { ok: false, problem: result.problem };
}

export function meanScore(review: Review): number {
  return JUDGE_DIMENSIONS.reduce((sum, dimension) => sum + review[dimension].score, 0) / JUDGE_DIMENSIONS.length;
}
