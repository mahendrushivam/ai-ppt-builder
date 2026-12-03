import { Editor, type JSONContent } from "@tiptap/core";
import { afterEach, describe, expect, test } from "vitest";
import { documentExtensions } from "../extensions";

let editor: Editor;
afterEach(() => editor?.destroy());
const make = (html: string) => (editor = new Editor({ extensions: documentExtensions(), content: html }));
const types = () =>
  ((editor.getJSON() as JSONContent).content ?? []).map((node: JSONContent) => `${node.type}${node.type === "paragraph" ? `:${(node.content ?? []).map((child: JSONContent) => child.text).join("")}` : ""}`);

describe("page break (like Word)", () => {
  test("splits the paragraph at the cursor and continues after the break", () => {
    make("<p>abcd</p>");
    editor.commands.setTextSelection(3);
    editor.commands.setPageBreak();
    editor.commands.insertContent("X");
    expect(types()).toEqual(["paragraph:ab", "pageBreak", "paragraph:Xcd"]);
  });

  test("several breaks in a row add several pages, not replace each other", () => {
    make("<p>a</p>");
    editor.commands.setTextSelection(2);
    editor.commands.setPageBreak();
    editor.commands.setPageBreak();
    editor.commands.setPageBreak();
    expect(types().filter((type) => type === "pageBreak")).toHaveLength(3);
  });

  test("on a selected break, adds another after it", () => {
    make('<p>a</p><div data-page-break></div><p>b</p>');
    editor.commands.setNodeSelection(3);
    editor.commands.setPageBreak();
    expect(types()).toEqual(["paragraph:a", "pageBreak", "pageBreak", "paragraph:b"]);
  });
});

describe("inserting next to a selected figure (e2e finding)", () => {
  test("a chart inserted while an image is selected goes after it, not in its place", () => {
    make('<p>a</p>');
    editor.commands.insertContent({ type: "image", attrs: { assetId: "asset_abcdefabcdef0123", alt: "x", width: 75, align: "center", caption: "", decorative: false } });
    let imagePos = -1;
    editor.state.doc.descendants((node, pos) => {
      if (node.type.name === "image") imagePos = pos;
    });
    editor.commands.setNodeSelection(imagePos);
    editor.commands.insertChart({ chartType: "bar", categories: ["A"], series: [{ name: "S", values: [1] }] });
    const kinds = ((editor.getJSON() as JSONContent).content ?? []).map((node: JSONContent) => node.type);
    expect(kinds.filter((kind) => kind === "image")).toHaveLength(1);
    expect(kinds.indexOf("chart")).toBe(kinds.indexOf("image") + 1);
  });
});
