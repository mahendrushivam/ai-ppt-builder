import "server-only";
import {
  type AiStreamEvent,
  AiStreamEventType,
  type GenerateRequest,
  type Outline,
  type OutlineItem,
  SlideGenerationStatus,
  type SlideInput,
  SlideVisual,
} from "@/features/ai/types";
import { materializeSlide, slideInputSchema } from "@/features/ai/utils/slide-input";
import { BlockType, type DeckBrief, type Slide } from "@/features/deck/types";
import { type FindImage, findImage as findOpenverseImage, resolveColumnImages } from "@/services/images/openverse";
import { describeBrief, LENGTH_RULES } from "@/features/ai/utils/brief-guidance";
import { DEFAULT_BRIEF, LAYOUT_COLUMN_COUNT, LIMITS } from "@/features/deck/utils/schema";
import type { ChatMessage } from "../providers/client";
import { SLIDE_TOOL } from "../tools/generation-tools";
import { describeAiFailure } from "./errors";
import { requestToolInput, type ToolAttempt } from "./forced-tool-call";
import type { ModelSession } from "../providers/client";
import { attemptsOf, noSteps, type Step, type Steps } from "../steps";
import { ImageSearchStatus } from "@/services/images/types";

type GenerateSlidesOptions = Omit<GenerateRequest, "brief" | "model"> & {
  /** Audience, tone and text length; defaults to a general audience, neutral and balanced. */
  brief?: DeckBrief;
  signal: AbortSignal;
  emit: (event: AiStreamEvent) => void;
  retryDelayMs?: number;
  /** Image search for image blocks in generated slides. */
  findImage?: FindImage;
  /** Records one step per slide, and one per image search (M5). */
  steps?: Steps;
  /** The run's model; a switch to a fallback model sticks for the whole run. The configured default when absent. */
  model?: ModelSession;
};

/**
 * Generates outline items one at a time, in order, each with the full outline as context so
 * the slides stay coherent. Every finished slide is emitted as a `slide.add` operation right
 * away: the first goes after `afterSlideId`, each next one after the previous generated slide.
 *
 * A slide that stays invalid after one correction is reported as failed and skipped, keeping
 * the others. A provider error ends the run with `error`; aborting ends it without events.
 */
export async function generateSlides({
  prompt,
  outline,
  outlineIndexes,
  afterSlideId,
  brief = DEFAULT_BRIEF,
  signal,
  emit,
  retryDelayMs,
  findImage = findOpenverseImage,
  steps = noSteps,
  model,
}: GenerateSlidesOptions): Promise<void> {
  let anchor = afterSlideId;

  for (const outlineIndex of outlineIndexes) {
    emit({ type: AiStreamEventType.SlideProgress, outlineIndex, status: SlideGenerationStatus.Generating });
    const step = steps.start("slide_generate", `Slide ${outlineIndex + 1} · ${outline.slides[outlineIndex].title}`);
    const attempts = attemptsOf();

    let result: Awaited<ReturnType<typeof requestSlide>>;
    try {
      result = await requestSlide(prompt, outline, outlineIndex, brief, signal, retryDelayMs, attempts.onAttempt, model);
    } catch (error) {
      if (signal.aborted) {
        step.finish({ status: "skipped", detail: "Stopped", outlineIndex });
        return;
      }
      const failure = describeAiFailure(error);
      step.finish({ status: "failed", detail: failure.message, outlineIndex, error: { code: failure.code, message: failure.message } });
      emit({ type: AiStreamEventType.Error, ...failure });
      return;
    }

    if (!result.ok) {
      step.finish({ status: "failed", ...attempts.summary(), detail: attempts.failureDetail(), outlineIndex });
      console.error(`Outline item ${outlineIndex + 1} could not be generated:`, result.problem);
      emit({
        type: AiStreamEventType.SlideProgress,
        outlineIndex,
        status: SlideGenerationStatus.Failed,
        message: "This slide couldn't be generated. Retry it, or add it by hand.",
      });
      continue;
    }

    let slide: Slide;
    try {
      const materialized = materializeSlide(result.input);
      slide = { ...materialized, columns: await resolveColumnImages(materialized.columns, withImageSteps(findImage, steps, step), signal) };
    } catch (error) {
      // Image searches only throw when the request was aborted.
      if (signal.aborted) {
        step.finish({ status: "skipped", detail: "Stopped", outlineIndex });
        return;
      }
      throw error;
    }
    const operation = { type: "slide.add" as const, slide, afterSlideId: anchor };
    step.finish({ status: "succeeded", ...attempts.summary(), outlineIndex, slideId: slide.id, operation });
    emit({ type: AiStreamEventType.Operation, operation });
    emit({
      type: AiStreamEventType.SlideProgress,
      outlineIndex,
      status: SlideGenerationStatus.Done,
      slideId: slide.id,
    });
    anchor = slide.id;
  }

  emit({ type: AiStreamEventType.Done });
}

