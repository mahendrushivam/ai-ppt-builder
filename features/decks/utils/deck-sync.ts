import type { Deck } from "@/features/deck/types";
import type { DeleteResult, EditSource, LoadResult, SaveOptions, SaveResult, StoredDeck } from "@/services/decks/api";
import { ChangeGroupKind, DecksStatus, SaveState, type useDecksStore } from "../hooks/use-decks-store";

/*
 * Keeps the decks store and the server in sync (M3, "real-time saving").
 *
 * - Loads the user's decks once, then saves every deck that changes, shortly after the change.
 * - Saves are whole decks with the version they're based on; the server refuses a save when the
 *   deck changed elsewhere (another tab or device). That is a conflict: this deck stops saving
 *   and the user chooses between the saved copy and theirs. Nothing is overwritten silently.
 * - Failed saves (network, server) keep the change and are retried with backoff.
 * - Deck objects known to match the server are remembered, so loading and "Load latest" are
 *   never sent back as edits.
 */

export type DeckSyncApi = {
  fetchDecks: () => Promise<LoadResult>;
  saveDeck: (deck: Deck, baseVersion: number | null, options?: SaveOptions) => Promise<SaveResult>;
  deleteDeck: (deckId: string) => Promise<DeleteResult>;
};

export type DeckSyncOptions = { saveDelayMs?: number; retryDelaysMs?: number[] };

export type DeckSync = {
  start: () => Promise<void>;
  stop: () => void;
  /** Saves everything pending now and resolves when done (e.g. before signing out). */
  flush: () => Promise<void>;
  /** `theirs` loads the copy saved elsewhere; `mine` saves this tab's copy over it. */
  resolveConflict: (choice: "theirs" | "mine") => void;
  hasUnsavedChanges: () => boolean;
  /** Best-effort saves while the page is closing. */
  saveOnExit: () => void;
};

type Store = typeof useDecksStore;

