import { errorResponse, requireUser } from "@/services/auth/guard";
import { listRuns } from "@/services/ai/run-history";
import { getDb, unavailableMessage } from "@/services/db/client";

/** AI activity for one of the user's decks (the Activity view): the last 20 runs, kept at most 7 days. */
export async function GET(request: Request, { params }: RouteContext<"/api/decks/[deckId]/runs">): Promise<Response> {
  const auth = await requireUser(request);
  if (!auth.ok) return auth.response;
  const { deckId } = await params;
  try {
    return Response.json({ runs: await listRuns(getDb(), auth.user.id, deckId) });
  } catch (error) {
    console.error("Listing AI runs failed:", error);
    return errorResponse(503, "unavailable", unavailableMessage("AI activity couldn't be loaded right now.", error));
  }
}
