"use client";

import { BarChart3Icon, CopyIcon, DownloadIcon, ImageIcon, MoreHorizontalIcon, PencilIcon, TableIcon, Trash2Icon } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { buttonClassName } from "@/design-system/components/button";
import { ConfirmDialog } from "@/design-system/components/confirm-dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/design-system/components/dropdown-menu";
import { fieldClassName } from "@/design-system/components/field";
import { formatEdited } from "@/features/decks/utils/relative-time";
import { downloadUrl, pdfApi, runExport } from "@/services/documents/pdf-api";
import { DOCUMENT_LIMITS } from "../limits";
import { DocumentContent } from "../render/DocumentContent";
import type { DocumentSummary } from "../types";

type DocumentCardProps = {
  summary: DocumentSummary;
  onRename: (title: string) => Promise<string | null>;
  onDuplicate: () => void;
  onDelete: () => void;
};

const plural = (count: number, word: string) => `${count.toLocaleString()} ${count === 1 ? word : `${word}s`}`;

/** One document as a card (mock P3-01): the top of page 1, title, size, last edit, contents, and actions. */
export function DocumentCard({ summary, onRename, onDuplicate, onDelete }: DocumentCardProps) {
  const [renaming, setRenaming] = useState(false);
  const [renameError, setRenameError] = useState<string | null>(null);
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const [pdfStatus, setPdfStatus] = useState<string | null>(null);
  const downloadPdf = async () => {
    setPdfStatus("Making the PDF…");
    const result = await runExport(summary.id, { bookmarks: true }, () => undefined, new AbortController().signal);
    if (result.ok) {
      setPdfStatus(null);
      downloadUrl(pdfApi.fileUrl(result.value.id));
    } else setPdfStatus(result.message);
  };
  const href = `/documents/${summary.id}`;
  const chips = [
    summary.stats.charts ? { Icon: BarChart3Icon, label: plural(summary.stats.charts, "chart") } : null,
    summary.stats.tables ? { Icon: TableIcon, label: plural(summary.stats.tables, "table") } : null,
    summary.stats.images ? { Icon: ImageIcon, label: plural(summary.stats.images, "image") } : null,
  ].filter((chip) => chip !== null);

  return (
    <li className="group relative flex flex-col overflow-hidden rounded-2xl border border-border bg-card transition-shadow hover:shadow-lg">
      <Link href={href} tabIndex={-1} aria-hidden className="relative block h-[196px] overflow-hidden border-b border-border bg-muted/60">
        <div className="pointer-events-none flex justify-center pt-4">
          <div className="doc-thumb-page bg-white shadow-md" style={{ zoom: 0.27, width: "210mm", minHeight: "297mm", padding: "25.4mm" }}>
            <div className="doc">
              {summary.preview.length ? <DocumentContent content={{ type: "doc", content: summary.preview }} plainLinks /> : <p style={{ color: "#9ca3af" }}>Empty document</p>}
            </div>
          </div>
        </div>
      </Link>
      <div className="flex flex-1 flex-col gap-1 px-3.5 pt-2.5 pb-3">
        <div className="flex items-center gap-2">
          {renaming ? (
            <form
              className="min-w-0 flex-1"
              onSubmit={async (event) => {
                event.preventDefault();
                const title = String(new FormData(event.currentTarget).get("title") ?? "").trim();
                if (!title || title === summary.title) return setRenaming(false);
                const error = await onRename(title);
                setRenameError(error);
                if (!error) setRenaming(false);
              }}
            >
              <label className="sr-only" htmlFor={`rename-${summary.id}`}>
                Document title
              </label>
              <input
                id={`rename-${summary.id}`}
                name="title"
                autoFocus
                defaultValue={summary.title}
                maxLength={DOCUMENT_LIMITS.title}
                onKeyDown={(event) => event.key === "Escape" && setRenaming(false)}
                onBlur={(event) => event.currentTarget.form?.requestSubmit()}
                className={`${fieldClassName} h-8 font-semibold`}
              />
            </form>
          ) : (
            <h3 className="min-w-0 flex-1 truncate text-[14.5px] font-semibold">
              <Link href={href} className="after:absolute after:inset-0 after:content-[''] focus-visible:outline-2 focus-visible:outline-ring">
                {summary.title}
              </Link>
            </h3>
          )}
          <DropdownMenu modal={false}>
            <DropdownMenuTrigger className={`${buttonClassName({ variant: "ghost", size: "icon" })} relative z-10`} aria-label={`Actions for ${summary.title}`}>
              <MoreHorizontalIcon aria-hidden className="size-4" />
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-48">
              <DropdownMenuItem onSelect={() => setRenaming(true)} className="cursor-pointer">
                <PencilIcon aria-hidden className="size-4" /> Rename
              </DropdownMenuItem>
              <DropdownMenuItem onSelect={onDuplicate} className="cursor-pointer">
                <CopyIcon aria-hidden className="size-4" /> Duplicate
              </DropdownMenuItem>
              <DropdownMenuItem onSelect={() => void downloadPdf()} className="cursor-pointer">
                <DownloadIcon aria-hidden className="size-4" /> Download PDF
              </DropdownMenuItem>
              <DropdownMenuItem onSelect={() => setConfirmingDelete(true)} className="cursor-pointer text-destructive">
                <Trash2Icon aria-hidden className="size-4" /> Delete…
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
        {renameError && <p className="text-xs text-destructive">{renameError}</p>}
        {pdfStatus && (
          <p role="status" className="text-xs text-muted-foreground">
            {pdfStatus}
          </p>
        )}
        <p className="text-xs text-muted-foreground">
          {plural(summary.pageEstimate, "page")} · {plural(summary.wordCount, "word")} · {formatEdited(summary.updatedAt)}
        </p>
        {chips.length > 0 && (
          <ul className="mt-1 flex flex-wrap gap-1.5" aria-label="Contains">
            {chips.map(({ Icon, label }) => (
              <li key={label} className="inline-flex h-[22px] items-center gap-1 rounded-full bg-muted px-2 text-[11.5px] text-muted-foreground">
                <Icon aria-hidden className="size-3" /> {label}
              </li>
            ))}
          </ul>
        )}
      </div>
      {confirmingDelete && (
        <ConfirmDialog
          title={`Delete “${summary.title}”?`}
          description="The document is deleted for good. Its images are removed too unless another document uses them."
          confirmLabel="Delete document"
          onCancel={() => setConfirmingDelete(false)}
          onConfirm={() => {
            setConfirmingDelete(false);
            onDelete();
          }}
        />
      )}
    </li>
  );
}
