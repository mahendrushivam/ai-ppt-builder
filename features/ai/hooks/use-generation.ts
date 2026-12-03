import { useEffect, useRef, useState } from "react";
import { type ChangeGroup, ChangeGroupKind, useDecksStore } from "@/features/decks/hooks/use-decks-store";
import type { DeckPlan } from "@/features/deck/types";
import { DEFAULT_BRIEF } from "@/features/deck/utils/schema";
import { AiRequestError, newRunContext, streamGeneration } from "@/services/ai/api/api";
import { AiStreamEventType, type Outline, type OutlineRequest, SlideGenerationStatus } from "../types";
import { type EditableOutline, outlineForGeneration } from "../utils/outline-editing";
import { activeDraft, cancelDraft, describeRequestError, draftingRequest, queueOutlineDraft } from "./outline-drafts";
import { useActivityStore } from "./use-activity-store";

export enum GenerationStep {
  Prompt = "prompt",
  DraftingOutline = "drafting_outline",
  ReviewingOutline = "reviewing_outline",
  Generating = "generating",
}

export enum GenerationRun {
  Running = "running",
  Finished = "finished",
  Stopped = "stopped",
  Failed = "failed",
}

export type SlideProgress = {
  title: string;
  status: SlideGenerationStatus;
  slideId: string | null;
  message: string | null;
};

type GenerationState =
  | { step: GenerationStep.Prompt; request: OutlineRequest; error: string | null }
  | { step: GenerationStep.DraftingOutline; request: OutlineRequest }
  | { step: GenerationStep.ReviewingOutline; request: OutlineRequest; outline: EditableOutline }
  | {
      step: GenerationStep.Generating;
      request: OutlineRequest;
      /** The validated outline the slides are generated from. */
      outline: Outline;
      slides: SlideProgress[];
      run: GenerationRun;
      error: { message: string; retryable: boolean } | null;
      /** The last warning of the run, e.g. that it moved to a fallback model because a quota was used up (Phase 2). */
      warning?: string | null;
      /** Where the first slide was placed, so a retried first slide goes back to the same place. */
      startAfterSlideId: string | null;
    };

export type GenerationProgressState = Extract<GenerationState, { step: GenerationStep.Generating }>;

const DEFAULT_REQUEST: OutlineRequest = { prompt: "", slideCount: 6, brief: { ...DEFAULT_BRIEF } };

/** Where generation is, apart from reviewing: that step is the deck's saved outline draft (`deck.plan`). */
type BaseState = Exclude<GenerationState, { step: GenerationStep.ReviewingOutline }>;

/**
 * Creates slides from a prompt in three steps: draft an outline, review it as a storyboard (saved to
 * the account as an outline draft, `deck.plan`), then generate the slides one at a time. Each streamed
 * slide is applied through the decks store as soon as it arrives, so slides that were already written
 * are kept when a later one fails or the user stops.
 */
