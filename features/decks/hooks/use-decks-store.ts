import { create } from "zustand";
import { type Deck, type DeckBrief, type DeckOperation, type DeckPlan, OperationFailureCode, type OperationResult } from "@/features/deck/types";
import { createDeck } from "@/features/deck/utils/create";
import { applyOperation as applyOperationToDeck } from "@/features/deck/utils/operations";
import type { DeckMeta, EditSource, StoredDeck } from "@/services/decks/api";

/** How deck changes are grouped into one undo step. */
export enum ChangeGroupKind {
  /** Quick edits to the same fields, such as typing, merge while they keep coming. */
  Typing = "typing",
  /** Every change of one AI chat turn or generation run is one step. */
  Run = "run",
}

export type ChangeGroup = { kind: ChangeGroupKind; id: string };

/** The latest change to a deck's content, read by the editor's undo history. */
export type DeckChange = { deckId: string; before: Deck; after: Deck; group: ChangeGroup | null };

/** Decks as loaded from the server, and why some or none could be loaded. */
export type LoadedDecks = { decks: Deck[]; warning: string | null; meta?: Record<string, DeckMeta> };

/** Where saving to the server stands (the indicator in the editor header). */
export enum SaveState {
  /** Nothing changed since the decks were loaded. */
  Idle = "idle",
  Saving = "saving",
  Saved = "saved",
  /** The last save failed; it is retried, and `saveError` says why. */
  Failed = "failed",
}

/** A deck that was saved somewhere else (another tab or device) since this tab loaded it. */
export type DeckConflict = { deckId: string; current: StoredDeck };

export enum DecksStatus {
  /** Decks have not been loaded from the server yet. */
  Loading = "loading",
  Ready = "ready",
}

type DecksState = {
  status: DecksStatus;
  decks: Deck[];
  loadWarning: string | null;
  saveError: string | null;
  saveState: SaveState;
  conflict: DeckConflict | null;
  /** Who created and last changed each saved deck (from the server). */
  meta: Record<string, DeckMeta>;
  /** How decks created in this tab were started, until their first save records it. */
  origins: Record<string, EditSource>;
  lastChange: DeckChange | null;

  hydrate: (result: LoadedDecks) => void;
  /** `createdWith: "ai"` when the deck is started from an AI prompt; `title` defaults to "Untitled presentation". */
  createDeck: (options?: { createdWith?: EditSource; title?: string; id?: string; brief?: DeckBrief; plan?: DeckPlan }) => Deck;
  deleteDeck: (deckId: string) => void;
  /** The only way deck content changes: applies a DeckOperation and stamps `updatedAt`. */
  applyOperation: (deckId: string, operation: DeckOperation, group?: ChangeGroup | null) => OperationResult;
  /** Puts back a deck from undo or redo. It is not recorded as a new change. */
  restoreDeck: (deck: Deck) => void;
  setSaveError: (message: string | null) => void;
  setSaveState: (saveState: SaveState) => void;
  setConflict: (conflict: DeckConflict | null) => void;
  setMeta: (deckId: string, meta: DeckMeta) => void;
  /** Puts in a deck as saved on the server. Not an edit: it isn't recorded for undo. */
  replaceFromServer: (deck: Deck) => void;
  /** Forgets everything, e.g. after signing out, so the next account starts from a clean state. */
  clear: () => void;
  dismissLoadWarning: () => void;
};

export const useDecksStore = create<DecksState>()((set, get) => ({
  status: DecksStatus.Loading,
  decks: [],
  loadWarning: null,
  saveError: null,
  saveState: SaveState.Idle,
  conflict: null,
  meta: {},
  origins: {},
  lastChange: null,

  hydrate: ({ decks, warning, meta = {} }) => set({ status: DecksStatus.Ready, decks, loadWarning: warning, meta }),

  createDeck: ({ createdWith = "manual", ...options } = {}) => {
    const deck = createDeck(options);
    set((state) => ({ decks: [deck, ...state.decks], origins: { ...state.origins, [deck.id]: createdWith } }));
    return deck;
  },

  deleteDeck: (deckId) =>
    set((state) => ({ decks: state.decks.filter((deck) => deck.id !== deckId) })),

  applyOperation: (deckId, operation, group = null) => {
    const deck = get().decks.find((candidate) => candidate.id === deckId);
    if (!deck) {
      return { ok: false, code: OperationFailureCode.NotFound, message: "This presentation no longer exists." };
    }

    const result = applyOperationToDeck(deck, operation);
    if (!result.ok || result.deck === deck) return result;

    const updated: Deck = { ...result.deck, updatedAt: new Date().toISOString() };
    set((state) => ({
      decks: state.decks.map((candidate) => (candidate.id === deckId ? updated : candidate)),
      lastChange: { deckId, before: deck, after: updated, group },
    }));
    return { ok: true, deck: updated };
  },

  restoreDeck: (deck) => {
    const restored: Deck = { ...deck, updatedAt: new Date().toISOString() };
    set((state) => ({ decks: state.decks.map((candidate) => (candidate.id === deck.id ? restored : candidate)) }));
  },

  setSaveError: (message) => {
    if (get().saveError !== message) set({ saveError: message });
  },

  setSaveState: (saveState) => {
    if (get().saveState !== saveState) set({ saveState });
  },

  setConflict: (conflict) => set({ conflict }),

  setMeta: (deckId, meta) => set((state) => ({ meta: { ...state.meta, [deckId]: meta } })),

  replaceFromServer: (deck) =>
    set((state) => ({ decks: state.decks.map((candidate) => (candidate.id === deck.id ? deck : candidate)) })),

  clear: () =>
    set({
      status: DecksStatus.Loading,
      decks: [],
      loadWarning: null,
      saveError: null,
      saveState: SaveState.Idle,
      conflict: null,
      meta: {},
      origins: {},
      lastChange: null,
    }),

  dismissLoadWarning: () => set({ loadWarning: null }),
}));
