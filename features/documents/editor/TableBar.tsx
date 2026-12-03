"use client";

import type { Editor } from "@tiptap/core";
import { useEditorState } from "@tiptap/react";

/** Table tools while the cursor is in a table (mock P3-05): rows, columns, merge/split, header row, delete. */
export function TableBar({ editor }: { editor: Editor }) {
  const state = useEditorState({
    editor,
    selector: ({ editor: current }) => ({ inTable: current.isActive("table"), canMerge: current.can().mergeCells(), canSplit: current.can().splitCell() }),
  });
  if (!state.inTable) return null;
  const action = (label: string, run: () => boolean, disabled = false, danger = false) => (
    <button
      type="button"
      disabled={disabled}
      onMouseDown={(event) => event.preventDefault()}
      onClick={() => run()}
      className={`h-7 rounded-md px-2 text-xs font-medium hover:bg-accent disabled:opacity-40 ${danger ? "text-destructive" : ""}`}
    >
      {label}
    </button>
  );
  const chain = () => editor.chain().focus();
  return (
    <div role="toolbar" aria-label="Table" className="doc-print-chrome flex flex-wrap items-center gap-0.5 border-b border-border bg-muted/40 px-3 py-1">
      <span className="mr-1 text-xs font-semibold text-muted-foreground">Table</span>
      {action("+ Row above", () => chain().addRowBefore().run())}
      {action("+ Row below", () => chain().addRowAfter().run())}
      {action("+ Column left", () => chain().addColumnBefore().run())}
      {action("+ Column right", () => chain().addColumnAfter().run())}
      <span aria-hidden className="mx-1 h-4 w-px bg-border" />
      {action("Merge cells", () => chain().mergeCells().run(), !state.canMerge)}
      {action("Split cell", () => chain().splitCell().run(), !state.canSplit)}
      {action("Header row", () => chain().toggleHeaderRow().run())}
      <span aria-hidden className="mx-1 h-4 w-px bg-border" />
      {action("Delete row", () => chain().deleteRow().run(), false, true)}
      {action("Delete column", () => chain().deleteColumn().run(), false, true)}
      {action("Delete table", () => chain().deleteTable().run(), false, true)}
    </div>
  );
}
