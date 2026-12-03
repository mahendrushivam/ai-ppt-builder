import "server-only";
import { and, desc, eq, isNull, sql } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import type { Deck } from "@/features/deck/types";
import type { Database } from "./client";
import { CURRENT_DECK_DOC_VERSION, keepValid, readDeckRow } from "./documents";
import { aiRuns, decks, type EDIT_SOURCES, users } from "./schema";

/*
 * Decks saved per user (M3). Every query is scoped by user_id, so another user's deck is
 * indistinguishable from a missing one. Documents are validated on every read (untrusted JSON).
 *
 * Saves are whole-deck snapshots with optimistic versioning: a save names the version it was based
 * on, and is refused (conflict) when the deck has changed since, e.g. in another tab.
 */

export type EditSource = (typeof EDIT_SOURCES)[number];
export type Person = { id: string; name: string };

/** Who created and last changed a deck, and whether by hand or with the AI. */
export type DeckMeta = {
  createdBy: Person | null;
  updatedBy: Person | null;
  createdWith: EditSource;
  lastEditSource: EditSource;
};

export type StoredDeck = { deck: Deck; version: number; meta: DeckMeta };

export type SaveDeckResult =
  | { ok: true; version: number; meta: DeckMeta }
  | { ok: false; reason: "conflict"; current: StoredDeck | null }
  | { ok: false; reason: "not_found" };

const creator = alias(users, "creator");
const editor = alias(users, "editor");

/** Deck rows with the names of who created and last saved them. */
function selectDecks(db: Database) {
  return db
    .select({
      row: decks,
      creatorName: creator.name,
      editorName: editor.name,
    })
    .from(decks)
    .leftJoin(creator, eq(creator.id, decks.createdBy))
    .leftJoin(editor, eq(editor.id, decks.updatedBy));
}

type SelectedDeck = Awaited<ReturnType<typeof selectDecks>>[number];

function toStoredDeck({ row, creatorName, editorName }: SelectedDeck) {
  const read = readDeckRow(row);
  if (!read.ok) return read;
  const meta: DeckMeta = {
    createdBy: row.createdBy && creatorName !== null ? { id: row.createdBy, name: creatorName } : null,
    updatedBy: row.updatedBy && editorName !== null ? { id: row.updatedBy, name: editorName } : null,
    createdWith: row.createdWith,
    lastEditSource: row.lastEditSource,
  };
  return { ok: true as const, value: { deck: read.value, version: row.version, meta } };
}

export async function listDecks(db: Database, userId: string): Promise<StoredDeck[]> {
  const rows = await selectDecks(db).where(eq(decks.userId, userId)).orderBy(desc(decks.updatedAt));
  return keepValid(rows, toStoredDeck);
}

export async function getDeck(db: Database, userId: string, deckId: string): Promise<StoredDeck | null> {
  const [selected] = await selectDecks(db).where(and(eq(decks.id, deckId), eq(decks.userId, userId))).limit(1);
  if (!selected) return null;
  const read = toStoredDeck(selected);
  if (!read.ok) {
    console.error("Skipped an invalid database row:", read.problem);
    return null;
  }
  return read.value;
}

/**
 * Creates the deck (`baseVersion` null) or replaces it if it's still at `baseVersion`. `by` is the
 * signed-in user (from the session) and `source` says whether the change was manual or by the AI.
 * `deck` must already be validated with `deckSchema`.
 */
export async function saveDeck(
  db: Database,
  by: Person,
  deck: Deck,
  baseVersion: number | null,
  source: EditSource = "manual",
  createdWith: EditSource = source,
): Promise<SaveDeckResult> {
  if (baseVersion === null) {
    const [created] = await db
      .insert(decks)
      .values({
        id: deck.id,
        userId: by.id,
        doc: deck,
        docVersion: CURRENT_DECK_DOC_VERSION,
        createdBy: by.id,
        updatedBy: by.id,
        createdWith,
        lastEditSource: source,
      })
      .onConflictDoNothing({ target: decks.id })
      .returning({ version: decks.version });
    if (created) {
      await linkPlannedRuns(db, by.id, deck.id);
      return { ok: true, version: created.version, meta: { createdBy: by, updatedBy: by, createdWith, lastEditSource: source } };
    }
    // The id exists: the user's own deck (created earlier, e.g. in another tab) is a conflict;
    // someone else's is reported the same way, without revealing anything about it.
    return { ok: false, reason: "conflict", current: await getDeck(db, by.id, deck.id) };
  }

  const [updated] = await db
    .update(decks)
    .set({ doc: deck, version: sql`${decks.version} + 1`, updatedAt: sql`now()`, updatedBy: by.id, lastEditSource: source })
    .where(and(eq(decks.id, deck.id), eq(decks.userId, by.id), eq(decks.version, baseVersion)))
    .returning({ version: decks.version, createdBy: decks.createdBy, createdWith: decks.createdWith });
  if (updated) {
    const createdBy =
      updated.createdBy === null
        ? null
        : updated.createdBy === by.id
          ? by
          : ((await db.select({ id: users.id, name: users.name }).from(users).where(eq(users.id, updated.createdBy)))[0] ?? null);
    return { ok: true, version: updated.version, meta: { createdBy, updatedBy: by, createdWith: updated.createdWith, lastEditSource: source } };
  }

  const current = await getDeck(db, by.id, deck.id);
  return current ? { ok: false, reason: "conflict", current } : { ok: false, reason: "not_found" };
}

/**
 * A presentation started from a prompt is saved only when its outline is approved (M6): the outline
 * run, logged earlier for the planned id, becomes part of the new deck's AI activity. Best-effort.
 */
async function linkPlannedRuns(db: Database, userId: string, deckId: string): Promise<void> {
  await db
    .update(aiRuns)
    .set({ deckId })
    .where(and(eq(aiRuns.userId, userId), isNull(aiRuns.deckId), eq(aiRuns.plannedDeckId, deckId)))
    .catch((error: unknown) => console.error("Linking the AI runs of a new deck failed:", error));
}

/** Deletes the user's deck (its AI runs and steps go with it). Deleting a missing deck is not an error. */
export async function deleteDeck(db: Database, userId: string, deckId: string): Promise<void> {
  await db.delete(decks).where(and(eq(decks.id, deckId), eq(decks.userId, userId)));
}
