"use client";

import type { Editor, JSONContent } from "@tiptap/core";
import { NodeSelection } from "@tiptap/pm/state";
import { EditorContent, useEditor, useEditorState } from "@tiptap/react";
import { ChevronLeftIcon, CloudIcon, CloudOffIcon, DownloadIcon, LoaderIcon, PanelLeftIcon, Redo2Icon, SlidersHorizontalIcon, Undo2Icon } from "lucide-react";
import Link from "next/link";
import { type ReactNode, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Button, buttonClassName } from "@/design-system/components/button";
import { Notice } from "@/design-system/components/notice";
import { documentsApi } from "@/services/documents/api";
import { DOCUMENT_LIMITS } from "../limits";
import type { Doc, DocSettings } from "../types";
import { UNTITLED_DOCUMENT } from "../utils/create";
import { deriveDocument } from "../utils/derive";
import { createDocumentSync, type DocumentSync, type SyncStatus } from "../utils/document-sync";
import { editorExtensions } from "./node-views";
import { ExportDialog } from "./ExportDialog";
import { measureFlow, paginate, sameStarts } from "../render/paginate";
import { type GapSpec, setPageGaps } from "./page-gaps";
import { pageGeometry, PX_PER_MM } from "./page-layout";
import { safeNormalisePastedHtml, type PasteReport } from "./paste-normalise";
import { OutlinePane, PageSetupPanel } from "./side-panels";
import { Toolbar } from "./Toolbar";

export type EditorPanelsProps = {
  editor: Editor;
  /** Which figure is selected, if any, for its panel. */
  selected: { type: "chart" | "image"; pos: number } | null;
  imageDialogOpen: boolean;
  closeImageDialog: () => void;
  closePanel: () => void;
};

type DocumentEditorProps = {
  initial: Doc;
  version: number;
  /** Image dialog, figure panels and table tools (M4, M5). */
  renderExtras?: (props: EditorPanelsProps) => { panel: ReactNode; dialog: ReactNode; contextBar: ReactNode };
  /** Inserting a chart (M5). */
  onInsertChart?: (editor: Editor) => void;
  /** Pasted or dropped image files (M4). */
  onImageFiles?: (editor: Editor, files: File[], at?: number) => void;
};

const ZOOMS = [75, 100, 125, 150] as const;