function requestSlide(
  prompt: string,
  outline: Outline,
  outlineIndex: number,
  brief: DeckBrief,
  signal: AbortSignal,
  retryDelayMs: number | undefined,
  onAttempt: (attempt: ToolAttempt) => void,
  model: ModelSession | undefined,
) {
  const item = outline.slides[outlineIndex];
  return requestToolInput({
    messages: buildSlideMessages(prompt, outline, outlineIndex, brief),
    tool: SLIDE_TOOL,
    schema: slideInputSchema,
    validate: (slide) => checkAgainstOutline(slide, item),
    signal,
    retryDelayMs,
    onAttempt,
    model,
  });
}

const VISUAL_BLOCK_TYPES: Record<SlideVisual, BlockType | null> = {
  [SlideVisual.None]: null,
  [SlideVisual.Image]: BlockType.Image,
  [SlideVisual.Chart]: BlockType.Chart,
  [SlideVisual.Table]: BlockType.Table,
};

/** Checks what the schema can't: the slide uses the outline's layout and includes its planned visual. */
function checkAgainstOutline(slide: SlideInput, item: OutlineItem): string | null {
  if (slide.layout !== item.layout) {
    return `Use the "${item.layout}" layout from the outline, not "${slide.layout}".`;
  }
  const blockType = VISUAL_BLOCK_TYPES[item.visual];
  // Title and section slides have no columns that could hold a visual.
  if (blockType === null || LAYOUT_COLUMN_COUNT[item.layout] === 0) return null;
  const hasVisual = slide.columns.some((column) => column.blocks.some((block) => block.type === blockType));
  return hasVisual ? null : `The outline plans a ${item.visual} for this slide. Add a ${blockType} block.`;
}

function buildSlideMessages(prompt: string, outline: Outline, outlineIndex: number, brief: DeckBrief): ChatMessage[] {
  const length = LENGTH_RULES[brief.length];
  const item = outline.slides[outlineIndex];
  const plan = outline.slides.map(
    (slide, index) => `${index + 1}. [${slide.layout}] ${JSON.stringify(slide.title)}${describeOutlineItem(slide)}`,
  );

  const system = [
    `You write one slide of a presentation at a time by calling ${SLIDE_TOOL.function.name}.`,
    `The user's request: ${JSON.stringify(prompt)}`,
    `Presentation title: ${JSON.stringify(outline.deckTitle)}`,
    ...describeBrief(brief),
    "Outline of the whole presentation, for context:",
    ...plan,
    "",
    "Rules:",
    "- Write only the requested slide, with the layout and title from the outline. Don't repeat content that belongs on other slides.",
    '- "title" and "section" slides have no columns, "content" has 1 column, "two-column" and "comparison" have 2 (comparison columns get short headings).',
    `- Plain text without markdown. ${length.bullets[0]} to ${length.bullets[1]} bullets per block and at most ${LIMITS.blocksPerColumn} blocks per column. Keep bullets under ${length.words} words.`,
    '- Visuals: for "table" add a table block. For "chart" add a chart block of the type that fits the data (the chartType description says how each type reads the series), using clearly illustrative numbers unless the request gave data, and say so in the speaker notes. For "image" add an image block with a short stock-photo search query and alt text.',
    "- Add 1 to 3 sentences of speaker notes.",
  ].join("\n");

  return [
    { role: "system", content: system },
    { role: "user", content: `Write slide ${outlineIndex + 1}: ${JSON.stringify(item.title)}${describeOutlineItem(item)}` },
  ];
}

function describeOutlineItem(item: OutlineItem): string {
  const keyPoints = item.keyPoints.length > 0 ? ` - key points: ${item.keyPoints.join("; ")}` : "";
  const visual = item.visual === SlideVisual.None ? "" : ` (visual: ${item.visual})`;
  return `${keyPoints}${visual}`;
}

/** Records every image search as a step under the slide it belongs to (M5). */
export function withImageSteps(findImage: FindImage, steps: Steps, parent?: Step): FindImage {
  return async (query, signal) => {
    const step = steps.start("image_resolve", `Image for "${query.slice(0, 80)}"`, { parent });
    try {
      const result = await findImage(query, signal);
      const detail =
        result.status === ImageSearchStatus.Found ? "Found a stock photo" : result.status === ImageSearchStatus.NotFound ? "No matching photo" : "Image search unavailable";
      step.finish({ status: result.status === ImageSearchStatus.Found ? "succeeded" : "skipped", detail });
      return result;
    } catch (error) {
      step.finish({ status: "skipped", detail: "Stopped" });
      throw error;
    }
  };
}
