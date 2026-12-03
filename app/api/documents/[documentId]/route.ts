import { z } from "zod";
import { errorResponse, requireUser } from "@/services/auth/guard";
import { getDb } from "@/services/db/client";
import { deleteDocument, getDocument, saveDocument } from "@/services/db/documents-store";
import { readJson, renameRequestSchema, saveFailure, saveRequestSchema, unavailable, validDocument } from "@/services/documents/routes";

type Context = RouteContext<"/api/documents/[documentId]">;
const by = (user: { id: string; name: string }) => ({ id: user.id, name: user.name });

export async function GET(request: Request, { params }: Context): Promise<Response> {
  const auth = await requireUser(request);
  if (!auth.ok) return auth.response;
  const { documentId } = await params;
  try {
    const stored = await getDocument(getDb(), auth.user.id, documentId);
    return stored ? Response.json(stored) : errorResponse(404, "not_found", "This document doesn't exist, or belongs to another account.");
  } catch (error) {
    return unavailable("The document couldn't be loaded", error);
  }
}

/** Saves a new version. 409 with the saved copy when it changed since `baseVersion`. */
export async function PUT(request: Request, { params }: Context): Promise<Response> {
  const auth = await requireUser(request);
  if (!auth.ok) return auth.response;
  const { documentId } = await params;
  const body = await readJson(request);
  if (!body.ok) return body.response;
  const parsed = saveRequestSchema.safeParse(body.json);
  if (!parsed.success) return errorResponse(400, "invalid_request", z.prettifyError(parsed.error));
  const valid = validDocument(parsed.data.document, documentId);
  if (!valid.ok) return valid.response;
  try {
    const result = await saveDocument(getDb(), by(auth.user), valid.document, parsed.data.baseVersion, { pageHint: parsed.data.pages });
    return result.ok ? Response.json({ version: result.version }) : saveFailure(result);
  } catch (error) {
    return unavailable("Your changes couldn't be saved right now", error);
  }
}

/** Renames (the list's Rename): a save of the current document with a new title. */
export async function PATCH(request: Request, { params }: Context): Promise<Response> {
  const auth = await requireUser(request);
  if (!auth.ok) return auth.response;
  const { documentId } = await params;
  const body = await readJson(request);
  if (!body.ok) return body.response;
  const parsed = renameRequestSchema.safeParse(body.json);
  if (!parsed.success) return errorResponse(400, "invalid_request", z.prettifyError(parsed.error));
  try {
    const db = getDb();
    const current = await getDocument(db, auth.user.id, documentId);
    if (!current) return errorResponse(404, "not_found", "This document no longer exists.");
    const renamed = { ...current.document, title: parsed.data.title, updatedAt: new Date().toISOString() };
    const result = await saveDocument(db, by(auth.user), renamed, parsed.data.baseVersion);
    return result.ok ? Response.json({ version: result.version, document: renamed }) : saveFailure(result);
  } catch (error) {
    return unavailable("The document couldn't be renamed", error);
  }
}

export async function DELETE(request: Request, { params }: Context): Promise<Response> {
  const auth = await requireUser(request);
  if (!auth.ok) return auth.response;
  const { documentId } = await params;
  try {
    await deleteDocument(getDb(), auth.user.id, documentId);
    return new Response(null, { status: 204 });
  } catch (error) {
    return unavailable("The document couldn't be deleted", error);
  }
}
