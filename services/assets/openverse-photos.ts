import "server-only";
import { z } from "zod";
import { ASSET_LIMITS } from "@/features/documents/limits";
import type { Database } from "@/services/db/client";
import { type AddAssetResult, addAsset } from "@/services/db/assets-store";
import { OPENVERSE_IMAGES_URL } from "@/services/images/openverse";
import { fetchPublicBytes, PublicFetchError } from "./fetch-public";

/*
 * Photo search for the document image dialog (mock P3-04): a grid of Openverse results with licences that allow reuse,
 * and the import of one result INTO the account (D31). The browser sends a result's id, never a URL: the server looks
 * the result up at Openverse and downloads its image through the SSRF guard.
 */
const OPENVERSE_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const TIMEOUT_MS = 8000;

const resultSchema = z.object({
  id: z.string().regex(OPENVERSE_ID),
  title: z.string().nullish(),
  url: z.string(),
  thumbnail: z.string().nullish(),
  creator: z.string().nullish(),
  license: z.string().nullish(),
  license_version: z.string().nullish(),
  attribution: z.string().nullish(),
  width: z.number().nullish(),
  height: z.number().nullish(),
});

export type PhotoResult = { id: string; title: string; thumbnail: string; creator: string; license: string; attribution: string; width: number | null; height: number | null };
export type FetchJson = (url: string, signal: AbortSignal) => Promise<unknown>;

const defaultFetchJson: FetchJson = async (url, signal) => {
  const response = await fetch(url, { headers: { Accept: "application/json" }, signal: AbortSignal.any([signal, AbortSignal.timeout(TIMEOUT_MS)]) });
  if (!response.ok) throw new Error(`Openverse answered ${response.status}`);
  return response.json();
};

const toResult = (raw: z.infer<typeof resultSchema>): PhotoResult | null =>
  raw.thumbnail?.startsWith("https://") || raw.url.startsWith("https://")
    ? {
        id: raw.id,
        title: (raw.title ?? "Untitled").slice(0, 120),
        thumbnail: raw.thumbnail?.startsWith("https://") ? raw.thumbnail : raw.url,
        creator: (raw.creator ?? "").slice(0, 120),
        license: `${(raw.license ?? "").toUpperCase()} ${raw.license_version ?? ""}`.trim(),
        attribution: (raw.attribution ?? "").slice(0, 500),
        width: raw.width ?? null,
        height: raw.height ?? null,
      }
    : null;

export async function searchPhotos(query: string, signal: AbortSignal, fetchJson: FetchJson = defaultFetchJson): Promise<PhotoResult[] | null> {
  const url = new URL(OPENVERSE_IMAGES_URL);
  url.search = new URLSearchParams({ q: query.trim().toLowerCase(), page_size: "12", mature: "false", license_type: "commercial,modification" }).toString();
  try {
    const parsed = z.object({ results: z.array(z.unknown()) }).parse(await fetchJson(url.toString(), signal));
    return parsed.results.flatMap((raw) => {
      const result = resultSchema.safeParse(raw);
      const photo = result.success ? toResult(result.data) : null;
      return photo ? [photo] : [];
    });
  } catch (error) {
    signal.throwIfAborted();
    console.error("Openverse photo search failed:", error);
    return null;
  }
}

export type ImportResult = AddAssetResult | { ok: false; reason: "not_found" | "unavailable"; message: string };

export async function importPhoto(
  db: Database,
  userId: string,
  openverseId: string,
  signal: AbortSignal,
  deps: { fetchJson?: FetchJson; fetchBytes?: (url: string) => Promise<Buffer> } = {},
): Promise<ImportResult> {
  if (!OPENVERSE_ID.test(openverseId)) return { ok: false, reason: "not_found", message: "That photo wasn't found." };
  let photo: z.infer<typeof resultSchema>;
  try {
    photo = resultSchema.parse(await (deps.fetchJson ?? defaultFetchJson)(new URL(`${openverseId}/`, OPENVERSE_IMAGES_URL).toString(), signal));
  } catch (error) {
    signal.throwIfAborted();
    console.error("Looking up an Openverse photo failed:", error);
    return { ok: false, reason: "unavailable", message: "The photo service isn't available right now. Try again in a moment." };
  }
  let bytes: Buffer;
  try {
    bytes = await (deps.fetchBytes ?? ((url) => fetchPublicBytes(url, { maxBytes: ASSET_LIMITS.bytes })))(photo.url);
  } catch (error) {
    console.error("Downloading an Openverse photo failed:", error);
    return { ok: false, reason: "unavailable", message: error instanceof PublicFetchError ? error.message : "The photo couldn't be downloaded. Try another one." };
  }
  const attribution = photo.attribution ?? [photo.title, photo.creator && `by ${photo.creator}`, photo.license && `${photo.license.toUpperCase()} ${photo.license_version ?? ""}`].filter(Boolean).join(", ");
  return addAsset(db, userId, bytes, { kind: "openverse", sourceUrl: `https://openverse.org/image/${photo.id}`, attribution });
}
