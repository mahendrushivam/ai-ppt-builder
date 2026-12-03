"use client";

import type { JSONContent } from "@tiptap/core";
import { renderToReactElement } from "@tiptap/static-renderer/pm/react";
import { type ReactNode, useMemo } from "react";
import { documentExtensions } from "../extensions";
import { ChartFigure, type ChartNodeAttrs, ImageFigure, type ImageNodeAttrs } from "./figures";

const EXTENSIONS = documentExtensions();

/**
 * The static renderer (11 §5): document JSON → React with the editor's extensions, so thumbnails (and later the print
 * route) look like the editor. Charts and images use the same components as the editor's node views.
 */
export function DocumentContent({ content, assetSrc, plainLinks = false }: { content: JSONContent; assetSrc?: (assetId: string) => string; plainLinks?: boolean }) {
  return useMemo(
    () =>
      renderToReactElement({
        content,
        extensions: EXTENSIONS,
        options: {
          // Thumbnails sit inside a link to the document: a link in the text there would be a link inside a link, which
          // HTML doesn't allow and keyboard users could still reach (M7 finding, axe in Firefox).
          ...(plainLinks ? { markMapping: { link: ({ children }: { children?: ReactNode }) => <span className="doc-link">{children}</span> } } : {}),
          nodeMapping: {
            chart: ({ node }) => <ChartFigure attrs={node.attrs as ChartNodeAttrs} />,
            image: ({ node }) => <ImageFigure attrs={node.attrs as ImageNodeAttrs} src={assetSrc} loading={assetSrc ? "eager" : "lazy"} />,
          },
        },
      }),
    [content, assetSrc, plainLinks],
  );
}