export function useGeneration(deckId: string, { onGenerationStart }: { onGenerationStart?: () => void } = {}) {
  const plan = useDecksStore((store) => store.decks.find((deck) => deck.id === deckId)?.plan);
  // A draft started on Home (or interrupted by a reload) is already under way when the editor opens.
  const [base, setBase] = useState<BaseState>(() => {
    const request = draftingRequest(deckId);
    return request ? { step: GenerationStep.DraftingOutline, request } : { step: GenerationStep.Prompt, request: DEFAULT_REQUEST, error: null };
  });
  const controllerRef = useRef<AbortController | null>(null);

  // The outline draft is shown for review whenever the deck has one and no slides are being written.
  const isWriting = base.step === GenerationStep.Generating && base.run === GenerationRun.Running;
  const state: GenerationState =
    plan && !isWriting
      ? { step: GenerationStep.ReviewingOutline, request: requestOf(plan), outline: plan.outline }
      : base;

  // Leaving the editor stops slide writing, and with it the model call. A draft keeps going: it is saved when it arrives.
  useEffect(() => () => controllerRef.current?.abort(), []);

  // Waits for the outline being drafted; once saved as the deck's plan, it is shown for review.
  useEffect(() => {
    if (base.step !== GenerationStep.DraftingOutline) return;
    const draft = activeDraft(deckId);
    if (!draft) return;
    let mounted = true;
    void draft.result.then((outcome) => {
      if (!mounted) return;
      setBase((current) =>
        current.step === GenerationStep.DraftingOutline
          ? { step: GenerationStep.Prompt, request: draft.request, error: outcome.ok || outcome.aborted ? null : outcome.error }
          : current,
      );
    });
    return () => {
      mounted = false;
    };
  }, [deckId, base.step]);

  function startRequest(): AbortController {
    controllerRef.current?.abort();
    const controller = new AbortController();
    controllerRef.current = controller;
    return controller;
  }

  function updateGenerating(update: (current: GenerationProgressState) => GenerationProgressState) {
    setBase((current) => (current.step === GenerationStep.Generating ? update(current) : current));
  }

  function updateSlide(index: number, changes: Partial<SlideProgress>) {
    updateGenerating((current) => ({
      ...current,
      slides: current.slides.map((slide, slideIndex) => (slideIndex === index ? { ...slide, ...changes } : slide)),
    }));
  }

  function draftOutline(request: OutlineRequest) {
    queueOutlineDraft(deckId, request);
    setBase({ step: GenerationStep.DraftingOutline, request });
  }

  /** Saves an edit to the outline draft (the storyboard). */
  function editOutline(outline: EditableOutline) {
    if (!plan) return;
    const result = useDecksStore.getState().applyOperation(deckId, { type: "deck.setPlan", plan: { ...plan, outline } });
    if (!result.ok) console.error("Could not save the outline edit:", result.message);
  }

  /** Back to the prompt, keeping it and the brief. An outline draft is discarded. */
  function startOver() {
    controllerRef.current?.abort();
    cancelDraft(deckId);
    if (plan) useDecksStore.getState().applyOperation(deckId, { type: "deck.setPlan", plan: null });
    setBase({ step: GenerationStep.Prompt, request: plan ? requestOf(plan) : base.request, error: null });
  }

  function cancel() {
    controllerRef.current?.abort();
    cancelDraft(deckId);
  }

  async function generate() {
    const store = useDecksStore.getState();
    const deck = store.decks.find((candidate) => candidate.id === deckId);
    const outline = deck?.plan ? outlineForGeneration(deck.plan.outline) : null;
    if (!deck?.plan || !outline) return;
    const request = requestOf(deck.plan);

    // The draft becomes the presentation: the plan, title, brief and every slide of the run are undone together.
    const group = newRunGroup();
    const operations = [
      { type: "deck.setPlan", plan: null },
      { type: "deck.rename", title: outline.deckTitle },
      { type: "deck.setBrief", brief: request.brief },
    ] as const;
    for (const operation of operations) {
      const result = store.applyOperation(deckId, operation, group);
      if (!result.ok) console.error(`Could not apply ${operation.type} before generating:`, result.message);
    }

    const startAfterSlideId = deck.slides.at(-1)?.id ?? null;
    setBase({
      step: GenerationStep.Generating,
      request,
      outline,
      slides: outline.slides.map((item) => ({
        title: item.title,
        status: SlideGenerationStatus.Pending,
        slideId: null,
        message: null,
      })),
      run: GenerationRun.Running,
      error: null,
      startAfterSlideId,
    });
    await runGeneration(request, outline, outline.slides.map((_, index) => index), startAfterSlideId, group);
  }

  async function retrySlide(index: number) {
    if (base.step !== GenerationStep.Generating || base.run === GenerationRun.Running) return;
    await runGeneration(base.request, base.outline, [index], anchorBefore(base, index, deckSlideIds()));
  }

  /** Generates the items that were still waiting when a run was stopped or failed. */
  async function resume() {
    if (base.step !== GenerationStep.Generating || base.run === GenerationRun.Running) return;
    const pending = base.slides.flatMap((slide, index) => (slide.status === SlideGenerationStatus.Pending ? [index] : []));
    if (pending.length === 0) return;
    await runGeneration(base.request, base.outline, pending, anchorBefore(base, pending[0], deckSlideIds()));
  }

  function dismiss() {
    setBase((current) =>
      current.step === GenerationStep.Generating && current.run === GenerationRun.Running
        ? current
        : { step: GenerationStep.Prompt, request: current.request, error: null },
    );
  }

  function deckSlideIds(): Set<string> {
    const deck = useDecksStore.getState().decks.find((candidate) => candidate.id === deckId);
    return new Set(deck?.slides.map((slide) => slide.id));
  }

  async function runGeneration(
    { prompt, brief }: OutlineRequest,
    outline: Outline,
    outlineIndexes: number[],
    afterSlideId: string | null,
    group: ChangeGroup = newRunGroup(),
  ) {
    const controller = startRequest();
    updateGenerating((current) => ({ ...current, run: GenerationRun.Running, error: null }));
    onGenerationStart?.();

    const run = newRunContext(deckId);
    const activity = useActivityStore.getState();
    activity.startRun({
      id: run.runId,
      deckId,
      kind: "generate",
      title: generateRunTitle(outlineIndexes.length),
      planned: outlineIndexes.map((index) => `Slide ${index + 1} · ${outline.slides[index].title}`),
    });

    /** Items whose slide the store rejected; a later `done` for them must not hide that. */
    const rejected = new Map<number, string>();
    let currentIndex: number | null = null;
    let finished = false;
    let slidesDone = 0;
    let slidesFailed = 0;

    try {
      const request = { prompt, outline, outlineIndexes, afterSlideId, brief };
      for await (const event of streamGeneration(request, controller.signal, run)) {
        switch (event.type) {
          case AiStreamEventType.Step:
            activity.recordStep(run.runId, event.step);
            break;
          case AiStreamEventType.SlideProgress: {
            if (event.status === SlideGenerationStatus.Generating) currentIndex = event.outlineIndex;
            if (event.status === SlideGenerationStatus.Done && !rejected.has(event.outlineIndex)) slidesDone += 1;
            else if (event.status !== SlideGenerationStatus.Generating) slidesFailed += 1;
            const rejection = rejected.get(event.outlineIndex);
            updateSlide(
              event.outlineIndex,
              rejection === undefined
                ? { status: event.status, slideId: event.slideId ?? null, message: event.message ?? null }
                : { status: SlideGenerationStatus.Failed, slideId: null, message: rejection },
            );
            break;
          }
          case AiStreamEventType.Operation: {
            const result = useDecksStore.getState().applyOperation(deckId, event.operation, group);
            if (!result.ok && currentIndex !== null) {
              rejected.set(currentIndex, `The slide couldn't be added: ${result.message}`);
            }
            break;
          }
          case AiStreamEventType.Error:
            finished = true;
            activity.finishRun(run.runId, slidesDone > 0 ? "partial" : "failed");
            updateGenerating((current) => ({
              ...waitingAgain(current),
              run: GenerationRun.Failed,
              error: { message: event.message, retryable: event.retryable },
            }));
            break;
          case AiStreamEventType.Warning:
            updateGenerating((current) => ({ ...current, warning: event.message }));
            break;
          case AiStreamEventType.Done:
            finished = true;
            activity.finishRun(run.runId, slidesFailed > 0 ? "partial" : "succeeded");
            updateGenerating((current) => ({ ...current, run: GenerationRun.Finished }));
            break;
        }
      }
      if (!finished) {
        activity.finishRun(run.runId, slidesDone > 0 ? "partial" : "failed");
        updateGenerating((current) => ({
          ...waitingAgain(current),
          run: GenerationRun.Failed,
          error: { message: "Connection lost. Slides received so far were kept.", retryable: true },
        }));
      }
    } catch (error) {
      const stopped = controller.signal.aborted;
      activity.finishRun(run.runId, stopped ? "cancelled" : slidesDone > 0 ? "partial" : "failed");
      updateGenerating((current) => ({
        ...waitingAgain(current),
        run: stopped ? GenerationRun.Stopped : GenerationRun.Failed,
        error: stopped
          ? null
          : { message: describeRequestError(error), retryable: error instanceof AiRequestError ? error.retryable : true },
      }));
    } finally {
      if (controllerRef.current === controller) controllerRef.current = null;
    }
  }

  return { state, draftOutline, cancel, editOutline, startOver, generate, retrySlide, resume, dismiss };
}

