import { type Editor, Extension, type Extensions, type JSONContent, Mark, Node } from "@tiptap/core";
import { NodeSelection, TextSelection } from "@tiptap/pm/state";
import { Highlight } from "@tiptap/extension-highlight";
import { TaskItem, TaskList } from "@tiptap/extension-list";
import { TableKit } from "@tiptap/extension-table";
import { TextAlign } from "@tiptap/extension-text-align";
import { TextStyleKit } from "@tiptap/extension-text-style";
import { StarterKit } from "@tiptap/starter-kit";
import { DOCUMENT_LIMITS } from "./limits";

/*
 * The document schema as a TipTap extension list (D29, D30). The editor, the server's validation and the static
 * renderer all use this list, so nothing can be stored that the editor couldn't have made. No React here: the editor
 * adds node views on top (editor/node-views.tsx).
 */

/** Links may only point at web pages or e-mail addresses (plan §9). */
export const ALLOWED_LINK = /^(https?:\/\/|mailto:)/i;
export const ASSET_ID_PATTERN = /^asset_[a-z0-9]{16}$/;

/** Fonts are stored as CSS variables: the self-hosted fonts have generated family names (M0 F3). */
export const FONT_FAMILIES = [
  { value: "var(--doc-font-sans)", label: "Sans (Geist)" },
  { value: "var(--doc-font-serif)", label: "Serif (Noto Serif)" },
  { value: "var(--doc-font-mono)", label: "Mono (Geist Mono)" },
] as const;
export const FONT_SIZES = [8, 9, 10, 11, 12, 14, 16, 18, 20, 24, 28, 32, 36, 48, 60, 72] as const;
export const LINE_SPACINGS = [1, 1.15, 1.5, 2] as const;
export const FIGURE_WIDTHS = [25, 50, 75, 100] as const;
export const FIGURE_ALIGNS = ["left", "center", "right"] as const;
export const TEXT_ALIGNS = ["left", "center", "right", "justify"] as const;
export const PARAGRAPH_VARIANTS = ["title", "subtitle", "caption"] as const;

declare module "@tiptap/core" {
  interface Commands<ReturnType> {
    pageBreak: { setPageBreak: () => ReturnType };
    chart: { insertChart: (attrs: Record<string, unknown>) => ReturnType };
    docImage: { insertImage: (attrs: { assetId: string; alt?: string; caption?: string; width?: number }) => ReturnType };
    paragraphFormat: {
      setLineSpacing: (value: number | null) => ReturnType;
      indent: () => ReturnType;
      outdent: () => ReturnType;
      setParagraphVariant: (variant: (typeof PARAGRAPH_VARIANTS)[number] | null) => ReturnType;
    };
  }
}

/**
 * Inserts blocks at the cursor, or AFTER a selected block (a selected figure or break is never replaced by an insert:
 * an e2e finding, where inserting a chart right after an image replaced the image).
 */
export function insertBlocks(editor: Editor, content: JSONContent | JSONContent[]): boolean {
  const selection = editor.state.selection;
  return selection instanceof NodeSelection ? editor.chain().focus().insertContentAt(selection.to, content).run() : editor.chain().focus().insertContent(content).run();
}

export const PageBreak = Node.create({
  name: "pageBreak",
  // Above StarterKit's hard break, which also binds Mod-Enter (M3 finding).
  priority: 1000,
  group: "block",
  atom: true,
  selectable: true,
  parseHTML: () => [{ tag: "div[data-page-break]" }],
  renderHTML: () => ["div", { "data-page-break": "", class: "doc-page-break" }],
  addCommands() {
    return {
      /** Like Word: splits the paragraph at the cursor, puts the break between, and continues on the next page. */
      setPageBreak:
        () =>
        ({ tr, state, dispatch }) => {
          const pageBreak = state.schema.nodes[this.name];
          const selection = tr.selection;
          if (!dispatch) return true;
          if (selection instanceof NodeSelection) {
            const after = selection.to + 1;
            tr.insert(selection.to, pageBreak.create());
            if (!tr.doc.nodeAt(after)?.isTextblock) tr.insert(after, state.schema.nodes.paragraph.create());
            tr.setSelection(TextSelection.create(tr.doc, after + 1));
          } else {
            const { $from } = selection;
            if (!$from.parent.isTextblock) return false;
            if ($from.parent.content.size === 0) {
              const before = $from.before();
              tr.insert(before, pageBreak.create());
              tr.setSelection(TextSelection.create(tr.doc, before + 2));
            } else {
              tr.deleteSelection();
              const at = tr.selection.from;
              tr.split(at);
              tr.insert(at + 1, pageBreak.create());
              tr.setSelection(TextSelection.create(tr.doc, at + 3));
            }
          }
          tr.scrollIntoView();
          return true;
        },
    };
  },
  addKeyboardShortcuts() {
    return { "Mod-Enter": () => this.editor.commands.setPageBreak() };
  },
});

