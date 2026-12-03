import { z } from "zod";
import { errorResponse, requireUser } from "@/services/auth/guard";
import { getDb } from "@/services/db/client";
import { createDocument, listDocuments } from "@/services/db/documents-store";
import { readJson, saveFailure, unavailable, validDocument } from "@/services/documents/routes";

const listQuerySchema = z.object({
  q: z.string().max(200).optional(),
  sort: z.enum(["edited", "created", "name"]).default("edited"),
  offset: z.coerce.number().int().min(0).max(100_000).default(0),
});

/** The signed-in user's documents: metadata and a preview, 12 at a time, searched and sorted on the server. */
export async function GET(request: Request): Promise<Response> {
  const auth = await requireUser(request);
  if (!auth.ok) return auth.response;
  const query = listQuerySchema.safeParse(Object.fromEntries(new URL(request.url).searchParams));
  if (!query.success) return errorResponse(400, "invalid_request", z.prettifyError(query.error));
  try {
    return Response.json(await listDocuments(getDb(), auth.user.id, query.data));
  } catch (error) {
    return unavailable("Your documents couldn't be loaded", error);
  }
}

/** Creates a document from the one the browser made (`newDocument`), so its id is known before the first save. */
export async function POST(request: Request): Promise<Response> {
  const auth = await requireUser(request);
  if (!auth.ok) return auth.response;
  const body = await readJson(request);
  if (!body.ok) return body.response;
  const valid = validDocument((body.json as { document?: unknown } | null)?.document);
  if (!valid.ok) return valid.response;
  try {
    const result = await createDocument(getDb(), { id: auth.user.id, name: auth.user.name }, valid.document);
    return result.ok ? Response.json({ version: result.version }, { status: 201 }) : saveFailure(result);
  } catch (error) {
    return unavailable("The document couldn't be created", error);
  }
}
