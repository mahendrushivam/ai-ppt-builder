"use client";

import type { Editor } from "@tiptap/core";
import { NodeSelection } from "@tiptap/pm/state";
import { useEditorState } from "@tiptap/react";
import { Trash2Icon } from "lucide-react";
import { useState } from "react";
import { Button } from "@/design-system/components/button";
import { fieldClassName } from "@/design-system/components/field";
import { BlockType, type BlockOfType } from "@/features/deck/types";
import { chartShapeIssues } from "@/features/deck/utils/schema";
import { ChartEditor } from "@/features/editor/components/ChartEditor";
import { DOCUMENT_LIMITS } from "../limits";
import type { ChartNodeAttrs } from "../render/figures";
import { FigureLayoutFields } from "./image-tools";
import { PanelFrame } from "./side-panels";

type ChartBlock = BlockOfType<BlockType.Chart>;

/** A new chart: the slide chart rules' simplest valid data, for the user to replace. */
export const NEW_CHART: ChartNodeAttrs = { chartType: "bar", categories: ["Q1", "Q2", "Q3", "Q4"], series: [{ name: "Revenue", values: [12, 15, 14, 18] }], title: "", width: 100, align: "center", caption: "" };

/** Inserts a chart at the cursor and selects it, which opens its panel (mock P3-03). */
export function insertChart(editor: Editor) {
  editor.chain().focus().insertChart(NEW_CHART).run();
  let target = -1;
  editor.state.doc.descendants((node, pos) => {
    if (node.type.name === "chart" && pos < editor.state.selection.from) target = pos;
  });
  if (target >= 0) editor.view.dispatch(editor.state.tr.setSelection(NodeSelection.create(editor.state.doc, target)));
}

/**
 * The selected chart (mock P3-03), edited with the slide ChartEditor: the same 12 types, data grid and rules. A change
 * is applied only when it passes the slide chart rules (the server checks the same), so the document never holds a
 * chart it would refuse to save.
 */
export function ChartPanel({ editor, onClose }: { editor: Editor; onClose: () => void }) {
  const attrs = useEditorState({ editor, selector: ({ editor: current }) => current.getAttributes("chart") as ChartNodeAttrs, equalityFn: (a, b) => JSON.stringify(a) === JSON.stringify(b) });
  const [draft, setDraft] = useState<{ block: ChartBlock; issues: string[] } | null>(null);
  const block: ChartBlock = draft?.block ?? { id: "document-chart", type: BlockType.Chart, chartType: attrs.chartType, title: attrs.title || null, categories: attrs.categories, series: attrs.series };
  const update = (changes: Record<string, unknown>) => editor.chain().updateAttributes("chart", changes).run();

  return (
    <PanelFrame title="Chart" onClose={onClose}>
      <ChartEditor
        chart={block}
        fieldId="document-chart-type"
        onChange={(next) => {
          const issues = chartShapeIssues(next);
          if (issues.length) return setDraft({ block: next, issues });
          setDraft(null);
          update({ chartType: next.chartType, title: next.title ?? "", categories: next.categories, series: next.series });
        }}
      />
      {draft && (
        <p role="alert" className="rounded-md border border-warning-foreground/25 bg-warning px-3 py-2 text-xs text-warning-foreground">
          Not applied yet: {draft.issues.join(" ")} The chart keeps its last valid data.
        </p>
      )}
      <label className="block text-xs" htmlFor="chart-caption">
        <span className="mb-1 block font-medium">Caption</span>
        <input id="chart-caption" value={attrs.caption ?? ""} maxLength={DOCUMENT_LIMITS.caption} onChange={(event) => update({ caption: event.target.value })} className={`${fieldClassName} h-8`} />
      </label>
      <FigureLayoutFields width={attrs.width ?? 100} align={attrs.align ?? "center"} onChange={update} />
      <p className="rounded-md border border-primary/30 bg-primary/5 px-3 py-2 text-xs text-primary">Same rules as slide charts: every series needs one value per category; pie, funnel and treemap take one series.</p>
      <Button variant="danger" size="sm" onClick={() => editor.chain().focus().deleteSelection().run()}>
        <Trash2Icon aria-hidden className="size-3.5" /> Remove chart
      </Button>
    </PanelFrame>
  );
}
