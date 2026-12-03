import type { JSONContent } from "@tiptap/core";
import { DOCUMENT_LIMITS } from "../limits";
import type { DocumentStats } from "../types";

/*
 * Listing and limit data, derived by the SERVER from a validated document on every save (never taken from the
 * browser): search text, excerpt, word count, counts, the images it uses, the thumbnail's first blocks, and the
 * page-limit estimate (D42).
 */

const PREVIEW_BYTES = 6000;
/** D42: a generous number of characters per page, so the estimate stays at or below the real page count. */
const CHARS_PER_PAGE = 4500;

export type Derived = {
  plainText: string;
  excerpt: string;
  wordCount: number;
  stats: DocumentStats;
  assetIds: string[];
  preview: JSONContent[];
  /** A lower bound on the page count (D42); the editor measures the real one. */
  minimumPages: number;
};


export function deriveDocument(content: JSONContent): Derived {
  const blocks: string[] = [];
  const assetIds = new Set<string>();
  const stats: DocumentStats = { images: 0, charts: 0, tables: 0 };
  let excerpt = "";
  let pageBreaks = 0;
  let tableRows = 0;
  let figures = 0;

  const textOf = (node: JSONContent): string => (node.text ?? "") + (node.content ?? []).map(textOf).join(node.type === "paragraph" || node.type === "heading" ? "" : " ");
  const walk = (node: JSONContent) => {
    switch (node.type) {
      case "image":
        stats.images += 1;
        figures += 1;
        if (typeof node.attrs?.assetId === "string") assetIds.add(node.attrs.assetId);
        if (node.attrs?.caption) blocks.push(String(node.attrs.caption));
        return;
      case "chart":
        stats.charts += 1;
        figures += 1;
        blocks.push([node.attrs?.title, node.attrs?.caption, ...(node.attrs?.categories ?? [])].filter(Boolean).join(" "));
        return;
      case "table":
        stats.tables += 1;
        tableRows += node.content?.length ?? 0;
        break;
      case "pageBreak":
        pageBreaks += 1;
        return;
    }
    if (node.type === "paragraph" || node.type === "heading") {
      const value = textOf(node).trim();
      if (value) {
        blocks.push(value);
        if (!excerpt && node.type === "paragraph" && !node.attrs?.variant) excerpt = value;
      }
      return;
    }
    node.content?.forEach(walk);
  };
  walk(content);

  const plainText = blocks.join("\n").slice(0, 400_000);
  const segmenter = new Intl.Segmenter(undefined, { granularity: "word" });
  let wordCount = 0;
  for (const segment of segmenter.segment(plainText)) if (segment.isWordLike) wordCount += 1;

  const preview: JSONContent[] = [];
  let size = 0;
  for (const block of content.content ?? []) {
    size += JSON.stringify(block).length;
    if (size > PREVIEW_BYTES && preview.length > 0) break;
    preview.push(block);
  }

  const minimumPages = Math.max(pageBreaks + 1, Math.ceil(plainText.length / CHARS_PER_PAGE + figures * 0.15 + tableRows / 60));
  return { plainText, excerpt: excerpt.slice(0, 300), wordCount, stats, assetIds: [...assetIds], preview, minimumPages };
}

export function exceedsPageLimit(derived: Pick<Derived, "minimumPages">): boolean {
  return derived.minimumPages > DOCUMENT_LIMITS.pages;
}
