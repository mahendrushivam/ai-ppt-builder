import "server-only";
import { z } from "zod";
import { DOCUMENT_LIMITS } from "@/features/documents/limits";
import { parseDocument } from "@/features/documents/schema";
import type { Doc } from "@/features/documents/types";
import { errorResponse } from "@/services/auth/guard";
import { unavailableMessage } from "@/services/db/client";
import type { SaveDocumentResult } from "@/services/db/documents-store";

/** Whole documents are saved; this keeps one request bounded (the document itself is at most 2 MB of JSON). */
const MAX_BODY_BYTES = 2_500_000;

/** Reads a JSON body of bounded size. */
export async function readJson(request: Request): Promise<{ ok: true; json: unknown } | { ok: false; response: Response }> {
  const text = await request.text();
  if (text.length > MAX_BODY_BYTES) return { ok: false, response: errorResponse(413, "too_large", "This document is too large to save.") };
  try {
    return { ok: true, json: JSON.parse(text) };
  } catch {
    return { ok: false, response: errorResponse(400, "invalid_request", "The request body must be JSON.") };
  }
}

export function validDocument(input: unknown, expectedId?: string): { ok: true; document: Doc } | { ok: false; response: Response } {
  const parsed = parseDocument(input);
  if (!parsed.ok) return { ok: false, response: errorResponse(400, "invalid_document", parsed.message) };
  if (expectedId && parsed.doc.id !== expectedId) return { ok: false, response: errorResponse(400, "invalid_request", "The document id doesn't match the URL.") };
  if (JSON.stringify(parsed.doc).length > DOCUMENT_LIMITS.jsonBytes) return { ok: false, response: errorResponse(413, "too_large", "This document is too large to save.") };
  return { ok: true, document: parsed.doc };
}

export const saveRequestSchema = z.object({
  document: z.unknown(),
  baseVersion: z.int().min(0),
  /** The editor's measured page count (display only; the limit is checked on the server's estimate, D42). */
  pages: z.int().min(1).max(1000).optional(),
});

export const renameRequestSchema = z.object({
  title: z.string().trim().min(1).max(DOCUMENT_LIMITS.title),
  baseVersion: z.int().min(0),
});

/** The response for a save that didn't go through. */
export function saveFailure(result: Exclude<SaveDocumentResult, { ok: true }>): Response {
  switch (result.reason) {
    case "conflict":
      return Response.json(
        { error: { code: "conflict", message: "This document was changed somewhere else.", retryable: false }, current: result.current },
        { status: 409 },
      );
    case "not_found":
      return errorResponse(404, "not_found", "This document no longer exists.");
    case "too_long":
      return errorResponse(413, "too_long", result.message);
    case "unknown_images":
      return errorResponse(400, "unknown_images", "The document uses images that aren't in your account.", { assetIds: result.assetIds });
  }
}

export function unavailable(message: string, error: unknown): Response {
  console.error(`${message}:`, error);
  return errorResponse(503, "unavailable", unavailableMessage(`${message}. Try again in a moment.`, error));
}
