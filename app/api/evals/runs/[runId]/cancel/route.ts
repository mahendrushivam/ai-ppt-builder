import { errorResponse, requireUser } from "@/services/auth/guard";
import { getDb } from "@/services/db/client";
import { cancelRunFor } from "@/services/evals/runs";

/** Cancels the signed-in user's own queued or running evaluation run (Phase 2, M6). Results so far are kept. */
export async function POST(request: Request, { params }: RouteContext<"/api/evals/runs/[runId]/cancel">): Promise<Response> {
  const auth = await requireUser(request);
  if (!auth.ok) return auth.response;
  const { runId } = await params;
  const cancelled = await cancelRunFor(getDb(), runId, auth.user.id);
  return cancelled ? Response.json({ cancelled: true }) : errorResponse(404, "not_found", "There's no queued or running evaluation of yours with this id.");
}
