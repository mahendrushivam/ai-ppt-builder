import { createDocumentId } from "@/features/documents/utils/create";
import { errorResponse, requireUser } from "@/services/auth/guard";
import { getDb } from "@/services/db/client";
import { duplicateDocument } from "@/services/db/documents-store";
import { unavailable } from "@/services/documents/routes";

/** A copy of the document ("Copy of …"), sharing its images. */
export async function POST(request: Request, { params }: RouteContext<"/api/documents/[documentId]/duplicate">): Promise<Response> {
  const auth = await requireUser(request);
  if (!auth.ok) return auth.response;
  const { documentId } = await params;
  try {
    const copy = await duplicateDocument(getDb(), { id: auth.user.id, name: auth.user.name }, documentId, createDocumentId());
    return copy ? Response.json(copy, { status: 201 }) : errorResponse(404, "not_found", "This document no longer exists.");
  } catch (error) {
    return unavailable("The document couldn't be duplicated", error);
  }
}
