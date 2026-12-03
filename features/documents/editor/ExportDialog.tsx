"use client";

import { CheckIcon, DownloadIcon, FileTextIcon, LoaderIcon, PrinterIcon, XIcon } from "lucide-react";
import { useCallback, useEffect, useId, useRef, useState } from "react";
import { Button, buttonClassName } from "@/design-system/components/button";
import { downloadUrl, type ExportView, pdfApi, runExport } from "@/services/documents/pdf-api";
import type { DocSettings } from "../types";

type ExportDialogProps = {
  documentId: string;
  settings: DocSettings;
  /** Saves pending edits first; returns a warning when the latest changes couldn't be saved. */
  beforeStart: () => Promise<string | null>;
  onClose: () => void;
};

/**
 * Export PDF (mock P3-06): made by the background worker from the saved document, shown in the browser's own PDF
 * viewer (the exact file), then downloaded. Print… opens the same print page in the browser's print dialog.
 */
export function ExportDialog({ documentId, settings, beforeStart, onClose }: ExportDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const [bookmarks, setBookmarks] = useState(true);
  const [view, setView] = useState<ExportView | null>(null);
  const [phase, setPhase] = useState<"saving" | "working" | "done" | "failed">("saving");
  const [message, setMessage] = useState<string | null>(null);
  const [warning, setWarning] = useState<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  const start = useCallback(
    async (withBookmarks: boolean) => {
      abortRef.current?.abort();
      const controller = new AbortController();
      abortRef.current = controller;
      setPhase("saving");
      setMessage(null);
      setView(null);
      setWarning(await beforeStart());
      if (controller.signal.aborted) return;
      setPhase("working");
      const result = await runExport(documentId, { bookmarks: withBookmarks }, setView, controller.signal);
      if (controller.signal.aborted) return;
      if (result.ok) setPhase("done");
      else {
        setPhase("failed");
        setMessage(result.message);
      }
    },
    [beforeStart, documentId],
  );

  useEffect(() => {
    dialogRef.current?.showModal();
    // Start as soon as the dialog opens: the user asked for a PDF.
    const timer = setTimeout(() => void start(true), 0);
    return () => {
      clearTimeout(timer);
      abortRef.current?.abort();
    };
  }, [start]);

  const megabytes = view?.byteSize ? `${(view.byteSize / 1024).toFixed(0)} KB` : "";
  const statusText =
    phase === "saving" ? "Saving your latest changes…" : phase === "working" ? (view?.status === "queued" ? "Waiting for the PDF worker…" : "Making your PDF…") : phase === "done" ? "Ready" : "Not made";

  return (
    <dialog ref={dialogRef} aria-labelledby={titleId} onCancel={(event) => (event.preventDefault(), onClose())} className="m-auto flex h-[min(780px,92vh)] w-[min(1140px,96vw)] flex-col rounded-2xl bg-card p-0 text-foreground shadow-2xl backdrop:bg-black/40">
      <div className="flex h-14 shrink-0 items-center gap-2.5 border-b border-border px-5">
        <FileTextIcon aria-hidden className="size-4" />
        <h2 id={titleId} className="font-semibold">
          Export PDF
        </h2>
        {phase === "done" && view && (
          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/10 px-2 py-0.5 text-xs font-semibold text-emerald-700 dark:text-emerald-400">
            <CheckIcon aria-hidden className="size-3" /> The exact PDF · {view.pageCount} {view.pageCount === 1 ? "page" : "pages"} · {megabytes}
          </span>
        )}
        <button type="button" onClick={onClose} aria-label="Close" className="ml-auto rounded-md p-1 hover:bg-accent">
          <XIcon aria-hidden className="size-4" />
        </button>
      </div>
      <div className="flex min-h-0 flex-1">
        <div className="flex min-w-0 flex-1 items-center justify-center bg-[#ebebf0]">
          {phase === "done" && view ? (
            // The browser's own PDF viewer shows the exact file; a browser without one shows the fallback.
            <object aria-label="PDF preview" data={`${pdfApi.fileUrl(view.id, true)}#view=FitH`} type="application/pdf" className="size-full">
              <div className="flex size-full flex-col items-center justify-center gap-2 p-6 text-center text-sm text-muted-foreground">
                <FileTextIcon aria-hidden className="size-8" />
                <p>
                  Your PDF is ready: {view.pageCount} {view.pageCount === 1 ? "page" : "pages"}, {megabytes}.
                </p>
                <p className="text-xs">This browser can&apos;t show PDFs here. Download it to open it.</p>
              </div>
            </object>
          ) : phase === "failed" ? (
            <div role="alert" className="max-w-sm rounded-lg border border-destructive/30 bg-destructive/10 px-4 py-3 text-sm text-destructive">
              {message}
              <div className="mt-3 flex gap-2">
                <Button size="sm" onClick={() => void start(bookmarks)}>
                  Try again
                </Button>
                <a href={`/print/documents/${documentId}?autoprint=1`} target="_blank" rel="noopener" className={buttonClassName({ size: "sm" })}>
                  <PrinterIcon aria-hidden className="size-3.5" /> Print instead
                </a>
              </div>
            </div>
          ) : (
            <div role="status" className="flex flex-col items-center gap-3 text-sm text-muted-foreground">
              <LoaderIcon aria-hidden className="size-6 animate-spin" />
              {statusText}
            </div>
          )}
        </div>
        <div className="flex w-[300px] shrink-0 flex-col gap-4 border-l border-border p-5 text-sm">
          {warning && <p className="rounded-md border border-warning-foreground/25 bg-warning px-3 py-2 text-xs text-warning-foreground">{warning}</p>}
          <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1.5 text-xs">
            <dt className="text-muted-foreground">Status</dt>
            <dd aria-live="polite">{statusText}</dd>
            <dt className="text-muted-foreground">Paper</dt>
            <dd>
              {settings.pageSize} · {settings.orientation} · margins {settings.margins}
            </dd>
            <dt className="text-muted-foreground">Header / footer</dt>
            <dd>{settings.header.left || settings.header.right || settings.footer.left ? "From Page setup" : "None"}</dd>
            {view?.documentVersion !== null && view?.documentVersion !== undefined && (
              <>
                <dt className="text-muted-foreground">Version</dt>
                <dd>Saved version {view.documentVersion}</dd>
              </>
            )}
          </dl>
          <label className="flex items-center gap-2 text-xs">
            <input
              type="checkbox"
              checked={bookmarks}
              onChange={(event) => {
                setBookmarks(event.target.checked);
                void start(event.target.checked);
              }}
            />
            Bookmarks from headings
          </label>
          <p className="rounded-md border border-primary/30 bg-primary/5 px-3 py-2 text-xs text-primary">
            Made from the same pages, fonts and styles as the editor. Text stays selectable, charts stay sharp, links stay clickable.
          </p>
          <span className="mt-auto" />
          <a href={`/print/documents/${documentId}?autoprint=1`} target="_blank" rel="noopener" className={buttonClassName({ size: "sm" })}>
            <PrinterIcon aria-hidden className="size-3.5" /> Print…
          </a>
          <Button variant="primary" disabled={phase !== "done" || !view} onClick={() => view && downloadUrl(pdfApi.fileUrl(view.id))}>
            <DownloadIcon aria-hidden className="size-4" /> Download PDF
          </Button>
        </div>
      </div>
    </dialog>
  );
}
