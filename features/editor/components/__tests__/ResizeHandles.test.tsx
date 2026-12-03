import { render, screen } from "@testing-library/react";
import { createRef, type RefObject } from "react";
import { afterEach, describe, expect, test, vi } from "vitest";
import type { Slide } from "@/features/deck/types";
import { createBlankSlide } from "@/features/deck/utils/create";
import { paragraph, twoColumnSlide } from "@/testing/fixtures";
import { ResizeHandles } from "../ResizeHandles";

/*
 * The handles are placed from measured geometry, which a ResizeObserver reports after the slide was drawn. jsdom has
 * no layout, so here the observer reports right away and every element has a fixed box.
 */

class ReportingResizeObserver {
  constructor(private readonly callback: ResizeObserverCallback) {}
  observe() {
    this.callback([], this as unknown as ResizeObserver);
  }
  unobserve() {}
  disconnect() {}
}

afterEach(() => vi.unstubAllGlobals());

/** A drawn slide: a section per column and an element per block, each with a box. */
function drawnSlide(slide: Slide): RefObject<HTMLDivElement | null> {
  const element = document.createElement("div");
  slide.columns.forEach((column, columnIndex) => {
    const section = document.createElement("section");
    section.dataset.columnId = column.id;
    section.getBoundingClientRect = () => new DOMRect(columnIndex * 420, 0, 400, 300);
    column.blocks.forEach((block, blockIndex) => {
      const blockElement = document.createElement("div");
      blockElement.dataset.editTarget = `block-${block.id}`;
      blockElement.getBoundingClientRect = () => new DOMRect(columnIndex * 420, blockIndex * 150, 400, 140);
      section.append(blockElement);
    });
    element.append(section);
  });
  const ref = createRef<HTMLDivElement | null>();
  ref.current = element;
  return ref;
}

function originRef(): RefObject<HTMLDivElement | null> {
  const ref = createRef<HTMLDivElement | null>();
  ref.current = document.createElement("div");
  ref.current.getBoundingClientRect = () => new DOMRect(0, 0, 840, 300);
  return ref;
}

const twoColumns = twoColumnSlide("slide_a", [paragraph("a1"), paragraph("a2")], [paragraph("b1"), paragraph("b2")]);

describe("ResizeHandles", () => {
  test("names each column's handles", () => {
    vi.stubGlobal("ResizeObserver", ReportingResizeObserver);
    render(<ResizeHandles slide={twoColumns} slideRef={drawnSlide(twoColumns)} originRef={originRef()} onPreview={() => {}} onResize={() => true} />);

    expect(screen.getByRole("separator", { name: "Heights of blocks 1 and 2 in the left column" })).toBeInTheDocument();
    expect(screen.getByRole("separator", { name: "Heights of blocks 1 and 2 in the right column" })).toBeInTheDocument();
  });

  test("doesn't crash when the AI changes the slide to a layout without columns before it is measured again", () => {
    vi.stubGlobal("ResizeObserver", ReportingResizeObserver);
    const slideRef = drawnSlide(twoColumns);
    const origin = originRef();
    const { rerender } = render(<ResizeHandles slide={twoColumns} slideRef={slideRef} originRef={origin} onPreview={() => {}} onResize={() => true} />);

    // e.g. change_layout to "title": same slide, no columns. The geometry from the old slide is still in state.
    const titleSlide: Slide = { ...createBlankSlide("title"), id: "slide_a", columns: [] };
    rerender(<ResizeHandles slide={titleSlide} slideRef={slideRef} originRef={origin} onPreview={() => {}} onResize={() => true} />);

    expect(screen.queryAllByRole("separator")).toEqual([]);
  });

  test("drops the handles of a column that no longer exists, and names the remaining one correctly", () => {
    vi.stubGlobal("ResizeObserver", ReportingResizeObserver);
    const slideRef = drawnSlide(twoColumns);
    const origin = originRef();
    const { rerender } = render(<ResizeHandles slide={twoColumns} slideRef={slideRef} originRef={origin} onPreview={() => {}} onResize={() => true} />);

    // e.g. change_layout to "content": one column left, with new content.
    const oneColumn: Slide = { ...twoColumns, layout: "content", columns: [twoColumns.columns[1]] };
    rerender(<ResizeHandles slide={oneColumn} slideRef={slideRef} originRef={origin} onPreview={() => {}} onResize={() => true} />);

    expect(screen.queryByRole("separator", { name: /left column/ })).toBeNull();
    expect(screen.queryByRole("separator", { name: /right column/ })).toBeNull();
    expect(screen.getByRole("separator", { name: "Heights of blocks 1 and 2 in the column" })).toBeInTheDocument();
  });
});
