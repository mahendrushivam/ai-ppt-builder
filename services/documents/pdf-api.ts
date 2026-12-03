/** The browser's client for PDF exports (queued for the background worker, then polled). */
export type ExportView = { id: string; status: "queued" | "running" | "succeeded" | "failed" | "cancelled"; pageCount: number | null; byteSize: number | null; documentVersion: number | null; error: string | null; downloadable: boolean };
type Result<T> = { ok: true; value: T } | { ok: false; message: string };

async function call<T>(path: string, init?: RequestInit): Promise<Result<T>> {
  try {
    const response = await fetch(path, init);
    const body = (await response.json().catch(() => null)) as (T & { error?: { message?: string } }) | null;
    if (response.ok && body) return { ok: true, value: body };
    return { ok: false, message: body?.error?.message ?? "The PDF couldn't be made. Try again, or use Print." };
  } catch {
    return { ok: false, message: "You seem to be offline. Try again when you're back." };
  }
}

export const pdfApi = {
  async start(documentId: string, options: { bookmarks: boolean }): Promise<Result<ExportView>> {
    const result = await call<{ export: ExportView }>(`/api/documents/${documentId}/pdf`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(options) });
    return result.ok ? { ok: true, value: result.value.export } : result;
  },
  async status(exportId: string): Promise<Result<ExportView>> {
    const result = await call<{ export: ExportView }>(`/api/pdf-exports/${exportId}`);
    return result.ok ? { ok: true, value: result.value.export } : result;
  },
  fileUrl: (exportId: string, inline = false) => `/api/pdf-exports/${exportId}/file${inline ? "?inline=1" : ""}`,
};

/** Starts an export and polls until it's done (or `signal` aborts). Calls `onUpdate` with each status. */
export async function runExport(documentId: string, options: { bookmarks: boolean }, onUpdate: (view: ExportView) => void, signal: AbortSignal): Promise<Result<ExportView>> {
  const started = await pdfApi.start(documentId, options);
  if (!started.ok) return started;
  let view = started.value;
  onUpdate(view);
  const deadline = Date.now() + 3 * 60 * 1000;
  while (view.status === "queued" || view.status === "running") {
    if (signal.aborted) return { ok: false, message: "Stopped." };
    if (Date.now() > deadline) return { ok: false, message: "The PDF is taking too long. Try again later, or use Print." };
    await new Promise((resolve) => setTimeout(resolve, 700));
    const next = await pdfApi.status(view.id);
    if (!next.ok) return next;
    view = next.value;
    onUpdate(view);
  }
  return view.status === "succeeded" ? { ok: true, value: view } : { ok: false, message: view.error ?? "The PDF couldn't be made. Try again, or use Print." };
}

/** Saves a URL as a file (the PDF's own name comes from its Content-Disposition). */
export function downloadUrl(url: string) {
  const link = document.createElement("a");
  link.href = url;
  link.download = "";
  document.body.append(link);
  link.click();
  link.remove();
}
