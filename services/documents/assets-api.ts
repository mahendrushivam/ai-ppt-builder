/** The browser's client for /api/assets (images in the user's account). Failures come back as messages. */
export type UploadedAsset = { assetId: string; width: number; height: number; mimeType: string; attribution: string };
export type Photo = { id: string; title: string; thumbnail: string; creator: string; license: string; attribution: string; width: number | null; height: number | null };
type Result<T> = { ok: true; value: T } | { ok: false; message: string };

async function call<T>(path: string, init: RequestInit, fallback: string): Promise<Result<T>> {
  try {
    const response = await fetch(path, init);
    const body = (await response.json().catch(() => null)) as (T & { error?: { message?: string } }) | null;
    if (response.ok && body) return { ok: true, value: body };
    return { ok: false, message: body?.error?.message ?? fallback };
  } catch {
    return { ok: false, message: "You seem to be offline. Try again when you're back." };
  }
}

export const assetsApi = {
  upload(file: File): Promise<Result<UploadedAsset>> {
    const form = new FormData();
    form.set("file", file);
    return call("/api/assets", { method: "POST", body: form }, `${file.name} couldn't be uploaded.`);
  },
  async search(query: string): Promise<Result<Photo[]>> {
    const result = await call<{ results: Photo[] }>("/api/assets/search", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ query }) }, "The photo search isn't available right now.");
    return result.ok ? { ok: true, value: result.value.results } : result;
  },
  import(openverseId: string): Promise<Result<UploadedAsset>> {
    return call("/api/assets/import", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ openverseId }) }, "The photo couldn't be added.");
  },
};
