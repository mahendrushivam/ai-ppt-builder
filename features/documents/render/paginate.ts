/*
 * One pagination for the editor and the PDF (D43). Blocks are measured in "flow" coordinates: the editor subtracts
 * its page-gap widgets, the print page has none, and in both a block that starts a page has no top margin. So both
 * measure the same positions, and this function decides the same pages:
 * - a manual page break ends the page;
 * - a block that doesn't fit moves to the next page whole (like Word's "keep lines together"), and a heading just
 *   before it goes with it;
 * - only a block taller than a page is split, at the page height.
 * The editor draws a gap before each page-starting block; the print page sets `break-before: page` on it.
 */
export type FlowBlock = { top: number; height: number; kind: "pageBreak" | "heading" | "block" };
export type Pagination = {
  /** Index of the block that starts each page after the first. */
  starts: number[];
  /** Flow positions where a block taller than a page is split (no gap can go there). */
  splits: number[];
  pages: number;
  /** Flow height used on the last page, to fill it to a full page. */
  lastPageUsed: number;
};

export function paginate(blocks: FlowBlock[], pageHeight: number): Pagination {
  const starts: number[] = [];
  const splits: number[] = [];
  let pageStart = blocks[0]?.top ?? 0;
  let bottom = pageStart;
  blocks.forEach((block, index) => {
    bottom = Math.max(bottom, block.top + block.height);
    // A manual break always ends its page, even one that starts a page (several breaks in a row = blank pages).
    if (block.kind === "pageBreak") {
      if (index + 1 < blocks.length) {
        starts.push(index + 1);
        pageStart = blocks[index + 1].top;
      }
      return;
    }
    if (starts.includes(index)) return;
    const end = block.top + block.height;
    if (end - pageStart <= pageHeight) return;
    if (block.height <= pageHeight && block.top > pageStart) {
      // Move it whole; a heading right before it goes too, if both fit on the new page.
      const previous = blocks[index - 1];
      const withHeading = previous?.kind === "heading" && previous.top > pageStart && !starts.includes(index - 1) && end - previous.top <= pageHeight;
      const start = withHeading ? index - 1 : index;
      starts.push(start);
      pageStart = blocks[start].top;
      return;
    }
    // Taller than a page (or already at the top of one): split at the page height.
    let cut = pageStart + pageHeight;
    while (end > cut) {
      splits.push(cut);
      pageStart = cut;
      cut += pageHeight;
    }
  });
  return { starts, splits, pages: 1 + starts.length + splits.length, lastPageUsed: Math.max(0, bottom - pageStart) };
}

/** Marks what to skip when measuring (the editor's page-gap widgets). */
export const PAGE_GAP_CLASS = "doc-page-gap";

/**
 * Measures the top-level blocks of `root` in flow coordinates: the heights of page-gap widgets above a block are
 * subtracted, so the result doesn't depend on where gaps are drawn. Returns the elements too, for placing markers.
 *
 * Fractional CSS pixels from getBoundingClientRect, not offsetTop/offsetHeight: those are rounded to whole pixels,
 * and since the rounding depends on where the gaps are, a block that fits its page by under a pixel could fit with one
 * arrangement of gaps and not with the next. Firefox then alternated between 3 and 4 pages (M7 cross-browser finding).
 * Rectangles include the editor's zoom, so they're divided by the root's scale (its drawn height over its CSS height).
 */
export function measureFlow(root: HTMLElement): { blocks: FlowBlock[]; elements: HTMLElement[] } {
  const blocks: FlowBlock[] = [];
  const elements: HTMLElement[] = [];
  const rootRect = root.getBoundingClientRect();
  const cssHeight = Number.parseFloat(getComputedStyle(root).height);
  const scale = rootRect.height > 0 && cssHeight > 0 ? rootRect.height / cssHeight : 1;
  let gaps = 0;
  for (const child of root.children) {
    const element = child as HTMLElement;
    const rect = element.getBoundingClientRect();
    if (element.classList.contains(PAGE_GAP_CLASS)) {
      gaps += rect.height / scale;
      continue;
    }
    // ProseMirror's own widgets (the gap cursor) aren't blocks.
    if (element.classList.contains("ProseMirror-gapcursor") || element.classList.contains("ProseMirror-widget")) continue;
    const kind = element.classList.contains("doc-page-break") || element.querySelector(":scope > .doc-page-break") ? "pageBreak" : /^H[1-3]$/.test(element.tagName) ? "heading" : "block";
    blocks.push({ top: (rect.top - rootRect.top) / scale - gaps, height: rect.height / scale, kind });
    elements.push(element);
  }
  return { blocks, elements };
}

export const sameStarts = (a: number[], b: number[]) => a.length === b.length && a.every((value, index) => value === b[index]);
