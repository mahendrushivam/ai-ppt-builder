"use client";

import { useCallback, useEffect, useRef } from "react";
import { pageGeometry } from "../editor/page-layout";
import type { Doc } from "../types";
import { DocumentContent } from "./DocumentContent";
import { pageCss } from "./page-css";
import { measureFlow, paginate, sameStarts } from "./paginate";

declare global {
  interface Window {
    __printReady?: boolean;
    __printPages?: number;
  }
}

/**
 * A document laid out for print (the PDF worker's page and the browser's Print…). Same renderer and stylesheet as the
 * editor, laid out at the page's content width (M0 F2). Once fonts, charts and images are ready it runs the editor's
 * pagination and marks the block that starts each page (D43), then raises the ready flag the worker waits for.
 */
export function PrintDocument({ document: doc, token, uiFontFamily, autoprint }: { document: Doc; token: string | null; uiFontFamily: string; autoprint: boolean }) {
  const rootRef = useRef<HTMLElement>(null);
  const { widthMm, marginMm, contentHeightPx } = pageGeometry(doc.settings);
  const assetSrc = useCallback((assetId: string) => (token ? `/api/assets/${assetId}?print=${encodeURIComponent(token)}` : `/api/assets/${assetId}`), [token]);

  useEffect(() => {
    let cancelled = false;
    const frame = () => new Promise((resolve) => requestAnimationFrame(resolve));
    void (async () => {
      await window.document.fonts.ready;
      const root = rootRef.current!;
      const charts = root.querySelectorAll("[data-chart-figure]").length;
      for (let attempt = 0; attempt < 300 && !cancelled; attempt++) {
        const drawn = [...root.querySelectorAll(".doc-chart-box svg.recharts-surface")].filter((svg) => Number(svg.getAttribute("width")) > 20).length;
        if (drawn >= charts) break;
        await frame();
      }
      await Promise.all([...root.querySelectorAll("img")].map((image) => (image.complete ? null : new Promise((resolve) => ((image.onload = resolve), (image.onerror = resolve))))));
      await frame();
      // Page starts change margins, so mark, measure again, until the pages settle (usually one round).
      let starts: number[] = [];
      let pages = 1;
      for (let round = 0; round < 6; round++) {
        const { blocks, elements } = measureFlow(root);
        const layout = paginate(blocks, contentHeightPx);
        pages = layout.pages;
        elements.forEach((element, index) => element.classList.toggle("doc-page-start", layout.starts.includes(index)));
        if (sameStarts(starts, layout.starts)) break;
        starts = layout.starts;
        await frame();
      }
      if (cancelled) return;
      window.__printPages = pages;
      window.__printReady = true;
      window.document.documentElement.dataset.printReady = "true";
      if (autoprint) window.print();
    })();
    return () => {
      cancelled = true;
    };
  }, [contentHeightPx, autoprint]);

  return (
    <>
      <style>{pageCss(doc.settings, uiFontFamily)}</style>
      <style>{"html, body { background: #fff !important; margin: 0; }"}</style>
      <main ref={rootRef} className="doc doc-print" lang="en" style={{ width: `${widthMm - 2 * marginMm}mm`, margin: "0 auto" }}>
        <DocumentContent content={doc.content} assetSrc={assetSrc} />
      </main>
    </>
  );
}
