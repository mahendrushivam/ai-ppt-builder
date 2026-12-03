import type { Doc, DocumentSummary } from "@/features/documents/types";

/*
 * The browser's client for /api/documents. Failures come back as values (never thrown), so the sync and the list can
 * show them; only an aborted request throws.
 */
export type SaveOutcome =
  | { ok: true; version: number }
  | { ok: false; kind: "conflict"; current: { document: Doc; version: number } | null }
  | { ok: false; kind: "too_long" | "invalid" | "not_found" | "unauthenticated"; message: string }
  | { ok: false; kind: "network" | "server"; message: string };

async function send(method: string, path: string, body?: unknown): Promise<Response | null> {
  try {
    return await fetch(path, { method, headers: body === undefined ? undefined : { "Content-Type": "application/json" }, body: body === undefined ? undefined : JSON.stringify(body) });
  } catch {
    return null;
  }
}

async function errorMessage(response: Response, fallback: string): Promise<{ message: string; body: Record<string, unknown> | null }> {
  const body = (await response.json().catch(() => null)) as Record<string, unknown> | null;
  const error = body?.error as { message?: string } | undefined;
  return { message: error?.message ?? fallback, body };
}

async function toOutcome(response: Response | null): Promise<SaveOutcome> {
  if (!response) return { ok: false, kind: "network", message: "You seem to be offline. Your changes are kept and will be saved when you're back." };
  if (response.ok) return { ok: true, version: ((await response.json()) as { version: number }).version };
  const { message, body } = await errorMessage(response, "Your changes couldn't be saved.");
  if (response.status === 409) return { ok: false, kind: "conflict", current: (body?.current as { document: Doc; version: number } | null) ?? null };
  if (response.status === 413 && (body?.error as { code?: string })?.code === "too_long") return { ok: false, kind: "too_long", message };
  if (response.status === 400 || response.status === 413) return { ok: false, kind: "invalid", message };
  if (response.status === 404) return { ok: false, kind: "not_found", message };
  if (response.status === 401) return { ok: false, kind: "unauthenticated", message };
  return { ok: false, kind: "server", message };
}

export const documentsApi = {
  async create(document: Doc): Promise<SaveOutcome> {
    return toOutcome(await send("POST", "/api/documents", { document }));
  },
  async save(document: Doc, baseVersion: number, pages?: number): Promise<SaveOutcome> {
    return toOutcome(await send("PUT", `/api/documents/${document.id}`, { document, baseVersion, pages }));
  },
  async get(id: string): Promise<{ ok: true; document: Doc; version: number } | { ok: false; status: number; message: string }> {
    const response = await send("GET", `/api/documents/${id}`);
    if (!response) return { ok: false, status: 0, message: "You seem to be offline." };
    if (!response.ok) return { ok: false, status: response.status, ...(await errorMessage(response, "The document couldn't be loaded.")) };
    return { ok: true, ...((await response.json()) as { document: Doc; version: number }) };
  },
  async list(query: { q?: string; sort?: string; offset?: number }): Promise<{ ok: true; items: DocumentSummary[]; total: number; nextOffset: number | null } | { ok: false; message: string }> {
    const params = new URLSearchParams();
    if (query.q) params.set("q", query.q);
    if (query.sort) params.set("sort", query.sort);
    if (query.offset) params.set("offset", String(query.offset));
    const response = await send("GET", `/api/documents?${params}`);
    if (!response) return { ok: false, message: "You seem to be offline." };
    if (!response.ok) return { ok: false, ...(await errorMessage(response, "Your documents couldn't be loaded.")) };
    return { ok: true, ...((await response.json()) as { items: DocumentSummary[]; total: number; nextOffset: number | null }) };
  },
  async rename(id: string, title: string, baseVersion: number): Promise<SaveOutcome> {
    return toOutcome(await send("PATCH", `/api/documents/${id}`, { title, baseVersion }));
  },
  async duplicate(id: string): Promise<{ ok: true; document: Doc } | { ok: false; message: string }> {
    const response = await send("POST", `/api/documents/${id}/duplicate`);
    if (!response?.ok) return { ok: false, message: response ? (await errorMessage(response, "The document couldn't be duplicated.")).message : "You seem to be offline." };
    return { ok: true, document: ((await response.json()) as { document: Doc }).document };
  },
  async remove(id: string): Promise<boolean> {
    const response = await send("DELETE", `/api/documents/${id}`);
    return Boolean(response?.ok);
  },
};