export type GenerationController = ReturnType<typeof useGeneration>;

/** An item that was being written when a run ended goes back to waiting, so it can be continued. */
function waitingAgain(state: GenerationProgressState): GenerationProgressState {
  return {
    ...state,
    slides: state.slides.map((slide) =>
      slide.status === SlideGenerationStatus.Generating ? { ...slide, status: SlideGenerationStatus.Pending } : slide,
    ),
  };
}

/** The slide a regenerated item goes after: the nearest earlier generated slide that still exists. */
function anchorBefore(state: GenerationProgressState, index: number, deckSlideIds: Set<string>): string | null {
  for (let previous = index - 1; previous >= 0; previous--) {
    const slideId = state.slides[previous].slideId;
    if (slideId !== null && deckSlideIds.has(slideId)) return slideId;
  }
  return state.startAfterSlideId;
}

/** How a generation request is named in the Activity view (the server's log uses the same words). */
function generateRunTitle(count: number): string {
  return count === 1 ? "Write 1 slide" : `Write ${count} slides`;
}

function requestOf({ prompt, slideCount, brief }: DeckPlan): OutlineRequest {
  return { prompt, slideCount, brief };
}

function newRunGroup(): ChangeGroup {
  return { kind: ChangeGroupKind.Run, id: crypto.randomUUID() };
}
