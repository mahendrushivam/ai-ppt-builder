"use client";

import { useDeckSync } from "../hooks/use-deck-sync";

/** Keeps the signed-in user's decks in sync with the server for the whole app. Renders nothing. */
export function DeckPersistence() {
  useDeckSync();
  return null;
}