const figureAttributes = {
  width: { default: 100, parseHTML: (element: HTMLElement) => Number(element.getAttribute("data-width")) || 100 },
  align: { default: "center", parseHTML: (element: HTMLElement) => element.getAttribute("data-align") ?? "center" },
  caption: { default: "", parseHTML: (element: HTMLElement) => element.querySelector("figcaption")?.textContent ?? "" },
};

/** A chart: the same data and rules as slide charts (chartFields / chartShapeIssues). */
export const Chart = Node.create({
  name: "chart",
  group: "block",
  atom: true,
  draggable: true,
  selectable: true,
  addAttributes() {
    const json = (name: string, fallback: unknown) => ({
      default: fallback,
      parseHTML: (element: HTMLElement) => {
        try {
          return JSON.parse(element.getAttribute("data-chart") ?? "{}")[name] ?? fallback;
        } catch {
          return fallback;
        }
      },
    });
    return {
      chartType: json("chartType", "bar"),
      categories: json("categories", []),
      series: json("series", []),
      title: json("title", ""),
      ...figureAttributes,
    };
  },
  parseHTML: () => [{ tag: "figure[data-chart]" }],
  renderHTML: ({ node }) => [
    "figure",
    { "data-chart": JSON.stringify({ chartType: node.attrs.chartType, categories: node.attrs.categories, series: node.attrs.series, title: node.attrs.title }), "data-width": node.attrs.width, "data-align": node.attrs.align, class: "doc-chart" },
    ["figcaption", {}, node.attrs.caption ?? ""],
  ],
  addCommands() {
    return {
      insertChart:
        (attrs) =>
        ({ state, commands }) =>
          state.selection instanceof NodeSelection ? commands.insertContentAt(state.selection.to, { type: this.name, attrs }) : commands.insertContent({ type: this.name, attrs }),
    };
  },
});

/** An image is a reference to an asset in the user's account (D31): no `src`, so no inline data or remote URLs. */
export const DocImage = Node.create({
  name: "image",
  group: "block",
  atom: true,
  draggable: true,
  selectable: true,
  addAttributes() {
    return {
      assetId: { default: null, parseHTML: (element) => element.querySelector("img")?.getAttribute("data-asset-id") ?? null },
      alt: { default: "", parseHTML: (element) => element.querySelector("img")?.getAttribute("alt") ?? "" },
      decorative: { default: false, parseHTML: (element) => element.querySelector("img")?.getAttribute("alt") === "" },
      ...figureAttributes,
      width: { default: 75, parseHTML: (element) => Number(element.getAttribute("data-width")) || 75 },
    };
  },
  parseHTML: () => [{ tag: "figure[data-image]" }],
  renderHTML: ({ node }) => [
    "figure",
    { "data-image": "", "data-width": node.attrs.width, "data-align": node.attrs.align, class: "doc-image" },
    ["img", { src: node.attrs.assetId ? `/api/assets/${node.attrs.assetId}` : "", alt: node.attrs.alt, "data-asset-id": node.attrs.assetId ?? "" }],
    ["figcaption", {}, node.attrs.caption ?? ""],
  ],
  addCommands() {
    return { insertImage: (attrs) => ({ commands }) => commands.insertContent({ type: this.name, attrs }) };
  },
});

