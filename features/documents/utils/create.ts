import type { Doc } from "../types";

export function createDocumentId(): string {
  return `doc_${crypto.randomUUID().replaceAll("-", "").slice(0, 12)}`;
}

export const UNTITLED_DOCUMENT = "Untitled document";

/** A new blank document: A4, portrait, Normal margins, page numbers in the footer (review 3). */
export function newDocument({ id = createDocumentId(), title = UNTITLED_DOCUMENT, now = new Date() }: { id?: string; title?: string; now?: Date } = {}): Doc {
  const iso = now.toISOString();
  return {
    id,
    title,
    settings: {
      pageSize: "A4",
      orientation: "portrait",
      margins: "normal",
      header: { left: "", right: "", skipFirstPage: true },
      footer: { left: "", pageNumbers: "n-of-total" },
    },
    content: { type: "doc", content: [{ type: "paragraph" }] },
    createdAt: iso,
    updatedAt: iso,
  };
}
