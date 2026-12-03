import { randomUUID } from "node:crypto";
import { expect } from "vitest";
import { createBlankSlide, createDeck } from "@/features/deck/utils/create";
import type { Deck } from "@/features/deck/types";
import type { Database } from "@/services/db/client";
import { decks, users } from "@/services/db/schema";
import { PRIYA_EMAIL } from "@/testing/emails";

export async function insertUser(db: Database, email = PRIYA_EMAIL) {
  const [user] = await db.insert(users).values({ email, name: "Priya Sharma", passwordHash: randomUUID() }).returning();
  return user;
}

export function sampleDeck(title = "Q3 Product Roadmap"): Deck {
  const slide = { ...createBlankSlide("content"), title: "Where we are" };
  return { ...createDeck({ title }), slides: [slide] };
}

export async function insertDeck(db: Database, userId: string, deck: Deck = sampleDeck()) {
  const [row] = await db.insert(decks).values({ id: deck.id, userId, doc: deck }).returning();
  return row;
}

/** Expects a query to be rejected by the named database constraint. */
export async function expectViolation(query: PromiseLike<unknown>, constraint: string) {
  const error: unknown = await Promise.resolve(query).then(
    () => null,
    (reason: unknown) => reason,
  );
  expect(error, `expected the query to violate ${constraint}`).not.toBeNull();
  // Drizzle wraps driver errors; the PostgreSQL error (with the constraint name) is the cause.
  const cause = error instanceof Error && error.cause ? error.cause : error;
  expect(cause).toMatchObject({ constraint });
}
