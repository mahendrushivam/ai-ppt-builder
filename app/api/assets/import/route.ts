import { z } from "zod";
import { parseRequestBody } from "@/lib/request";
import { importPhoto } from "@/services/assets/openverse-photos";
import { errorResponse, requireUser } from "@/services/auth/guard";
import { getDb } from "@/services/db/client";

export const maxDuration = 30;

/** Copies an Openverse photo into the account, by its result id (never a URL: the server looks it up). */
export async function POST(request: Request): Promise<Response> {
  const auth = await requireUser(request);
  if (!auth.ok) return auth.response;
  const body = await parseRequestBody(request, z.object({ openverseId: z.string().max(64) }));
  if (!body.ok) return body.response;
  const result = await importPhoto(getDb(), auth.user.id, body.data.openverseId, request.signal);
  if (result.ok) return Response.json(result.asset, { status: 201 });
  const status = result.reason === "not_found" ? 404 : result.reason === "unavailable" ? 503 : result.reason === "unsupported" ? 415 : 413;
  return errorResponse(status, result.reason, result.message);
}
