import { errorResponse, requireUser } from "@/services/auth/guard";
import { getDb } from "@/services/db/client";
import { readRunFor } from "@/services/evals/runs";

/** One evaluation run with every result, its summary and the change since the previous run (Phase 2, M6). */
export async function GET(request: Request, { params }: RouteContext<"/api/evals/runs/[runId]">): Promise<Response> {
  const auth = await requireUser(request);
  if (!auth.ok) return auth.response;
  const { runId } = await params;
  const run = await readRunFor(getDb(), runId, auth.user.id);
  return run ? Response.json(run) : errorResponse(404, "not_found", "This evaluation run doesn't exist.");
}
