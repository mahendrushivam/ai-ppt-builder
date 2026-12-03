import { type Outline, type OutlineItem, SlideVisual } from "../types";
import { GENERATION_LIMITS, outlineSchema } from "./slide-input";

/** Outline item with a client-side id, so list items keep stable React keys while reordering. */
export type EditableOutlineItem = OutlineItem & { id: string };
export type EditableOutline = { deckTitle: string; slides: EditableOutlineItem[] };

export function toEditableOutline(outline: Outline): EditableOutline {
  return {
    deckTitle: outline.deckTitle,
    slides: outline.slides.map((item) => ({ ...item, id: crypto.randomUUID() })),
  };
}

export function updateOutlineItem(
  outline: EditableOutline,
  id: string,
  changes: Partial<OutlineItem>,
): EditableOutline {
  return { ...outline, slides: outline.slides.map((item) => (item.id === id ? { ...item, ...changes } : item)) };
}

/** Moves an item one step. At either end the outline is returned unchanged. */
export function moveOutlineItem(outline: EditableOutline, id: string, direction: "up" | "down"): EditableOutline {
  const index = outline.slides.findIndex((item) => item.id === id);
  const target = direction === "up" ? index - 1 : index + 1;
  if (index === -1 || target < 0 || target >= outline.slides.length) return outline;

  const slides = [...outline.slides];
  [slides[index], slides[target]] = [slides[target], slides[index]];
  return { ...outline, slides };
}

export function removeOutlineItem(outline: EditableOutline, id: string): EditableOutline {
  return { ...outline, slides: outline.slides.filter((item) => item.id !== id) };
}

/** Adds a blank content slide after `afterId` (at the end without one). Returns the outline unchanged at the slide limit. */
export function addOutlineItem(outline: EditableOutline, afterId?: string): EditableOutline {
  if (outline.slides.length >= GENERATION_LIMITS.maxSlides) return outline;
  const item: EditableOutlineItem = {
    id: crypto.randomUUID(),
    title: "New slide",
    layout: "content",
    keyPoints: [],
    visual: SlideVisual.None,
  };
  const index = afterId === undefined ? -1 : outline.slides.findIndex((candidate) => candidate.id === afterId);
  const slides = [...outline.slides];
  slides.splice(index === -1 ? slides.length : index + 1, 0, item);
  return { ...outline, slides };
}

/**
 * The outline to generate from: text trimmed, blank key points dropped and client-side ids
 * removed. Returns `null` while the outline still breaks a rule, such as a blank title.
 */
export function outlineForGeneration(outline: EditableOutline): Outline | null {
  const parsed = outlineSchema.safeParse({
    deckTitle: outline.deckTitle,
    slides: outline.slides.map((item) => ({
      ...item,
      keyPoints: item.keyPoints.map((point) => point.trim()).filter((point) => point !== ""),
    })),
  });
  return parsed.success ? parsed.data : null;
}

/** A name for a presentation being planned, before the outline names it: the prompt, at most 60 characters, cut at a word. */
export function draftTitle(prompt: string): string {
  const firstLine = prompt.trim().split("\n")[0];
  if (firstLine.length <= 60) return firstLine;
  return `${firstLine.slice(0, 60).replace(/\s+\S*$/, "")}…`;
}
