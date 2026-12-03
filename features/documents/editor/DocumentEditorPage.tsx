"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { buttonClassName } from "@/design-system/components/button";
import { documentsApi } from "@/services/documents/api";
import { Notice } from "@/design-system/components/notice";
import type { Doc } from "../types";
import { ChartPanel, insertChart } from "./ChartPanel";
import { DocumentEditor } from "./DocumentEditor";
import { ImageDialog, ImagePanel, insertImageFiles } from "./image-tools";
import { TableBar } from "./TableBar";

/** Loads a document and opens it in the editor; not found and offline states. */
export function DocumentEditorPage({ documentId }: { documentId: string }) {
  const [imageError, setImageError] = useState<string | null>(null);
  const [state, setState] = useState<{ kind: "loading" } | { kind: "ready"; document: Doc; version: number } | { kind: "error"; status: number; message: string }>({ kind: "loading" });
  useEffect(() => {
    let current = true;
    void documentsApi.get(documentId).then((result) => {
      if (!current) return;
      setState(result.ok ? { kind: "ready", document: result.document, version: result.version } : { kind: "error", status: result.status, message: result.message });
    });
    return () => {
      current = false;
    };
  }, [documentId]);

  if (state.kind === "loading") return <div role="status" className="flex h-dvh flex-1 items-center justify-center text-sm text-muted-foreground">Opening the document…</div>;
  if (state.kind === "error") {
    return (
      <main className="mx-auto max-w-md flex-1 px-4 py-24 text-center">
        <h1 className="text-xl font-semibold">{state.status === 404 ? "Document not found" : "The document couldn't be opened"}</h1>
        <p className="mt-2 text-sm text-muted-foreground">{state.status === 404 ? "It may have been deleted, or it belongs to a different account." : state.message}</p>
        <Link href="/documents" className={`${buttonClassName({ variant: "primary" })} mt-6`}>
          Back to documents
        </Link>
      </main>
    );
  }
  return (
    <DocumentEditor
      initial={state.document}
      version={state.version}
      onInsertChart={insertChart}
      onImageFiles={(editor, files, at) => {
        setImageError(null);
        void insertImageFiles(editor, files, at, setImageError);
      }}
      renderExtras={({ editor, selected, imageDialogOpen, closeImageDialog, closePanel }) => ({
        panel: selected?.type === "chart" ? <ChartPanel key={selected.pos} editor={editor} onClose={closePanel} /> : selected?.type === "image" ? <ImagePanel editor={editor} onClose={closePanel} /> : null,
        dialog: imageDialogOpen ? <ImageDialog editor={editor} onClose={closeImageDialog} /> : null,
        contextBar: (
          <>
            <TableBar editor={editor} />
            {imageError && (
              <div className="doc-print-chrome border-b border-border bg-card px-4 py-2">
                <Notice tone="error" onDismiss={() => setImageError(null)}>
                  {imageError}
                </Notice>
              </div>
            )}
          </>
        ),
      })}
    />
  );
}