/** The document editor (mock P3-02): page sheets, formatting, outline, page setup, autosave. */
export function DocumentEditor({ initial, version, renderExtras, onInsertChart, onImageFiles }: DocumentEditorProps) {
  const [title, setTitle] = useState(initial.title);
  const [settings, setSettings] = useState<DocSettings>(initial.settings);
  const [status, setStatus] = useState<SyncStatus>({ state: "saved" });
  const [pages, setPages] = useState(1);
  /** Lines where a block taller than a page is split (DOM px from the top of the content). */
  const [splitLines, setSplitLines] = useState<number[]>([]);
  /** Space that fills the last page to a full sheet. */
  const [lastPageFill, setLastPageFill] = useState(0);
  const [words, setWords] = useState(0);
  const [currentPage, setCurrentPage] = useState(1);
  const [zoom, setZoom] = useState<(typeof ZOOMS)[number]>(100);
  // The sheet's unscaled height, so a zoomed sheet takes up its drawn size in the scrolling canvas.
  const sheetRef = useRef<HTMLDivElement>(null);
  const [sheetHeight, setSheetHeight] = useState(0);
  const [outlineOpen, setOutlineOpen] = useState(true);
  const [setupOpen, setSetupOpen] = useState(false);
  const [imageDialogOpen, setImageDialogOpen] = useState(false);
  const [pasteReport, setPasteReport] = useState<PasteReport | null>(null);
  const [exportOpen, setExportOpen] = useState(false);
  const statusRef = useRef<SyncStatus>({ state: "saved" });
  useEffect(() => {
    statusRef.current = status;
  }, [status]);
  const meta = useRef({ title: initial.title, settings: initial.settings, createdAt: initial.createdAt, titleTouched: initial.title !== UNTITLED_DOCUMENT });
  const syncRef = useRef<DocumentSync | null>(null);
  const pagesRef = useRef(1);
  const geometry = useMemo(() => pageGeometry(settings), [settings]);
  const imageFilesRef = useRef(onImageFiles);
  useEffect(() => {
    imageFilesRef.current = onImageFiles;
  }, [onImageFiles]);

  const editor = useEditor({
    immediatelyRender: false,
    extensions: editorExtensions(),
    content: initial.content,
    editorProps: {
      attributes: { class: "doc doc-editor-content", "aria-label": "Document text", "aria-multiline": "true", spellcheck: "true", role: "textbox" },
      transformPastedHTML: (html) => {
        const { html: cleaned, report } = safeNormalisePastedHtml(html);
        setPasteReport(report && (report.source !== "other" || report.dropped.length) ? report : null);
        return cleaned;
      },
      handlePaste: (view, event) => {
        const files = [...(event.clipboardData?.files ?? [])].filter((file) => file.type.startsWith("image/"));
        if (!files.length || !imageFilesRef.current || event.clipboardData?.getData("text/html")) return false;
        imageFilesRef.current(editorRef.current!, files);
        return true;
      },
      handleDrop: (view, event) => {
        const files = [...(event.dataTransfer?.files ?? [])].filter((file) => file.type.startsWith("image/"));
        if (!files.length || !imageFilesRef.current) return false;
        const at = view.posAtCoords({ left: event.clientX, top: event.clientY })?.pos;
        imageFilesRef.current(editorRef.current!, files, at);
        return true;
      },
      handleKeyDown: (_view, event) => {
        if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
          event.preventDefault();
          document.querySelector<HTMLButtonElement>("[data-link-button]")?.click();
          return true;
        }
        return false;
      },
    },
  });
  const editorRef = useRef<Editor | null>(null);
  useEffect(() => {
    editorRef.current = editor;
  }, [editor]);

  const currentDoc = useCallback((): Doc | null => {
    if (!editor) return null;
    return { id: initial.id, title: meta.current.title.trim() || "Untitled document", settings: meta.current.settings, content: editor.getJSON() as JSONContent, createdAt: meta.current.createdAt, updatedAt: new Date().toISOString() };
  }, [editor, initial.id]);

  const emit = useCallback(() => {
    // An untitled document takes its name from its first line until the user names it (as in Google Docs).
    if (!meta.current.titleTouched && editor) {
      const firstLine = editor.state.doc.firstChild?.textContent.trim().slice(0, DOCUMENT_LIMITS.title) ?? "";
      if (firstLine && firstLine !== meta.current.title) {
        meta.current.title = firstLine;
        setTitle(firstLine);
      }
    }
    const doc = currentDoc();
    if (doc) syncRef.current?.change(doc, pagesRef.current);
  }, [currentDoc, editor]);

  // Autosave.
  useEffect(() => {
    const sync = createDocumentSync({ version, save: (doc, base, pages) => documentsApi.save(doc, base, pages), onStatus: setStatus });
    syncRef.current = sync;
    const beforeUnload = (event: BeforeUnloadEvent) => {
      if (!sync.hasUnsavedChanges()) return;
      void sync.flush();
      event.preventDefault();
    };
    window.addEventListener("beforeunload", beforeUnload);
    return () => {
      window.removeEventListener("beforeunload", beforeUnload);
      void sync.flush().finally(() => sync.dispose());
    };
  }, [version]);

  // The zoomed sheet's space in the canvas follows the sheet's real height.
  useEffect(() => {
    const sheet = sheetRef.current;
    if (!sheet) return;
    const observer = new ResizeObserver(() => setSheetHeight(sheet.offsetHeight));
    observer.observe(sheet);
    return () => observer.disconnect();
    // The sheet exists once the editor does (the page shows "Opening the document…" before).
  }, [editor]);

  // Pages with gaps (review 4, D43) and the 25-page limit (D42): measured after every change and whenever the
  // content's size changes. Placing gaps changes the layout, so it measures again until the pages settle.
  const gapsRef = useRef<{ key: string; settling: number }>({ key: "", settling: 0 });
  useEffect(() => {
    if (!editor) return;
    let frame = 0;
    const marginPx = geometry.marginMm * PX_PER_MM;
    const measure = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        const root = editor.view.dom as HTMLElement;
        const { blocks, elements } = measureFlow(root);
        const doc = editor.state.doc;
        if (blocks.length !== doc.childCount) return;
        const layout = paginate(blocks, geometry.contentHeightPx);
        const positions: number[] = [];
        doc.forEach((_node, offset) => positions.push(offset));

        // Pages end at page starts and at splits, in flow order; numbering follows that order.
        const events = [...layout.starts.map((index) => ({ at: blocks[index].top, start: index })), ...layout.splits.map((at) => ({ at, start: -1 }))].sort((a, b) => a.at - b.at);
        const settings = meta.current.settings;
        const total = layout.pages;
        const numberOf = (page: number) => (settings.footer.pageNumbers === "n-of-total" ? `Page ${page} of ${total}` : settings.footer.pageNumbers === "n" ? String(page) : "");
        const headerOf = (page: number) => (page === 1 && settings.header.skipFirstPage) || !(settings.header.left || settings.header.right) ? null : { left: settings.header.left, right: settings.header.right };
        const specs: GapSpec[] = [];
        const lines: number[] = [];
        let pageStart = blocks[0]?.top ?? 0;
        events.forEach((event, index) => {
          const page = index + 1;
          if (event.start >= 0) {
            specs.push({ pos: positions[event.start], page, remainder: Math.max(0, Math.round((geometry.contentHeightPx - (event.at - pageStart)) * 2) / 2), marginPx, footer: { left: settings.footer.left, right: numberOf(page) }, header: headerOf(page + 1) });
          } else {
            const inside = blocks.findIndex((block) => block.top <= event.at && block.top + block.height > event.at);
            if (inside >= 0) lines.push(elements[inside].offsetTop + (event.at - blocks[inside].top));
          }
          pageStart = event.at;
        });

        const key = JSON.stringify(specs);
        if (key !== gapsRef.current.key) {
          // Flow positions don't depend on the gaps (measureFlow), and remainders are rounded to half a pixel, so this
          // settles at once; a layout that still kept moving its gaps stops after a few rounds instead of looping.
          if (gapsRef.current.settling < 6) {
            gapsRef.current = { key, settling: gapsRef.current.settling + 1 };
            setPageGaps(editor, specs);
          }
        } else gapsRef.current.settling = 0;
        setSplitLines((current) => (sameStarts(current, lines) ? current : lines));
        setLastPageFill(Math.max(0, geometry.contentHeightPx - layout.lastPageUsed));
        setPages(total);
        if (total !== pagesRef.current) {
          const wasOver = pagesRef.current > DOCUMENT_LIMITS.pages;
          pagesRef.current = total;
          if (total > DOCUMENT_LIMITS.pages) syncRef.current?.pause(`This document has ${total} pages. Documents can have up to ${DOCUMENT_LIMITS.pages}: remove some content to resume saving. Your changes are kept on this screen.`);
          else if (wasOver) syncRef.current?.pause(null);
          // The pending save carries the page count measured before this change; send the new one.
          if (syncRef.current?.hasUnsavedChanges()) emit();
        }
        countWords();
      });
    };
    // Counting words walks the whole document: done once typing pauses, not in every frame (M7 performance pass).
    let wordsTimer: ReturnType<typeof setTimeout> | undefined;
    const countWords = () => {
      clearTimeout(wordsTimer);
      wordsTimer = setTimeout(() => setWords(deriveDocument(editor.getJSON() as JSONContent).wordCount), 300);
    };
    const onUpdate = ({ transaction }: { transaction: { docChanged: boolean } }) => {
      if (transaction.docChanged) gapsRef.current.settling = 0;
      measure();
      emit();
    };
    editor.on("update", onUpdate);
    const observer = new ResizeObserver(measure);
    observer.observe(editor.view.dom);
    void document.fonts?.ready.then(measure);
    gapsRef.current = { key: "", settling: 0 };
    measure();
    return () => {
      editor.off("update", onUpdate);
      observer.disconnect();
      cancelAnimationFrame(frame);
      clearTimeout(wordsTimer);
    };
  }, [editor, geometry, emit, settings]);

  // The page the cursor is on.
  useEffect(() => {
    if (!editor) return;
    const onSelection = () => {
      try {
        const root = editor.view.dom as HTMLElement;
        const top = (editor.view.coordsAtPos(editor.state.selection.from).top - root.getBoundingClientRect().top) / (zoom / 100);
        const gapsAbove = [...root.querySelectorAll<HTMLElement>(":scope > .doc-page-gap")].filter((gap) => gap.offsetTop < top).length;
        setCurrentPage(1 + gapsAbove + splitLines.filter((line) => line < top).length);
      } catch {
        // Positions inside node views may have no coordinates; keep the last page.
      }
    };
    editor.on("selectionUpdate", onSelection);
    return () => {
      editor.off("selectionUpdate", onSelection);
    };
  }, [editor, splitLines, zoom]);

  const selected = useEditorState({
    editor,
    selector: ({ editor: current }) => {
      const selection = current?.state.selection;
      if (selection instanceof NodeSelection && (selection.node.type.name === "chart" || selection.node.type.name === "image")) return { type: selection.node.type.name as "chart" | "image", pos: selection.from };
      return null;
    },
    equalityFn: (a, b) => a?.type === b?.type && a?.pos === b?.pos,
  });

  const updateSettings = (next: DocSettings) => {
    setSettings(next);
    meta.current.settings = next;
    emit();
  };

  if (!editor) return <div className="flex h-dvh items-center justify-center text-sm text-muted-foreground">Opening the document…</div>;

  const extras = renderExtras?.({ editor, selected: selected ?? null, imageDialogOpen, closeImageDialog: () => setImageDialogOpen(false), closePanel: () => editor.commands.setTextSelection(editor.state.selection.to) });
  const marginPx = geometry.marginMm * PX_PER_MM;
  const pageNumber = (page: number) => (settings.footer.pageNumbers === "n-of-total" ? `Page ${page} of ${pages}` : settings.footer.pageNumbers === "n" ? String(page) : "");
  const headerFor = (page: number) => (page === 1 && settings.header.skipFirstPage ? null : settings.header.left || settings.header.right ? settings.header : null);

  return (
    <div className="flex h-dvh min-w-0 flex-1 flex-col bg-background">
      <header className="doc-print-chrome flex h-[52px] shrink-0 items-center gap-2 border-b border-border bg-card px-3">
        <Link href="/documents" className={buttonClassName({ variant: "ghost", size: "sm" })}>
          <ChevronLeftIcon aria-hidden className="size-4" /> Documents
        </Link>
        <span aria-hidden className="text-muted-foreground">/</span>
        <label className="min-w-0">
          <span className="sr-only">Document title</span>
          <input
            value={title}
            maxLength={DOCUMENT_LIMITS.title}
            onChange={(event) => {
              setTitle(event.target.value);
              meta.current.title = event.target.value;
              meta.current.titleTouched = true;
              if (event.target.value.trim()) emit();
            }}
            onBlur={() => {
              if (!title.trim()) {
                setTitle(meta.current.title.trim() || "Untitled document");
                meta.current.title = meta.current.title.trim() || "Untitled document";
              }
            }}
            className="h-8 w-[min(40vw,320px)] truncate rounded-md border border-transparent bg-transparent px-1.5 text-sm font-semibold hover:border-input focus:border-ring focus:outline-2 focus:outline-ring/30"
          />
        </label>
        <SaveIndicator status={status} />
        <span className="ml-auto" />
        <Button variant="ghost" size="icon" aria-label="Undo (Ctrl+Z)" title="Undo" disabled={!editor.can().undo()} onClick={() => editor.chain().focus().undo().run()}>
          <Undo2Icon aria-hidden className="size-4" />
        </Button>
        <Button variant="ghost" size="icon" aria-label="Redo (Ctrl+Shift+Z)" title="Redo" disabled={!editor.can().redo()} onClick={() => editor.chain().focus().redo().run()}>
          <Redo2Icon aria-hidden className="size-4" />
        </Button>
        <Button size="sm" aria-pressed={setupOpen} onClick={() => setSetupOpen((open) => !open)}>
          <SlidersHorizontalIcon aria-hidden className="size-3.5" /> Page setup
        </Button>
        <Button size="sm" variant="primary" onClick={() => setExportOpen(true)}>
          <DownloadIcon aria-hidden className="size-3.5" /> Export PDF
        </Button>
      </header>
      <Toolbar editor={editor} onInsertImage={() => setImageDialogOpen(true)} onInsertChart={() => onInsertChart?.(editor)} />
      {extras?.contextBar}
      <StatusNotices
        status={status}
        pasteReport={pasteReport}
        onDismissPaste={() => setPasteReport(null)}
        onUndoPaste={() => {
          editor.commands.undo();
          setPasteReport(null);
        }}
        onConflict={(choice) => {
          if (status.state !== "conflict") return;
          if (choice === "theirs" && status.current) {
            const saved = status.current.document;
            meta.current = { title: saved.title, settings: saved.settings, createdAt: saved.createdAt, titleTouched: true };
            setTitle(saved.title);
            setSettings(saved.settings);
            editor.commands.setContent(saved.content, { emitUpdate: false });
          }
          syncRef.current?.resolveConflict(choice);
        }}
      />
      <div className="flex min-h-0 flex-1">
        {outlineOpen && <OutlinePane editor={editor} words={words} pages={pages} />}
        <div className="relative min-w-0 flex-1 overflow-auto bg-[#ebebf0]" data-doc-canvas="">
          <button
            type="button"
            onClick={() => setOutlineOpen((open) => !open)}
            aria-label={outlineOpen ? "Hide outline" : "Show outline"}
            aria-pressed={outlineOpen}
            className="doc-print-chrome absolute top-3 left-3 z-10 hidden rounded-md border border-border bg-card p-1.5 hover:bg-accent lg:block"
          >
            <PanelLeftIcon aria-hidden className="size-4" />
          </button>
          {/* Zoom scales the drawn sheet, never its layout: at any zoom the text wraps and the pages break exactly as
              at 100 % and in the PDF. (CSS `zoom` re-lays the page out, and rounding then moved a page break: M7.) */}
          <div className="py-6">
            <div className="mx-auto" style={{ width: `${(geometry.widthMm * zoom) / 100}mm`, height: zoom === 100 || !sheetHeight ? undefined : (sheetHeight * zoom) / 100 }}>
              <div
                ref={sheetRef}
                className="doc-sheet relative bg-white shadow-[0_1px_3px_rgb(0_0_0/.1),0_10px_30px_-12px_rgb(0_0_0/.22)]"
                style={{ width: `${geometry.widthMm}mm`, padding: `${geometry.marginMm}mm`, ...(zoom === 100 ? {} : { transform: `scale(${zoom / 100})`, transformOrigin: "top left" }) }}
              >
                <PageChrome marginPx={marginPx} splitLines={splitLines} header={headerFor} footerLeft={settings.footer.left} pageNumber={pageNumber} pages={pages} />
                <EditorContent editor={editor} className="doc-editor" />
                <div aria-hidden style={{ height: lastPageFill }} />
              </div>
            </div>
          </div>
        </div>
        {setupOpen ? <PageSetupPanel settings={settings} onChange={updateSettings} onClose={() => setSetupOpen(false)} /> : extras?.panel}
      </div>
      <footer className="doc-print-chrome flex h-[30px] shrink-0 items-center gap-4 border-t border-border bg-card px-3.5 text-xs text-muted-foreground" aria-label="Document status">
        <span aria-live="polite">
          Page {Math.min(currentPage, pages)} of {pages}
        </span>
        <span>{words.toLocaleString()} words</span>
        <span className="ml-auto">
          {settings.pageSize} · {settings.orientation} · margins {settings.margins}
        </span>
        <label className="flex items-center gap-1.5">
          Zoom
          <select value={zoom} onChange={(event) => setZoom(Number(event.target.value) as (typeof ZOOMS)[number])} className="rounded border border-input bg-card px-1 py-0.5 text-xs text-foreground">
            {ZOOMS.map((value) => (
              <option key={value} value={value}>
                {value}%
              </option>
            ))}
          </select>
        </label>
      </footer>
      {extras?.dialog}
      {exportOpen && (
        <ExportDialog
          documentId={initial.id}
          settings={settings}
          onClose={() => setExportOpen(false)}
          beforeStart={async () => {
            await syncRef.current?.flush();
            const current = statusRef.current;
            if (current.state === "paused" || current.state === "conflict" || current.state === "error" || current.state === "offline") {
              return "Your latest changes aren't saved, so the PDF shows the last saved version.";
            }
            return null;
          }}
        />
      )}
    </div>
  );
}

