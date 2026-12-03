import "server-only";
import { AiErrorCode, type Outline, SlideVisual } from "@/features/ai/types";
import { outlineSchema } from "@/features/ai/utils/slide-input";
import { describeBrief, LENGTH_RULES } from "@/features/ai/utils/brief-guidance";
import type { DeckBrief } from "@/features/deck/types";
import { DEFAULT_BRIEF, SLIDE_LAYOUTS } from "@/features/deck/utils/schema";
import { OUTLINE_TOOL } from "../tools/generation-tools";
import { type AiFailure, describeAiFailure } from "./errors";
import { requestToolInput } from "./forced-tool-call";
import type { ModelSession } from "../providers/client";
import { attemptsOf, noSteps, type Steps } from "../steps";

type CreateOutlineOptions = {
  prompt: string;
  slideCount: number;
  /** Audience, tone and text length; defaults to a general audience, neutral and balanced. */
  brief?: DeckBrief;
  signal: AbortSignal;
  retryDelayMs?: number;
  /** Records the drafting step (M5). */
  steps?: Steps;
  /** The run's model; a switch to a fallback model sticks for the whole run. The configured default when absent. */
  model?: ModelSession;
};

type CreateOutlineResult = { ok: true; outline: Outline } | { ok: false; failure: AiFailure };

/**
 * Drafts the outline the user reviews before any slide is generated: one forced tool call,
 * with one correction round when the outline is invalid or has the wrong number of slides.
 * Aborting `signal` throws.
 */
export async function createOutline({
  prompt,
  slideCount,
  brief = DEFAULT_BRIEF,
  signal,
  retryDelayMs,
  steps = noSteps,
  model,
}: CreateOutlineOptions): Promise<CreateOutlineResult> {
  const step = steps.start("outline_draft", `Drafting the outline (${slideCount} ${slideCount === 1 ? "slide" : "slides"})`);
  const attempts = attemptsOf();
  try {
    const result = await requestToolInput({
      messages: [
        { role: "system", content: buildOutlinePrompt(slideCount, brief) },
        { role: "user", content: prompt },
      ],
      tool: OUTLINE_TOOL,
      schema: outlineSchema,
      validate: (outline) =>
        outline.slides.length === slideCount
          ? null
          : `The outline must have exactly ${slideCount} slides, but it has ${outline.slides.length}.`,
      signal,
      retryDelayMs,
      onAttempt: attempts.onAttempt,
      model,
    });
    if (result.ok) {
      const summary = attempts.summary();
      step.finish({ status: "succeeded", ...summary, detail: summary.detail ?? `${result.input.slides.length} slides planned` });
      return { ok: true, outline: result.input };
    }
    step.finish({ status: "failed", ...attempts.summary(), detail: attempts.failureDetail() });

    console.error("The AI produced no valid outline:", result.problem);
    return {
      ok: false,
      failure: {
        code: AiErrorCode.IncompleteResponse,
        message: "The AI couldn't draft a usable outline. Try again or rephrase your request.",
        retryable: true,
      },
    };
  } catch (error) {
    if (signal.aborted) {
      step.finish({ status: "skipped", detail: "Stopped" });
      throw error;
    }
    const failure = describeAiFailure(error);
    step.finish({ status: "failed", detail: failure.message, error: { code: failure.code, message: failure.message } });
    return { ok: false, failure };
  }
}

function buildOutlinePrompt(slideCount: number, brief: DeckBrief): string {
  const [fewest, most] = LENGTH_RULES[brief.length].keyPoints;
  return [
    `You plan presentations. Call ${OUTLINE_TOOL.function.name} with an outline of exactly ${slideCount} slides for the user's request.`,
    ...describeBrief(brief),
    "",
    "Rules:",
    '- Slide 1 uses the "title" layout. Use "section" only to introduce a major part of a longer deck.',
    '- Use "content" for one list or paragraph, "two-column" for two related lists and "comparison" for contrasting options.',
    `- Give title and section slides no key points. Give other slides ${fewest} to ${most} key points of under 12 words each.`,
    '- visual: "table" for structured comparisons, "chart" for numbers over time or shares, "image" where a photo helps, otherwise "none".',
    `- Layouts: ${SLIDE_LAYOUTS.join(", ")}. Visuals: ${Object.values(SlideVisual).join(", ")}.`,
    "- Keep titles short and specific. Write in the language of the request.",
  ].join("\n");
}
