import { z } from "zod";
import { parseRequestBody } from "@/lib/request";
import { searchPhotos } from "@/services/assets/openverse-photos";
import { errorResponse, requireUser } from "@/services/auth/guard";

export const maxDuration = 30;

/** Free photos for the image dialog: up to 12 Openverse results whose licences allow reuse. */
export async function POST(request: Request): Promise<Response> {
  const auth = await requireUser(request);
  if (!auth.ok) return auth.response;
  const body = await parseRequestBody(request, z.object({ query: z.string().trim().min(1).max(100) }));
  if (!body.ok) return body.response;
  try {
    const results = await searchPhotos(body.data.query, request.signal);
    return results ? Response.json({ results }) : errorResponse(503, "unavailable", "The photo search isn't available right now. Try again in a moment.");
  } catch (error) {
    if (request.signal.aborted) return new Response(null, { status: 499 });
    throw error;
  }
}
