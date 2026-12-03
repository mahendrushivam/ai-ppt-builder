"use client";

import { FileTextIcon, PlusIcon, SearchIcon } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { Button } from "@/design-system/components/button";
import { fieldClassName } from "@/design-system/components/field";
import { Notice } from "@/design-system/components/notice";
import { documentsApi } from "@/services/documents/api";
import { useCreateDocument } from "../hooks/use-create-document";
import type { DocumentSummary } from "../types";
import { DocumentCard } from "./DocumentCard";

const SORTS = { edited: "Last edited", created: "Created", name: "Name" } as const;
type Sort = keyof typeof SORTS;

/** All documents (mock P3-01): searched, sorted and paged on the server, 12 at a time (D34). */
export function DocumentsList() {
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState<Sort>("edited");
  const [items, setItems] = useState<DocumentSummary[]>([]);
  const [total, setTotal] = useState(0);
  const [nextOffset, setNextOffset] = useState<number | null>(null);
  const [status, setStatus] = useState<"loading" | "ready" | "error">("loading");
  const [message, setMessage] = useState<string | null>(null);
  const { create, creating, error: createError, clearError } = useCreateDocument();
  const request = useRef(0);

  const load = useCallback(async (offset: number, q: string, by: Sort) => {
    const id = ++request.current;
    if (offset === 0) setStatus("loading");
    const result = await documentsApi.list({ q, sort: by, offset });
    if (id !== request.current) return;
    if (!result.ok) {
      setStatus("error");
      setMessage(result.message);
      return;
    }
    setItems((current) => (offset === 0 ? result.items : [...current, ...result.items]));
    setTotal(result.total);
    setNextOffset(result.nextOffset);
    setStatus("ready");
  }, []);

  useEffect(() => {
    const timer = setTimeout(() => void load(0, query.trim(), sort), query ? 250 : 0);
    return () => clearTimeout(timer);
  }, [query, sort, load]);

  const replace = (summary: DocumentSummary, changes: Partial<DocumentSummary>) => setItems((current) => current.map((item) => (item.id === summary.id ? { ...item, ...changes } : item)));

  return (
    <main className="mx-auto w-full max-w-[1280px] px-6 pt-6 pb-12 md:px-9">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Documents</h1>
          <p className="mt-0.5 text-sm text-muted-foreground" aria-live="polite">
            {status === "loading" ? "Loading…" : query ? `${total} ${total === 1 ? "match" : "matches"}` : `${total} ${total === 1 ? "document" : "documents"}, saved to your account`}
          </p>
        </div>
        <Button variant="primary" onClick={() => void create()} disabled={creating}>
          <PlusIcon aria-hidden className="size-4" />
          {creating ? "Creating…" : "New document"}
        </Button>
      </div>

      {(createError || (status === "error" && message)) && (
        <div className="mt-4">
          <Notice tone="error" onDismiss={createError ? clearError : undefined}>
            {createError ?? message}
          </Notice>
        </div>
      )}

      <div className="mt-4 flex flex-wrap items-center gap-2.5">
        <label className="relative block w-full max-w-xs">
          <span className="sr-only">Search titles and text</span>
          <SearchIcon aria-hidden className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
          <input type="search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search titles and text" className={`${fieldClassName} h-9 pl-8`} />
        </label>
        <label className="ml-auto flex items-center gap-2 text-sm">
          <span className="text-muted-foreground">Sort</span>
          <select value={sort} onChange={(event) => setSort(event.target.value as Sort)} className={`${fieldClassName} h-9 w-auto`}>
            {Object.entries(SORTS).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </label>
      </div>

      {status === "loading" && items.length === 0 ? (
        <ul aria-busy="true" aria-label="Loading documents" className="mt-5 grid grid-cols-[repeat(auto-fill,minmax(240px,1fr))] gap-[18px]">
          {[0, 1, 2, 3].map((key) => (
            <li key={key} className="h-[290px] animate-pulse rounded-2xl border border-border bg-muted/50" />
          ))}
        </ul>
      ) : status === "ready" && items.length === 0 ? (
        <div className="mx-auto mt-16 flex max-w-sm flex-col items-center gap-3 text-center">
          <span className="inline-flex size-12 items-center justify-center rounded-2xl bg-primary/10 text-primary">
            <FileTextIcon aria-hidden className="size-6" />
          </span>
          {query ? (
            <>
              <h2 className="font-semibold">No documents match “{query}”</h2>
              <p className="text-sm text-muted-foreground">Try another word from the title or the text.</p>
            </>
          ) : (
            <>
              <h2 className="font-semibold">No documents yet</h2>
              <p className="text-sm text-muted-foreground">Write reports, memos and notes with images, tables and charts.</p>
              <Button variant="primary" size="sm" onClick={() => void create()} disabled={creating}>
                <PlusIcon aria-hidden className="size-4" /> New document
              </Button>
            </>
          )}
        </div>
      ) : (
        <ul aria-label="Documents" className="mt-5 grid grid-cols-[repeat(auto-fill,minmax(240px,1fr))] gap-[18px]">
          {items.map((summary) => (
            <DocumentCard
              key={summary.id}
              summary={summary}
              onRename={async (title) => {
                const result = await documentsApi.rename(summary.id, title, summary.version);
                if (result.ok) {
                  replace(summary, { title, version: result.version, updatedAt: new Date().toISOString() });
                  return null;
                }
                if ("kind" in result && result.kind === "conflict") {
                  void load(0, query.trim(), sort);
                  return "This document was changed somewhere else. The list has been refreshed; try again.";
                }
                return "message" in result ? result.message : "The document couldn't be renamed.";
              }}
              onDuplicate={async () => {
                const result = await documentsApi.duplicate(summary.id);
                if (result.ok) void load(0, query.trim(), sort);
                else setMessage(result.message);
              }}
              onDelete={async () => {
                setItems((current) => current.filter((item) => item.id !== summary.id));
                setTotal((count) => count - 1);
                if (!(await documentsApi.remove(summary.id))) {
                  setMessage("The document couldn't be deleted. Try again.");
                  setStatus("error");
                  void load(0, query.trim(), sort);
                }
              }}
            />
          ))}
        </ul>
      )}

      {nextOffset !== null && (
        <div className="mt-5 flex justify-center">
          <Button size="sm" onClick={() => void load(nextOffset, query.trim(), sort)}>
            Show more
          </Button>
        </div>
      )}
    </main>
  );
}