/** The first page's running head, the last page's footer, and lines where a block taller than a page is split. */
function PageChrome({ marginPx, splitLines, header, footerLeft, pageNumber, pages }: { marginPx: number; splitLines: number[]; header: (page: number) => { left: string; right: string } | null; footerLeft: string; pageNumber: (page: number) => string; pages: number }) {
  const band = "pointer-events-none absolute inset-x-0 flex justify-between text-[8pt] text-[#6b7280] select-none";
  const first = header(1);
  return (
    <div aria-hidden className="doc-print-chrome">
      {first && (
        <div className={band} style={{ top: marginPx / 2 - 6, paddingInline: marginPx }}>
          <span>{first.left}</span>
          <span>{first.right}</span>
        </div>
      )}
      {splitLines.map((top) => (
        <div key={top} className="pointer-events-none absolute inset-x-0" style={{ top: marginPx + top }} title="This block is taller than a page: it continues on the next page">
          <div className="border-t-2 border-dashed border-[#c7cbe6]" />
        </div>
      ))}
      <div className={band} style={{ bottom: marginPx / 2 - 6, paddingInline: marginPx }}>
        <span>{footerLeft}</span>
        <span>{pageNumber(pages)}</span>
      </div>
    </div>
  );
}

function SaveIndicator({ status }: { status: SyncStatus }) {
  const [Icon, text, tone] =
    status.state === "saving" || status.state === "pending"
      ? [LoaderIcon, "Saving…", "text-muted-foreground"]
      : status.state === "saved"
        ? [CloudIcon, "Saved", "text-muted-foreground"]
        : status.state === "offline"
          ? [CloudOffIcon, "Offline · changes kept", "text-warning-foreground"]
          : status.state === "conflict"
            ? [CloudOffIcon, "Not saved: changed elsewhere", "text-destructive"]
            : status.state === "paused"
              ? [CloudOffIcon, `Not saved: over ${DOCUMENT_LIMITS.pages} pages`, "text-warning-foreground"]
              : [CloudOffIcon, "Not saved", "text-destructive"];
  return (
    <span role="status" className={`inline-flex items-center gap-1.5 text-xs whitespace-nowrap ${tone}`}>
      <Icon aria-hidden className="size-3.5" /> {text}
    </span>
  );
}