/** Paragraph formatting kept on the block: style variant, line spacing and indent (TipTap's LineHeight is inline only). */
export const ParagraphFormat = Extension.create({
  name: "paragraphFormat",
  addGlobalAttributes: () => [
    {
      types: ["paragraph"],
      attributes: {
        variant: {
          default: null,
          parseHTML: (element) => element.getAttribute("data-variant"),
          renderHTML: (attributes) => (attributes.variant ? { "data-variant": attributes.variant } : {}),
        },
      },
    },
    {
      types: ["paragraph", "heading"],
      attributes: {
        lineSpacing: {
          default: null,
          parseHTML: (element) => (element.style.lineHeight && LINE_SPACINGS.includes(Number(element.style.lineHeight) as never) ? Number(element.style.lineHeight) : null),
          renderHTML: (attributes) => (attributes.lineSpacing ? { style: `line-height: ${attributes.lineSpacing}` } : {}),
        },
        indent: {
          default: 0,
          parseHTML: (element) => Number(element.getAttribute("data-indent")) || 0,
          renderHTML: (attributes) => (attributes.indent ? { "data-indent": attributes.indent, style: `margin-left: ${attributes.indent * 12}mm` } : {}),
        },
      },
    },
  ],
  addCommands() {
    const blocks = ["paragraph", "heading"];
    return {
      setLineSpacing:
        (value) =>
        ({ commands }) =>
          blocks.map((type) => commands.updateAttributes(type, { lineSpacing: value })).some(Boolean),
      indent:
        () =>
        ({ editor, commands }) => {
          if (editor.isActive("listItem")) return commands.sinkListItem("listItem");
          if (editor.isActive("taskItem")) return commands.sinkListItem("taskItem");
          const current = Number(editor.getAttributes(editor.isActive("heading") ? "heading" : "paragraph").indent ?? 0);
          return blocks.map((type) => commands.updateAttributes(type, { indent: Math.min(DOCUMENT_LIMITS.indent, current + 1) })).some(Boolean);
        },
      outdent:
        () =>
        ({ editor, commands }) => {
          if (editor.isActive("listItem")) return commands.liftListItem("listItem");
          if (editor.isActive("taskItem")) return commands.liftListItem("taskItem");
          const current = Number(editor.getAttributes(editor.isActive("heading") ? "heading" : "paragraph").indent ?? 0);
          return blocks.map((type) => commands.updateAttributes(type, { indent: Math.max(0, current - 1) })).some(Boolean);
        },
      setParagraphVariant:
        (variant) =>
        ({ chain }) =>
          chain().setParagraph().updateAttributes("paragraph", { variant }).run(),
    };
  },
});

/** Our own marks: the published TipTap packages stopped at 3.31.3 (M0 F5). */
export const Subscript = Mark.create({
  name: "subscript",
  excludes: "superscript",
  parseHTML: () => [{ tag: "sub" }],
  renderHTML: () => ["sub", 0],
  addKeyboardShortcuts() {
    return { "Mod-,": () => this.editor.commands.toggleMark(this.name) };
  },
});
export const Superscript = Mark.create({
  name: "superscript",
  excludes: "subscript",
  parseHTML: () => [{ tag: "sup" }],
  renderHTML: () => ["sup", 0],
  addKeyboardShortcuts() {
    return { "Mod-.": () => this.editor.commands.toggleMark(this.name) };
  },
});

export function documentExtensions(): Extensions {
  return [
    StarterKit.configure({
      heading: { levels: [1, 2, 3] },
      code: false,
      codeBlock: false,
      link: { openOnClick: false, autolink: true, defaultProtocol: "https", isAllowedUri: (url) => ALLOWED_LINK.test(url) },
    }),
    TextStyleKit.configure({ backgroundColor: false, lineHeight: false }),
    Highlight.configure({ multicolor: true }),
    TextAlign.configure({ types: ["heading", "paragraph"], alignments: [...TEXT_ALIGNS] }),
    TaskList,
    TaskItem.configure({ nested: true }),
    TableKit.configure({ table: { resizable: true, cellMinWidth: 40 } }),
    ParagraphFormat,
    Subscript,
    Superscript,
    PageBreak,
    Chart,
    DocImage,
  ];
}
