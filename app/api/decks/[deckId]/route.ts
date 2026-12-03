import { z } from "zod";
import { deckSchema } from "@/features/deck/utils/schema";
import { errorResponse, requireUser } from "@/services/auth/guard";
import { getDb, unavailableMessage } from "@/services/db/client";
import { deleteDeck, saveDeck } from "@/services/db/decks";
import { EDIT_SOURCES } from "@/services/db/schema";

/** Saves are whole decks; this keeps one request from being unreasonably large. */
const MAX_BODY_BYTES = 2 * 1024 * 1024;

const saveRequestSchema = z.object({
  deck: deckSchema,
  /** The version this save is based on; null creates the deck. */
  baseVersion: z.int().min(0).nullable(),
  /** Whether the change being saved was made by hand or by the AI (chat or generation). */
  source: z.enum(EDIT_SOURCES).default("manual"),
  /** For a new deck: started blank ("manual") or from an AI prompt ("ai"). Defaults to `source`. */
  createdWith: z.enum(EDIT_SOURCES).optional(),
});

const UNAVAILABLE = "Your changes couldn't be saved right now. They'll be retried.";

/** Creates or replaces one of the user's decks. 409 (with the saved copy) when it changed since `baseVersion`. */
export async function PUT(request: Request, { params }: RouteContext<"/api/decks/[deckId]">): Promise<Response> {
  const auth = await requireUser(request);
  if (!auth.ok) return auth.response;
  const { deckId } = await params;

  const text = await request.text();
  if (text.length > MAX_BODY_BYTES) return errorResponse(413, "too_large", "This presentation is too large to save.");
  let json: unknown;
  try {
    json = JSON.parse(text);
  } catch {
    return errorResponse(400, "invalid_request", "The request body must be JSON.");
  }
  const parsed = saveRequestSchema.safeParse(json);
  if (!parsed.success) return errorResponse(400, "invalid_request", z.prettifyError(parsed.error).slice(0, 500));
  if (parsed.data.deck.id !== deckId) return errorResponse(400, "invalid_request", "The deck id doesn't match the URL.");

  try {
    const by = { id: auth.user.id, name: auth.user.name };
    const result = await saveDeck(getDb(), by, parsed.data.deck, parsed.data.baseVersion, parsed.data.source, parsed.data.createdWith ?? parsed.data.source);
    if (result.ok) return Response.json({ version: result.version, meta: result.meta });
    if (result.reason === "not_found") return errorResponse(404, "not_found", "This presentation no longer exists.");
    return Response.json(
      {
        error: { code: "conflict", message: "This presentation was changed somewhere else.", retryable: false },
        current: result.current,
      },
      { status: 409 },
    );
  } catch (error) {
    console.error("Saving a deck failed:", error);
    return errorResponse(503, "unavailable", unavailableMessage(UNAVAILABLE, error));
  }
}

export async function DELETE(request: Request, { params }: RouteContext<"/api/decks/[deckId]">): Promise<Response> {
  const auth = await requireUser(request);
  if (!auth.ok) return auth.response;
  const { deckId } = await params;
  try {
    await deleteDeck(getDb(), auth.user.id, deckId);
    return new Response(null, { status: 204 });
  } catch (error) {
    console.error("Deleting a deck failed:", error);
    return errorResponse(503, "unavailable", unavailableMessage("This presentation couldn't be deleted right now. Try again.", error));
  }
}
