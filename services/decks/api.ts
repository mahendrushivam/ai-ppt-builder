import { z } from "zod";
import type { Deck } from "@/features/deck/types";
import { deckSchema } from "@/features/deck/utils/schema";

/*
 * The browser side of `/api/decks`. Responses are validated like any other network input; a deck
 * that fails validation is left out of the list rather than breaking it.
 */

export type EditSource = "manual" | "ai";
const personSchema = z.object({ id: z.string(), name: z.string().max(80) });
export type Person = z.infer<typeof personSchema>;
const metaSchema = z.object({
  createdBy: personSchema.nullable(),
  updatedBy: personSchema.nullable(),
  createdWith: z.enum(["manual", "ai"]),
  lastEditSource: z.enum(["manual", "ai"]),
});
/** Who created and last changed a deck (a person, or null for a former member), and whether by hand or with the AI. */
export type DeckMeta = z.infer<typeof metaSchema>;

export type StoredDeck = { deck: Deck; version: number; meta: DeckMeta };

export const SESSION_ENDED_MESSAGE = "Your session has ended. Sign in again to keep saving your changes.";

const storedDeckSchema = z.object({ deck: deckSchema, version: z.int().min(0), meta: metaSchema });
const errorBodySchema = z.object({ error: z.object({ message: z.string().max(500) }) });

export type LoadResult = { ok: true; decks: StoredDeck[]; skipped: number } | { ok: false; message: string };

export async function fetchDecks(signal?: AbortSignal): Promise<LoadResult> {
  let response: Response;
  try {
    response = await fetch("/api/decks", { signal, cache: "no-store" });
  } catch {
    return { ok: false, message: "Your presentations couldn't be loaded. Check your connection and reload the page." };
  }
  const body: unknown = await response.json().catch(() => null);
  if (!response.ok) return { ok: false, message: response.status === 401 ? SESSION_ENDED_MESSAGE : errorMessage(body) };

  const list = z.object({ decks: z.array(z.unknown()) }).safeParse(body);
  if (!list.success) return { ok: false, message: "Your presentations couldn't be loaded. Reload the page to try again." };
  const decks = list.data.decks.flatMap((candidate) => {
    const parsed = storedDeckSchema.safeParse(candidate);
    return parsed.success ? [parsed.data] : [];
  });
  return { ok: true, decks, skipped: list.data.decks.length - decks.length };
}

export type SaveResult =
  | { ok: true; version: number; meta: DeckMeta }
  | { ok: false; reason: "conflict"; current: StoredDeck | null }
  | { ok: false; reason: "not_found" | "unauthorized" | "rejected" | "failed"; message: string };

/** Creates (`baseVersion` null) or replaces a deck. `failed` is worth retrying; `rejected` isn't. */
export type SaveOptions = {
  /** Whether the change being saved was made by hand or by the AI. */
  source?: EditSource;
  /** For a new deck: started blank or from an AI prompt. */
  createdWith?: EditSource;
  keepalive?: boolean;
};

export async function saveDeckRemote(deck: Deck, baseVersion: number | null, options: SaveOptions = {}): Promise<SaveResult> {
  let response: Response;
  try {
    response = await fetch(`/api/decks/${encodeURIComponent(deck.id)}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ deck, baseVersion, source: options.source ?? "manual", createdWith: options.createdWith }),
      keepalive: options.keepalive,
    });
  } catch {
    return { ok: false, reason: "failed", message: "Couldn't reach the server." };
  }
  const body: unknown = await response.json().catch(() => null);
  if (response.ok) {
    const parsed = z.object({ version: z.int().min(0), meta: metaSchema }).safeParse(body);
    return parsed.success ? { ok: true, ...parsed.data } : { ok: false, reason: "failed", message: "Unexpected response." };
  }
  if (response.status === 409) {
    const current = z.object({ current: storedDeckSchema.nullable() }).safeParse(body);
    return { ok: false, reason: "conflict", current: current.success ? current.data.current : null };
  }
  if (response.status === 401) return { ok: false, reason: "unauthorized", message: SESSION_ENDED_MESSAGE };
  if (response.status === 404) return { ok: false, reason: "not_found", message: errorMessage(body) };
  if (response.status >= 500) return { ok: false, reason: "failed", message: errorMessage(body) };
  return { ok: false, reason: "rejected", message: errorMessage(body) };
}

export type DeleteResult = { ok: true } | { ok: false; retry: boolean; message: string };

export async function deleteDeckRemote(deckId: string): Promise<DeleteResult> {
  try {
    const response = await fetch(`/api/decks/${encodeURIComponent(deckId)}`, { method: "DELETE" });
    if (response.ok) return { ok: true };
    if (response.status === 401) return { ok: false, retry: false, message: SESSION_ENDED_MESSAGE };
    return { ok: false, retry: response.status >= 500, message: errorMessage(await response.json().catch(() => null)) };
  } catch {
    return { ok: false, retry: true, message: "Couldn't reach the server." };
  }
}

function errorMessage(body: unknown): string {
  const parsed = errorBodySchema.safeParse(body);
  return parsed.success ? parsed.data.error.message : "The server couldn't handle the request.";
}
