import { act, render, screen } from "@testing-library/react";
import { expect, test } from "vitest";
import { contentSlide, deckWith } from "@/testing/fixtures";
import { seedDecks } from "@/testing/stores";
import { SaveState, useDecksStore } from "../../hooks/use-decks-store";
import { SaveStatus } from "../SaveStatus";

test("tells the user honestly whether their latest changes are saved", () => {
  const deck = deckWith(contentSlide("a"));
  seedDecks(deck);
  render(<SaveStatus deckId={deck.id} />);
  const status = screen.getByRole("status");

  act(() => useDecksStore.getState().setSaveState(SaveState.Saving));
  expect(status).toHaveTextContent("Saving…");
  act(() => useDecksStore.getState().setSaveState(SaveState.Saved));
  expect(status).toHaveTextContent("Saved");

  // In a conflict the deck's changes wait for the user, so it must not claim to be saved.
  act(() => useDecksStore.getState().setConflict({ deckId: deck.id, current: { deck, version: 2, meta: { createdBy: null, updatedBy: null, createdWith: "manual", lastEditSource: "manual" } } }));
  expect(status).toHaveTextContent("Not saved");
});
