import { Extension, type Editor } from "@tiptap/core";
import type { Node as ProseMirrorNode } from "@tiptap/pm/model";
import { Plugin, PluginKey } from "@tiptap/pm/state";
import { Decoration, DecorationSet } from "@tiptap/pm/view";
import { PAGE_GAP_CLASS } from "../render/paginate";

/*
 * Page gaps (review 4, decision B): between pages the editor shows the end of one sheet (its unused space and footer),
 * a grey gap, and the top of the next sheet (its running head), like Word. They're decorations: the document and the
 * undo history never see them. Where they go comes from render/paginate.ts (D43), the same rules as the PDF.
 */
export const pageGapsKey = new PluginKey<DecorationSet>("pageGaps");
export const GAP_PX = 24;

export type GapSpec = {
  /** Document position of the block that starts the next page. */
  pos: number;
  /** The page that ends here. */
  page: number;
  /** Unused space at the bottom of that page, in px. */
  remainder: number;
  marginPx: number;
  footer: { left: string; right: string };
  header: { left: string; right: string } | null;
};

export const PageGaps = Extension.create({
  name: "pageGaps",
  addProseMirrorPlugins() {
    return [
      new Plugin({
        key: pageGapsKey,
        state: {
          init: () => DecorationSet.empty,
          apply: (tr, set) => {
            const next = tr.getMeta(pageGapsKey) as DecorationSet | undefined;
            return next ?? set.map(tr.mapping, tr.doc);
          },
        },
        props: { decorations: (state) => pageGapsKey.getState(state) },
      }),
    ];
  },
});

function row(className: string, top: number, marginPx: number, left: string, right: string): HTMLElement {
  const element = document.createElement("div");
  element.className = className;
  Object.assign(element.style, { top: `${top}px`, left: `${marginPx}px`, right: `${marginPx}px` });
  const start = document.createElement("span");
  start.textContent = left;
  const end = document.createElement("span");
  end.textContent = right;
  element.append(start, end);
  return element;
}

function gapElement(spec: GapSpec): HTMLElement {
  const { remainder, marginPx } = spec;
  const element = document.createElement("div");
  element.className = PAGE_GAP_CLASS;
  element.contentEditable = "false";
  element.setAttribute("aria-hidden", "true");
  element.dataset.pageEnds = String(spec.page);
  Object.assign(element.style, { height: `${remainder + 2 * marginPx + GAP_PX}px`, marginLeft: `-${marginPx}px`, marginRight: `-${marginPx}px` });
  element.append(row("doc-page-gap-row", remainder + marginPx / 2 - 6, marginPx, spec.footer.left, spec.footer.right));
  const band = document.createElement("div");
  band.className = "doc-page-gap-band";
  Object.assign(band.style, { top: `${remainder + marginPx}px`, height: `${GAP_PX}px` });
  const label = document.createElement("span");
  label.textContent = `Page ${spec.page + 1}`;
  band.append(label);
  element.append(band);
  if (spec.header) element.append(row("doc-page-gap-row", remainder + marginPx + GAP_PX + marginPx / 2 - 6, marginPx, spec.header.left, spec.header.right));
  return element;
}

/** Replaces the gaps (a transaction outside the undo history; it doesn't change the document). */
export function setPageGaps(editor: Editor, specs: GapSpec[]) {
  const doc: ProseMirrorNode = editor.state.doc;
  const decorations = specs.map((spec) =>
    Decoration.widget(spec.pos, () => gapElement(spec), { side: -1, ignoreSelection: true, key: `gap:${JSON.stringify(spec)}` }),
  );
  editor.view.dispatch(editor.state.tr.setMeta(pageGapsKey, DecorationSet.create(doc, decorations)).setMeta("addToHistory", false));
}
