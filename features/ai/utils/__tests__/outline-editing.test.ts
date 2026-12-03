import { describe, expect, test } from "vitest";
import { type Outline, SlideVisual } from "../../types";
import {
  addOutlineItem,
  draftTitle,
  moveOutlineItem,
  outlineForGeneration,
  removeOutlineItem,
  toEditableOutline,
  updateOutlineItem,
} from "../outline-editing";
import { GENERATION_LIMITS } from "../slide-input";

const outline: Outline = {
  deckTitle: "Q3 Roadmap",
  slides: [
    { title: "Intro", layout: "title", keyPoints: [], visual: SlideVisual.None },
    { title: "Themes", layout: "content", keyPoints: ["Speed"], visual: SlideVisual.None },
  ],
};

describe("outline editing", () => {
  test("moves, updates and removes items by id", () => {
    const editable = toEditableOutline(outline);
    const [intro, themes] = editable.slides;

    const moved = moveOutlineItem(editable, themes.id, "up");
    expect(moved.slides.map((item) => item.title)).toEqual(["Themes", "Intro"]);
    expect(moveOutlineItem(moved, themes.id, "up")).toBe(moved);

    const renamed = updateOutlineItem(moved, intro.id, { title: "Welcome" });
    expect(renamed.slides.map((item) => item.title)).toEqual(["Themes", "Welcome"]);
    expect(removeOutlineItem(renamed, themes.id).slides.map((item) => item.title)).toEqual(["Welcome"]);
  });

  test("stops adding items at the slide limit", () => {
    let editable = toEditableOutline(outline);
    while (editable.slides.length < GENERATION_LIMITS.maxSlides) editable = addOutlineItem(editable);

    expect(addOutlineItem(editable)).toBe(editable);
  });

  test("adds a slide right after the one given", () => {
    const editable = toEditableOutline(outline);
    const added = addOutlineItem(editable, editable.slides[0].id);
    expect(added.slides.map((item) => item.title)).toEqual(["Intro", "New slide", "Themes"]);
  });

  test("cleans key points and rejects an outline with a blank title", () => {
    const editable = toEditableOutline(outline);
    const withKeyPoints = updateOutlineItem(editable, editable.slides[1].id, { keyPoints: [" Speed ", "", "Quality"] });

    expect(outlineForGeneration(withKeyPoints)?.slides[1].keyPoints).toEqual(["Speed", "Quality"]);
    expect(outlineForGeneration(updateOutlineItem(editable, editable.slides[0].id, { title: "  " }))).toBeNull();
  });
});

test("a presentation being planned is named after its prompt, at most 60 characters, cut at a word", () => {
  expect(draftTitle("  Quarterly sales review  ")).toBe("Quarterly sales review");
  expect(draftTitle("Our Q3 product roadmap for the leadership team: what shipped, priorities and risks")).toBe(
    "Our Q3 product roadmap for the leadership team: what…",
  );
});
