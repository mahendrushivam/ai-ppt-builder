import { evalRunRequestSchema } from "@/features/evals/schema";
import { parseRequestBody } from "@/lib/request";
import { errorResponse, requireUser } from "@/services/auth/guard";
import { getDb } from "@/services/db/client";
import { listRunsFor, startEvalRun } from "@/services/evals/runs";

/*
 * Evaluation runs (Phase 2, M6). GET lists the latest runs for the dashboard (every signed-in user sees every run:
 * the data is synthetic). POST queues a run with the server's configuration: 202 with its id; 409 when the user
 * already has one queued or running; 429 when the queue is full.
 */

export async function GET(request: Request): Promise<Response> {
  const auth = await requireUser(request);
  if (!auth.ok) return auth.response;
  return Response.json({ runs: await listRunsFor(getDb(), auth.user.id) });
}

export async function POST(request: Request): Promise<Response> {
  const auth = await requireUser(request);
  if (!auth.ok) return auth.response;
  const body = await parseRequestBody(request, evalRunRequestSchema);
  if (!body.ok) return body.response;

  const outcome = await startEvalRun(getDb(), auth.user.id, body.data);
  if (!outcome.ok) return errorResponse(outcome.status, outcome.status === 409 ? "run_active" : outcome.status === 429 ? "queue_full" : "invalid_run", outcome.message);
  return Response.json({ id: outcome.id }, { status: 202 });
}
