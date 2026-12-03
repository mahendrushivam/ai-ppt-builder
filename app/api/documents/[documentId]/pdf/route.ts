import { z } from "zod";
import { errorResponse, requireUser } from "@/services/auth/guard";
import { getDb } from "@/services/db/client";
import { enqueueExport, exportOptionsSchema, RATE_LIMIT } from "@/services/db/pdf-exports-store";
import { readJson, unavailable } from "@/services/documents/routes";
import { kickPdfWorker } from "@/services/pdf/worker";

/**
 * Queues a PDF of the document's latest saved version for the background worker (D37). 202 with the export to poll;
 * an export already queued or running for this document is returned instead of a second one; 429 over the limit.
 */
export async function POST(request: Request, { params }: RouteContext<"/api/documents/[documentId]/pdf">): Promise<Response> {
  const auth = await requireUser(request);
  if (!auth.ok) return auth.response;
  const { documentId } = await params;
  const body = await readJson(request);
  if (!body.ok) return body.response;
  const options = exportOptionsSchema.safeParse(body.json ?? {});
  if (!options.success) return errorResponse(400, "invalid_request", z.prettifyError(options.error));
  try {
    const result = await enqueueExport(getDb(), auth.user.id, documentId, options.data);
    if (!result.ok) {
      return result.reason === "not_found"
        ? errorResponse(404, "not_found", "This document no longer exists.")
        : errorResponse(429, "rate_limited", `You can make ${RATE_LIMIT.count} PDFs every ${RATE_LIMIT.windowMinutes} minutes. Try again in a few minutes, or use Print.`);
    }
    kickPdfWorker(new URL(request.url).origin);
    return Response.json({ export: result.export, joined: result.joined }, { status: 202 });
  } catch (error) {
    return unavailable("The PDF couldn't be started", error);
  }
}
