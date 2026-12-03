"use client";

import type { Extensions } from "@tiptap/core";
import { Placeholder } from "@tiptap/extensions";
import { NodeViewWrapper, ReactNodeViewRenderer, type ReactNodeViewProps } from "@tiptap/react";
import { Chart, DocImage, documentExtensions } from "../extensions";
import { ChartFigure, type ChartNodeAttrs, ImageFigure, type ImageNodeAttrs } from "../render/figures";
import { PageGaps } from "./page-gaps";

/** Charts and images in the editor: the same figures as the static renderer, selectable as one block. */
function ChartView({ node, selected }: ReactNodeViewProps) {
  return (
    <NodeViewWrapper data-node-view-wrapper="" className={selected ? "ProseMirror-selectednode" : ""} contentEditable={false} data-drag-handle="">
      <ChartFigure attrs={node.attrs as ChartNodeAttrs} />
    </NodeViewWrapper>
  );
}

function ImageView({ node, selected }: ReactNodeViewProps) {
  return (
    <NodeViewWrapper data-node-view-wrapper="" className={selected ? "ProseMirror-selectednode" : ""} contentEditable={false} data-drag-handle="">
      <ImageFigure attrs={node.attrs as ImageNodeAttrs} />
    </NodeViewWrapper>
  );
}

/** The document schema plus the editor's own pieces: node views and the empty-document placeholder. */
export function editorExtensions(): Extensions {
  return [
    ...documentExtensions().filter((extension) => extension.name !== "chart" && extension.name !== "image"),
    Chart.extend({ addNodeView: () => ReactNodeViewRenderer(ChartView) }),
    DocImage.extend({ addNodeView: () => ReactNodeViewRenderer(ImageView) }),
    Placeholder.configure({ placeholder: "Start writing, or paste from Word or Google Docs…" }),
    PageGaps,
  ];
}
