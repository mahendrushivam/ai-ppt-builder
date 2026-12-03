import { requireUser, errorResponse } from "@/services/auth/guard";
import { getDb, unavailableMessage } from "@/services/db/client";
import { listDecks } from "@/services/db/decks";

/** The signed-in user's presentations, most recently edited first, each with its saved version. */
export async function GET(request: Request): Promise<Response> {
  const auth = await requireUser(request);
  if (!auth.ok) return auth.response;
  try {
    return Response.json({ decks: await listDecks(getDb(), auth.user.id) });
  } catch (error) {
    console.error("Listing decks failed:", error);
    return errorResponse(503, "unavailable", unavailableMessage("Your presentations couldn't be loaded. Try again in a moment.", error));
  }
}
