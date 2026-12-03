import { readFileSync } from "node:fs";
import { generateJSON } from "@tiptap/html";
import type { JSONContent } from "@tiptap/core";
import { describe, expect, test, vi } from "vitest";
import { documentExtensions } from "../../extensions";
import { checkContent } from "../../schema";
import { paginate } from "../../render/paginate";
import { pageGeometry } from "../page-layout";
import { normalisePastedHtml, safeNormalisePastedHtml } from "../paste-normalise";

/*
 * Clipboard samples made for the tests (review 2: we create our own samples), in the formats Word and Google Docs
 * put on the clipboard: Word's paragraph-based lists with "mso-list", a footnote and a temp-file image; Google Docs'
 * bold wrapper, per-span fonts and flat nested lists.
 */
const fixture = (name: string) => readFileSync(`features/documents/editor/__tests__/fixtures/${name}`, "utf8");
const extensions = documentExtensions();
const parse = (html: string) => generateJSON(html, extensions) as JSONContent;

function tally(json: JSONContent) {
  const nodes: Record<string, number> = {};
  const marks: Record<string, number> = {};
  const walk = (node: JSONContent) => {
    nodes[node.type!] = (nodes[node.type!] ?? 0) + 1;
    for (const mark of node.marks ?? []) marks[mark.type === "textStyle" ? `textStyle:${Object.keys(mark.attrs ?? {}).filter((key) => mark.attrs?.[key]).join("+")}` : mark.type] = 1 + (marks[mark.type] ?? 0);
    node.content?.forEach(walk);
  };
  walk(json);
  return { nodes, marks };
}

describe("paste normaliser (D40)", () => {
  test("Word: real nested and numbered lists, no stray markers, no font noise; footnote and temp image reported", () => {
    const { html, report } = normalisePastedHtml(fixture("word-clipboard.html"));
    const json = parse(html);
    const { nodes, marks } = tally(json);
    expect(report).toMatchObject({ source: "word", dropped: [expect.stringMatching(/footnote/), expect.stringMatching(/temporary file/)] });
    expect(nodes).toMatchObject({ heading: 2, bulletList: 2, orderedList: 1, listItem: 5, table: 1 });
    expect(Object.keys(marks).filter((key) => key.includes("fontFamily") || key.includes("fontSize"))).toEqual([]);
    expect(marks).toMatchObject({ bold: expect.any(Number), highlight: 1, subscript: 1, link: 1 });
    expect(JSON.stringify(json)).not.toMatch(/"text":"[·o]\s/);
    expect(checkContent(json).ok).toBe(true);
  });

  test("Google Docs: the bold wrapper isn't bold, nesting comes back, highlight and superscript kept, web image reported", () => {
    const { html, report } = normalisePastedHtml(fixture("gdocs-clipboard.html"));
    const json = parse(html);
    const { nodes, marks } = tally(json);
    expect(report?.source).toBe("google-docs");
    expect(report?.dropped).toEqual([expect.stringMatching(/from the web/)]);
    expect(nodes).toMatchObject({ heading: 2, bulletList: 2, orderedList: 1, listItem: 5, table: 1 });
    expect(nodes.image).toBeUndefined();
    expect(marks.bold).toBe(3);
    expect(marks).toMatchObject({ highlight: 1, superscript: 1, underline: expect.any(Number), italic: 1 });
    expect(Object.keys(marks).some((key) => key === "textStyle:")).toBe(false);
    expect(checkContent(json).ok).toBe(true);
  });

  test("falls back to the raw paste if cleaning up fails", () => {
    const spy = vi.spyOn(DOMParser.prototype, "parseFromString").mockImplementation(() => {
      throw new Error("boom");
    });
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    expect(safeNormalisePastedHtml("<p>keep me</p>")).toEqual({ html: "<p>keep me</p>", report: null });
    spy.mockRestore();
  });
});

describe("pagination (D43: one algorithm for the editor and the PDF)", () => {
  const page = 100;
  const b = (top: number, height: number, kind: "block" | "heading" | "pageBreak" = "block") => ({ top, height, kind });
  test("fills a page; a manual break starts the next one", () => {
    expect(paginate([b(0, 60), b(60, 30)], page)).toMatchObject({ starts: [], pages: 1 });
    expect(paginate([b(0, 20), b(20, 0, "pageBreak"), b(20, 20)], page)).toMatchObject({ starts: [2], pages: 2 });
  });
  test("several page breaks in a row each start a page (e2e finding: every other one was skipped)", () => {
    const breaks = Array.from({ length: 5 }, () => b(20, 0, "pageBreak"));
    expect(paginate([b(0, 20), ...breaks, b(20, 10)], page)).toMatchObject({ starts: [2, 3, 4, 5, 6], pages: 6 });
  });
  test("a block that doesn't fit moves to the next page whole", () => {
    expect(paginate([b(0, 70), b(70, 50)], page)).toMatchObject({ starts: [1], splits: [], pages: 2, lastPageUsed: 50 });
  });
  test("a heading at the bottom of a page goes with the block after it", () => {
    expect(paginate([b(0, 80), b(80, 10, "heading"), b(90, 50)], page)).toMatchObject({ starts: [1], pages: 2 });
  });
  test("only a block taller than a page is split, at the page height", () => {
    expect(paginate([b(0, 250)], page)).toMatchObject({ starts: [], splits: [100, 200], pages: 3 });
    expect(paginate([b(0, 30), b(30, 150)], page)).toMatchObject({ starts: [], splits: [100], pages: 2 });
  });
});

describe("page geometry", () => {
  test("A4 is the default geometry; landscape swaps the sides", () => {
    expect(pageGeometry({ pageSize: "A4", orientation: "portrait", margins: "normal" })).toMatchObject({ widthMm: 210, heightMm: 297, marginMm: 25.4 });
    expect(pageGeometry({ pageSize: "Letter", orientation: "landscape", margins: "narrow" })).toMatchObject({ widthMm: 279.4, heightMm: 215.9, marginMm: 12.7 });
  });
});