export function createDeckSync(store: Store, api: DeckSyncApi, options: DeckSyncOptions = {}): DeckSync {
  const saveDelayMs = options.saveDelayMs ?? 500;
  const retryDelaysMs = options.retryDelaysMs ?? [2000, 5000, 10_000, 30_000];

  const versions = new Map<string, number>();
  const synced = new WeakSet<Deck>();
  const dirty = new Set<string>();
  const deleted = new Set<string>();
  /** Whether the latest unsaved change to each deck was made by hand or by the AI. */
  const sources = new Map<string, EditSource>();
  let timer: ReturnType<typeof setTimeout> | undefined;
  let retries = 0;
  let flushing: Promise<void> | null = null;
  let runAgain = false;
  let lastFailed = false;
  let sessionEnded = false;
  let stopped = false;
  let unsubscribe = () => {};

  const state = () => store.getState();

  function markSynced(stored: Pick<StoredDeck, "deck" | "version">) {
    versions.set(stored.deck.id, stored.version);
    synced.add(stored.deck);
  }

  function schedule(delay: number) {
    if (stopped) return;
    clearTimeout(timer);
    timer = setTimeout(() => void flush(), delay);
  }

  function updateSaveState(failed: boolean) {
    if (dirty.size > 0 || deleted.size > 0 || flushing) state().setSaveState(failed ? SaveState.Failed : SaveState.Saving);
    else if (failed) state().setSaveState(SaveState.Failed);
    else if (state().saveState !== SaveState.Idle) state().setSaveState(SaveState.Saved);
  }

  async function start() {
    stopped = false;
    unsubscribe = store.subscribe((next, previous) => {
      // Loading decks (Loading → Ready) isn't an edit.
      if (next.status !== DecksStatus.Ready || previous.status !== DecksStatus.Ready || next.decks === previous.decks) return;
      const before = new Map(previous.decks.map((deck) => [deck.id, deck]));
      for (const deck of next.decks) {
        if (before.get(deck.id) !== deck && !synced.has(deck)) {
          dirty.add(deck.id);
          deleted.delete(deck.id);
          // AI chat turns and generation runs record their changes as one "run" group; everything
          // else (typing, dragging, undo, redo) is the user's own edit.
          const byAi = next.lastChange?.after === deck && next.lastChange.group?.kind === ChangeGroupKind.Run;
          sources.set(deck.id, byAi ? "ai" : "manual");
        }
      }
      const remaining = new Set(next.decks.map((deck) => deck.id));
      for (const id of before.keys()) {
        if (!remaining.has(id)) {
          dirty.delete(id);
          if (versions.has(id)) deleted.add(id);
        }
      }
      if (dirty.size > 0 || deleted.size > 0) {
        state().setSaveState(SaveState.Saving);
        schedule(saveDelayMs);
      }
    });

    if (state().status !== DecksStatus.Loading) return;
    const loaded = await api.fetchDecks();
    if (stopped) return;
    if (!loaded.ok) {
      if (loaded.message.startsWith("Your session has ended")) sessionEnded = true;
      state().hydrate({ decks: [], warning: loaded.message });
      return;
    }
    loaded.decks.forEach(markSynced);
    state().hydrate({
      decks: loaded.decks.map((stored) => stored.deck),
      meta: Object.fromEntries(loaded.decks.map((stored) => [stored.deck.id, stored.meta])),
      warning: loaded.skipped > 0 ? `${loaded.skipped} saved presentation(s) could not be read and were skipped.` : null,
    });
  }

  async function saveOne(id: string): Promise<"ok" | "retry" | "stop"> {
    const deck = state().decks.find((candidate) => candidate.id === id);
    if (!deck || state().conflict?.deckId === id) return "ok";
    const baseVersion = versions.get(id) ?? null;
    const result = await api.saveDeck(deck, baseVersion, {
      source: sources.get(id) ?? "manual",
      createdWith: baseVersion === null ? (state().origins[id] ?? "manual") : undefined,
    });
    if (result.ok) {
      markSynced({ deck, version: result.version });
      state().setMeta(id, result.meta);
      // A change made while this save was in flight is saved next.
      if (state().decks.find((candidate) => candidate.id === id) !== deck) dirty.add(id);
      else sources.delete(id);
      return "ok";
    }
    switch (result.reason) {
      case "conflict":
        if (result.current) {
          state().setConflict({ deckId: id, current: result.current });
        } else {
          state().setSaveError("This presentation couldn't be saved. Copy anything important into a new presentation.");
        }
        return "ok";
      case "not_found":
        // Deleted elsewhere while open here: save this copy again as a new deck rather than lose it.
        versions.delete(id);
        dirty.add(id);
        return "retry";
      case "unauthorized":
        sessionEnded = true;
        dirty.add(id);
        state().setSaveError(result.message);
        return "stop";
      case "rejected":
        console.error(`Saving deck ${id} was rejected:`, result.message);
        state().setSaveError(`This presentation couldn't be saved: ${result.message}`);
        return "ok";
      case "failed":
        dirty.add(id);
        return "retry";
    }
  }

  async function flushOnce(): Promise<void> {
    let failed = false;
    for (const id of [...deleted]) {
      deleted.delete(id);
      const result = await api.deleteDeck(id);
      if (result.ok) versions.delete(id);
      else if (result.retry) {
        deleted.add(id);
        failed = true;
      } else state().setSaveError(result.message);
    }
    for (const id of [...dirty]) {
      if (sessionEnded) break;
      dirty.delete(id);
      const outcome = await saveOne(id);
      if (outcome === "retry") failed = true;
      if (outcome === "stop") break;
    }

    lastFailed = failed || sessionEnded;
    if (sessionEnded) return;
    if (failed) {
      const delay = retryDelaysMs[Math.min(retries, retryDelaysMs.length - 1)];
      retries += 1;
      state().setSaveError("Your latest changes aren't saved yet. Retrying…");
      schedule(delay);
    } else {
      retries = 0;
      if (state().saveError?.startsWith("Your latest changes aren't saved yet")) state().setSaveError(null);
      if (dirty.size > 0) schedule(saveDelayMs);
    }
  }

  async function flush(): Promise<void> {
    clearTimeout(timer);
    timer = undefined;
    if (flushing) {
      runAgain = true;
      return flushing;
    }
    flushing = (async () => {
      do {
        runAgain = false;
        await flushOnce();
      } while (runAgain && !sessionEnded);
    })();
    try {
      await flushing;
    } finally {
      flushing = null;
      updateSaveState(lastFailed);
    }
  }

  function resolveConflict(choice: "theirs" | "mine") {
    const conflict = state().conflict;
    if (!conflict) return;
    state().setConflict(null);
    if (choice === "theirs") {
      markSynced(conflict.current);
      sources.delete(conflict.deckId);
      state().setMeta(conflict.deckId, conflict.current.meta);
      state().replaceFromServer(conflict.current.deck);
      updateSaveState(false);
    } else {
      versions.set(conflict.deckId, conflict.current.version);
      dirty.add(conflict.deckId);
      void flush();
    }
  }

  function saveOnExit() {
    for (const id of dirty) {
      const deck = state().decks.find((candidate) => candidate.id === id);
      if (deck && state().conflict?.deckId !== id) {
        void api.saveDeck(deck, versions.get(id) ?? null, { source: sources.get(id) ?? "manual", createdWith: state().origins[id], keepalive: true });
      }
    }
  }

  return {
    start,
    stop: () => {
      stopped = true;
      clearTimeout(timer);
      unsubscribe();
    },
    flush,
    resolveConflict,
    hasUnsavedChanges: () => dirty.size > 0 || deleted.size > 0 || flushing !== null,
    saveOnExit,
  };
}
