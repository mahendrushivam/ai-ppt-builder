import { useActivityStore } from "@/features/ai/hooks/use-activity-store";
import { resetAiModels } from "@/features/ai/hooks/use-ai-models";
import { useModelChoiceStore } from "@/features/ai/hooks/use-model-choice";
import type { Deck } from "@/features/deck/types";
import { DecksStatus, useDecksStore } from "@/features/decks/hooks/use-decks-store";

const initialDecksState = useDecksStore.getState();

export function resetDecksStore(): void {
  useDecksStore.setState(initialDecksState, true);
}

/** Puts the store in the state it has after decks were loaded from storage. */
export function seedDecks(...decks: Deck[]): void {
  useDecksStore.setState({ status: DecksStatus.Ready, decks, loadWarning: null, saveError: null, conflict: null });
}

export function resetActivityStore(): void {
  useActivityStore.setState({ runs: [] });
}

/** The model choice is read from localStorage again, and the model list loaded again, in the next test. */
export function resetModelChoice(): void {
  useModelChoiceStore.setState({ model: null, loaded: false });
  resetAiModels();
}
