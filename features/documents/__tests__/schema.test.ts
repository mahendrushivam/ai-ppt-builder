import type { JSONContent } from "@tiptap/core";
import { describe, expect, test } from "vitest";
import { checkContent, parseDocument } from "../schema";
import { newDocument } from "../utils/create";
import { deriveDocument, exceedsPageLimit } from "../utils/derive";

const doc = (...content: JSONContent[]): JSONContent => ({ type: "doc", content });
const p = (text: string, marks?: JSONContent["marks"]): JSONContent => ({ type: "paragraph", content: [{ type: "text", text, ...(marks ? { marks } : {}) }] });
const chart = (attrs: Record<string, unknown>): JSONContent => ({ type: "chart", attrs: { chartType: "bar", categories: ["A", "B"], series: [{ name: "S", values: [1, 2] }], width: 100, align: "center", caption: "", title: "", ...attrs } });
const issuesOf = (content: JSONContent) => {
  const result = checkContent(content);
  return result.ok ? [] : result.issues;
};

describe("document content validation", () => {
  test("accepts what the editor makes, and normalises it", () => {
    const result = checkContent(
      doc(
        { type: "heading", attrs: { level: 1 }, content: [{ type: "text", text: "Summary" }] },
        p("Bold", [{ type: "bold" }, { type: "textStyle", attrs: { color: "#c2410c", fontSize: "14pt", fontFamily: "var(--doc-font-serif)" } }]),
        { type: "bulletList", content: [{ type: "listItem", content: [p("One")] }] },
        { type: "pageBreak" },
        chart({}),
        { type: "image", attrs: { assetId: "asset_abcdefabcdef0123", alt: "A photo", width: 75, align: "center", caption: "", decorative: false } },
      ),
    );
    expect(result.ok).toBe(true);
    expect(result.ok && result.counts).toEqual({ images: 1, charts: 1, tables: 0 });
  });

  test("rejects unknown nodes and marks (the editor's own schema)", () => {
    expect(issuesOf(doc({ type: "video", attrs: {} }))[0]).toMatch(/content: /);
    expect(issuesOf(doc(p("x", [{ type: "script" }])))[0]).toMatch(/content: /);
  });

  test("rejects content in the wrong place", () => {
    expect(issuesOf(doc({ type: "listItem", content: [p("loose item")] })).length).toBe(1);
  });

  test("rejects links that aren't web or e-mail links", () => {
    for (const href of ["javascript:alert(1)", "data:text/html,x", "file:///etc/passwd", "vbscript:x"]) {
      expect(issuesOf(doc(p("x", [{ type: "link", attrs: { href } }])))).toEqual([expect.stringMatching(/links must start with/)]);
    }
    expect(issuesOf(doc(p("x", [{ type: "link", attrs: { href: "mailto:user@example.com" } }])))).toEqual([]);
  });

  test("rejects images that aren't an asset reference", () => {
    expect(issuesOf(doc({ type: "image", attrs: { assetId: "https://evil.example/x.png", width: 75, align: "center", decorative: false } }))).toEqual([
      expect.stringMatching(/assetId must be an image in your account/),
    ]);
  });

  test("charts follow the slide chart rules", () => {
    expect(issuesOf(doc(chart({ series: [{ name: "S", values: [1] }] })))[0]).toMatch(/has 1 values but there are 2 categories/);
    expect(issuesOf(doc(chart({ chartType: "pie", series: [{ name: "A", values: [1, 2] }, { name: "B", values: [3, 4] }] })))[0]).toMatch(/exactly one series/);
    expect(issuesOf(doc(chart({ chartType: "nope" })))[0]).toMatch(/chart data is invalid/);
  });

  test("rejects styles outside the allowlist", () => {
    expect(issuesOf(doc(p("x", [{ type: "textStyle", attrs: { fontFamily: "Comic Sans MS" } }])))).toEqual([expect.stringMatching(/fontFamily/)]);
    expect(issuesOf(doc(p("x", [{ type: "textStyle", attrs: { fontSize: "200pt" } }])))).toEqual([expect.stringMatching(/fontSize/)]);
    expect(issuesOf(doc(p("x", [{ type: "textStyle", attrs: { color: "red; background:url(x)" } }])))).toEqual([expect.stringMatching(/not a colour/)]);
  });

  test("limits the number of charts", () => {
    expect(issuesOf(doc(...Array.from({ length: 51 }, () => chart({}))))).toContain("A document can have at most 50 charts.");
  });

  test("the whole document: envelope and content", () => {
    const fresh = newDocument();
    expect(parseDocument(fresh).ok).toBe(true);
    expect(parseDocument({ ...fresh, id: "deck_abcdefabcdef" }).ok).toBe(false);
    expect(parseDocument({ ...fresh, title: " " }).ok).toBe(false);
    const parsed = parseDocument({ ...fresh, settings: undefined });
    expect(parsed.ok && parsed.doc.settings.pageSize).toBe("A4");
  });
});

describe("derived listing data", () => {
  test("text, excerpt, words (incl. Hindi), counts, assets and preview", () => {
    const derived = deriveDocument(
      doc(
        { type: "paragraph", attrs: { variant: "title" }, content: [{ type: "text", text: "Q3 review" }] },
        p("Revenue grew 12% quarter on quarter."),
        p("तीसरी तिमाही में राजस्व बढ़ा।"),
        { type: "image", attrs: { assetId: "asset_abcdefabcdef0123", caption: "Workshop" } },
        chart({ title: "Revenue" }),
      ),
    );
    expect(derived.excerpt).toBe("Revenue grew 12% quarter on quarter.");
    expect(derived.plainText).toContain("तीसरी");
    expect(derived.wordCount).toBe(2 + 6 + 5 + 1 + 3);
    expect(derived.stats).toEqual({ images: 1, charts: 1, tables: 0 });
    expect(derived.assetIds).toEqual(["asset_abcdefabcdef0123"]);
    expect(derived.preview).toHaveLength(5);
  });

  test("D42: the page estimate is a lower bound (page breaks count exactly; text generously)", () => {
    const breaks = doc(...Array.from({ length: 25 }, () => [p("x"), { type: "pageBreak" }]).flat());
    expect(deriveDocument(breaks).minimumPages).toBe(26);
    expect(exceedsPageLimit(deriveDocument(breaks))).toBe(true);
    // ~20 pages of dense text (4,000 chars each) stays under the limit.
    const text = doc(...Array.from({ length: 80 }, () => p("word ".repeat(200))));
    expect(exceedsPageLimit(deriveDocument(text))).toBe(false);
  });
});
