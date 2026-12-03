import "server-only";
import { createHash, randomUUID } from "node:crypto";
import { and, eq, lt, notExists, sql } from "drizzle-orm";
import { ASSET_LIMITS } from "@/features/documents/limits";
import { sniffImage } from "@/services/assets/sniff";
import type { Database } from "./client";
import { assets, documentAssets } from "./schema";

/*
 * Images in the user's account (P3-M4, review 3: stored in the database). The type and size come from the bytes; the
 * same file uploaded twice is stored once; a user has a 200 MB quota; only the owner can read an image.
 */
export type StoredAsset = { assetId: string; width: number; height: number; mimeType: string; attribution: string };
export type AddAssetResult = { ok: true; asset: StoredAsset } | { ok: false; reason: "unsupported" | "too_large" | "quota"; message: string };

export function newAssetId(): string {
  return `asset_${randomUUID().replaceAll("-", "").slice(0, 16)}`;
}

export async function addAsset(
  db: Database,
  userId: string,
  bytes: Buffer,
  source: { kind: "upload" } | { kind: "openverse"; sourceUrl: string; attribution: string },
): Promise<AddAssetResult> {
  if (bytes.length > ASSET_LIMITS.bytes) return { ok: false, reason: "too_large", message: `Images can be up to ${ASSET_LIMITS.bytes / 1024 / 1024} MB; this one is ${(bytes.length / 1024 / 1024).toFixed(1)} MB.` };
  const sniffed = sniffImage(bytes);
  if (!sniffed) return { ok: false, reason: "unsupported", message: "This file can't be used. Use a PNG, JPEG, WebP or GIF image." };
  const sha256 = createHash("sha256").update(bytes).digest("hex");
  const attribution = source.kind === "openverse" ? source.attribution.slice(0, 500) : "";

  const [existing] = await db.select().from(assets).where(and(eq(assets.userId, userId), eq(assets.sha256, sha256))).limit(1);
  if (existing) return { ok: true, asset: { assetId: existing.id, width: existing.width, height: existing.height, mimeType: existing.mimeType, attribution: existing.attribution } };

  const [{ used }] = await db.select({ used: sql<number>`coalesce(sum(${assets.byteSize}), 0)`.mapWith(Number) }).from(assets).where(eq(assets.userId, userId));
  if (used + bytes.length > ASSET_LIMITS.quotaBytes) return { ok: false, reason: "quota", message: "Your account's image space (200 MB) is full. Delete documents you no longer need." };

  const id = newAssetId();
  const [row] = await db
    .insert(assets)
    .values({
      id,
      userId,
      mimeType: sniffed.mimeType,
      byteSize: bytes.length,
      sha256,
      width: sniffed.width,
      height: sniffed.height,
      bytes,
      source: source.kind,
      sourceUrl: source.kind === "openverse" ? source.sourceUrl : null,
      attribution,
    })
    .onConflictDoNothing({ target: [assets.userId, assets.sha256] })
    .returning();
  if (!row) {
    // The same file was added at the same moment (another tab): use that one.
    const [raced] = await db.select().from(assets).where(and(eq(assets.userId, userId), eq(assets.sha256, sha256))).limit(1);
    return { ok: true, asset: { assetId: raced.id, width: raced.width, height: raced.height, mimeType: raced.mimeType, attribution: raced.attribution } };
  }
  return { ok: true, asset: { assetId: row.id, width: row.width, height: row.height, mimeType: row.mimeType, attribution: row.attribution } };
}

/** The image's bytes, only for its owner (another user's image looks missing). */
export async function readAsset(db: Database, userId: string, assetId: string): Promise<{ bytes: Buffer; mimeType: string } | null> {
  const [row] = await db
    .select({ bytes: assets.bytes, mimeType: assets.mimeType })
    .from(assets)
    .where(and(eq(assets.id, assetId), eq(assets.userId, userId)))
    .limit(1);
  return row?.bytes ? { bytes: row.bytes, mimeType: row.mimeType } : null;
}

/** Retention: images no document has used, older than a day (another tab may have just inserted one). */
export async function deleteUnusedAssets(db: Database, olderThanMs = 24 * 60 * 60 * 1000): Promise<number> {
  const deleted = await db
    .delete(assets)
    .where(and(lt(assets.createdAt, new Date(Date.now() - olderThanMs)), notExists(db.select({ one: sql`1` }).from(documentAssets).where(eq(documentAssets.assetId, assets.id)))))
    .returning({ id: assets.id });
  return deleted.length;
}

/** An image for the print page (D39): only one the token's document uses, and only for that document's owner. */
export async function readAssetForDocument(db: Database, userId: string, documentId: string, assetId: string): Promise<{ bytes: Buffer; mimeType: string } | null> {
  const [row] = await db
    .select({ bytes: assets.bytes, mimeType: assets.mimeType })
    .from(assets)
    .innerJoin(documentAssets, and(eq(documentAssets.assetId, assets.id), eq(documentAssets.documentId, documentId), eq(documentAssets.userId, userId)))
    .where(and(eq(assets.id, assetId), eq(assets.userId, userId)))
    .limit(1);
  return row?.bytes ? { bytes: row.bytes, mimeType: row.mimeType } : null;
}