function StatusNotices({ status, pasteReport, onDismissPaste, onUndoPaste, onConflict }: { status: SyncStatus; pasteReport: PasteReport | null; onDismissPaste: () => void; onUndoPaste: () => void; onConflict: (choice: "mine" | "theirs") => void }) {
  if (status.state !== "conflict" && status.state !== "paused" && status.state !== "error" && !pasteReport) return null;
  return (
    <div className="doc-print-chrome space-y-2 border-b border-border bg-card px-4 py-2">
      {status.state === "conflict" && (
        <div role="alert" className="flex flex-wrap items-center gap-3 rounded-lg border border-warning-foreground/25 bg-warning px-4 py-2.5 text-sm text-warning-foreground">
          <span>
            <b>This document was changed in another tab or device.</b> Your latest edits aren&apos;t saved yet.
          </span>
          <span className="ml-auto flex gap-2">
            <Button size="sm" onClick={() => onConflict("theirs")}>
              Load the saved copy
            </Button>
            <Button size="sm" variant="primary" onClick={() => onConflict("mine")}>
              Keep mine
            </Button>
          </span>
        </div>
      )}
      {status.state === "paused" && <Notice tone="warning">{status.message}</Notice>}
      {status.state === "error" && <Notice tone="error">{status.message}</Notice>}
      {pasteReport && (
        <div role="status" className="flex flex-wrap items-center gap-3 rounded-lg border border-primary/30 bg-primary/5 px-4 py-2 text-sm text-primary">
          <span>
            <b>Pasted{pasteReport.source === "word" ? " from Word" : pasteReport.source === "google-docs" ? " from Google Docs" : ""}.</b>{" "}
            {pasteReport.dropped.length ? `Not kept: ${pasteReport.dropped.join("; ")}.` : "Fonts and sizes follow this document's styles."}
          </span>
          <span className="ml-auto flex gap-2">
            <Button size="sm" onClick={onUndoPaste}>
              Undo paste
            </Button>
            <Button size="sm" variant="ghost" onClick={onDismissPaste}>
              Dismiss
            </Button>
          </span>
        </div>
      )}
    </div>
  );
}
