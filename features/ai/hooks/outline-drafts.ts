import { type DeckPlan } from "@/features/deck/types";
import { DecksStatus, useDecksStore } from "@/features/decks/hooks/use-decks-store";
import { AiRequestError, newRunContext, requestOutline } from "@/services/ai/api/api";
import type { Outline, OutlineRequest } from "../types";
import { toEditableOutline } from "../utils/outline-editing";
import { outlineRequestSchema } from "../utils/stream-protocol";
import { useActivityStore } from "./use-activity-store";

/*
 * Outline drafting (M6). A drafted outline is saved to the user's account straight away, as an
 * **outline draft**: a deck with a `plan` and no slides yet, listed with "Continue outline". So a
 * draft survives closing the tab, and can be reviewed later on any device.
 *
 * Requests belong to this queue, not to an editor instance: the Home prompt starts one before the
 * editor opens, whichever editor is on screen picks up the result, and leaving the editor doesn't
 * lose it. A remount (React does one in development) can't send the request twice.
 *
 * The queue lives on globalThis, because development hot reloads re-run this module. The request is
 * also kept in sessionStorage until the outline arrives, so a reload mid-draft starts it again.
 */

export type DraftOutcome = { ok: true } | { ok: false; aborted: boolean; error: string };
type QueuedDraft = { request: OutlineRequest; controller: AbortController; result: Promise<DraftOutcome> };

const globalForDrafts = globalThis as typeof globalThis & { __queuedOutlineDrafts?: Map<string, QueuedDraft> };
const queuedDrafts = (globalForDrafts.__queuedOutlineDrafts ??= new Map<string, QueuedDraft>());
const savedDraftKey = (deckId: string) => `ai-ppt-builder:outline-draft:${deckId}`;

/** Starts drafting an outline for `deckId` (a new presentation, or an existing empty one). */
export function queueOutlineDraft(deckId: string, request: OutlineRequest): void {
  queuedDrafts.get(deckId)?.controller.abort();
  const controller = new AbortController();
  const result: Promise<DraftOutcome> = draftWithActivity(deckId, request, controller.signal).then(
    async (outline) => {
      await saveOutlineDraft(deckId, request, outline);
      forget(deckId, controller);
      return { ok: true };
    },
    (error: unknown) => {
      forget(deckId, controller);
      return { ok: false, aborted: controller.signal.aborted, error: controller.signal.aborted ? "" : describeRequestError(error) };
    },
  );
  queuedDrafts.set(deckId, { request, controller, result });
  try {
    sessionStorage.setItem(savedDraftKey(deckId), JSON.stringify(request));
  } catch {
    // Without session storage a reload mid-draft just shows the prompt form again.
  }
}

/** The draft being written for `deckId`, restarting one that a reload interrupted. */
export function activeDraft(deckId: string): { request: OutlineRequest; result: Promise<DraftOutcome> } | null {
  const inProgress = queuedDrafts.get(deckId);
  if (inProgress) return inProgress;
  const saved = savedDraftRequest(deckId);
  if (!saved) return null;
  queueOutlineDraft(deckId, saved);
  return queuedDrafts.get(deckId) ?? null;
}

/** Whether an outline is being drafted for `deckId` (in this tab, or before a reload). */
export function isDrafting(deckId: string): boolean {
  return queuedDrafts.has(deckId) || savedDraftRequest(deckId) !== null;
}

/** The request of the draft in progress, without starting anything. */
export function draftingRequest(deckId: string): OutlineRequest | null {
  return queuedDrafts.get(deckId)?.request ?? savedDraftRequest(deckId);
}

export function cancelDraft(deckId: string): void {
  queuedDrafts.get(deckId)?.controller.abort();
}

/** Saves the outline as the deck's plan: a new outline draft, or the plan of an existing empty deck. */
async function saveOutlineDraft(deckId: string, request: OutlineRequest, outline: Outline): Promise<void> {
  await decksLoaded();
  const plan: DeckPlan = { ...request, outline: toEditableOutline(outline) };
  const store = useDecksStore.getState();
  if (store.decks.some((deck) => deck.id === deckId)) {
    const result = store.applyOperation(deckId, { type: "deck.setPlan", plan });
    if (!result.ok) console.error("Could not save the outline draft:", result.message);
  } else {
    store.createDeck({ id: deckId, title: outline.deckTitle, brief: request.brief, plan, createdWith: "ai" });
  }
}

/** Decks still loading would replace a draft created now. */
function decksLoaded(): Promise<void> {
  if (useDecksStore.getState().status !== DecksStatus.Loading) return Promise.resolve();
  return new Promise((resolve) => {
    const unsubscribe = useDecksStore.subscribe((state) => {
      if (state.status === DecksStatus.Loading) return;
      unsubscribe();
      resolve();
    });
  });
}

/**
 * Requests an outline and shows the request in the Activity view. The outline isn't streamed, so its one
 * step is shown here; the server logs the same step with the model's response.
 */
async function draftWithActivity(deckId: string, request: OutlineRequest, signal: AbortSignal): Promise<Outline> {
  const run = newRunContext(deckId);
  const activity = useActivityStore.getState();
  const label = `Drafting the outline (${request.slideCount} ${request.slideCount === 1 ? "slide" : "slides"})`;
  const startedAt = Date.now();
  activity.startRun({ id: run.runId, deckId, kind: "outline", title: outlineRunTitle(request.prompt) });
  activity.recordStep(run.runId, { seq: 0, kind: "outline_draft", status: "running", label });
  try {
    const outline = await requestOutline(request, signal, run);
    const detail = `${outline.slides.length} ${outline.slides.length === 1 ? "slide" : "slides"} planned`;
    activity.recordStep(run.runId, { seq: 0, kind: "outline_draft", status: "succeeded", label, detail, durationMs: Date.now() - startedAt });
    activity.finishRun(run.runId, "succeeded");
    return outline;
  } catch (error) {
    if (!signal.aborted) {
      const detail = error instanceof AiRequestError ? error.message.slice(0, 300) : "The request didn't finish.";
      activity.recordStep(run.runId, { seq: 0, kind: "outline_draft", status: "failed", label, detail, durationMs: Date.now() - startedAt });
    }
    activity.finishRun(run.runId, signal.aborted ? "cancelled" : "failed");
    throw error;
  }
}

/** How an outline request is named in the Activity view (the server's log uses the same words). */
function outlineRunTitle(prompt: string): string {
  return `Outline: "${prompt.length > 80 ? `${prompt.slice(0, 79)}…` : prompt}"`;
}

function savedDraftRequest(deckId: string): OutlineRequest | null {
  try {
    const raw = sessionStorage.getItem(savedDraftKey(deckId));
    const parsed = raw === null ? null : outlineRequestSchema.safeParse(JSON.parse(raw));
    return parsed?.success ? parsed.data : null;
  } catch {
    return null;
  }
}

/** Forgets a finished draft, unless a newer one for the same deck has replaced it. */
function forget(deckId: string, controller: AbortController): void {
  if (queuedDrafts.get(deckId)?.controller !== controller) return;
  queuedDrafts.delete(deckId);
  try {
    sessionStorage.removeItem(savedDraftKey(deckId));
  } catch {
    // Nothing to forget.
  }
}

export function describeRequestError(error: unknown): string {
  if (error instanceof AiRequestError) return error.message;
  console.error("AI request failed:", error);
  return "Couldn't reach the server. Check your connection and try again.";
}
