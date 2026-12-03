import { describe, expect, test, vi } from "vitest";
import type { Deck } from "@/features/deck/types";
import type { DeckMeta, SaveOptions, SaveResult, StoredDeck } from "@/services/decks/api";
import { contentSlide, deckWith } from "@/testing/fixtures";
import { ChangeGroupKind, SaveState, useDecksStore } from "../../hooks/use-decks-store";
import { createDeckSync, type DeckSyncApi } from "../deck-sync";

const ME = { id: "00000000-0000-4000-8000-000000000001", name: "Priya Sharma" };
const META: DeckMeta = { createdBy: ME, updatedBy: ME, createdWith: "manual", lastEditSource: "manual" };
const stored = (deck: Deck, version: number): StoredDeck => ({ deck, version, meta: META });

/** A controllable fake of the deck API: each save resolves with the next queued result (default: ok). */
function fakeApi(initial: StoredDeck[] = []) {
  const saves: { deck: Deck; baseVersion: number | null; options?: SaveOptions }[] = [];
  const deletes: string[] = [];
  const results: (SaveResult | (() => Promise<SaveResult>))[] = [];
  const api: DeckSyncApi = {
    fetchDecks: async () => ({ ok: true, decks: initial, skipped: 0 }),
    saveDeck: async (deck, baseVersion, options) => {
      saves.push({ deck, baseVersion, options });
      const next = results.shift();
      if (typeof next === "function") return next();
      const meta: DeckMeta = { ...META, lastEditSource: options?.source ?? "manual", createdWith: options?.createdWith ?? META.createdWith };
      return next ?? { ok: true, version: baseVersion === null ? 0 : baseVersion + 1, meta };
    },
    deleteDeck: async (id) => {
      deletes.push(id);
      return { ok: true };
    },
  };
  return { api, saves, deletes, results };
}

const titled = (deck: Deck, title: string) => useDecksStore.getState().applyOperation(deck.id, { type: "deck.rename", title });
const start = async (api: DeckSyncApi, retryDelaysMs = [20, 40]) => {
  const sync = createDeckSync(useDecksStore, api, { saveDelayMs: 10, retryDelaysMs });
  await sync.start();
  return sync;
};

describe("deck sync", () => {
  const deck = deckWith(contentSlide("s1"));

  test("loads the decks without saving them back, then saves a burst of edits once, with the latest content", async () => {
    const { api, saves } = fakeApi([stored(deck, 3)]);
    await start(api);
    expect(useDecksStore.getState().decks).toEqual([deck]);

    titled(deck, "One");
    titled(deck, "Two");
    titled(deck, "Three");

    await vi.waitFor(() => expect(useDecksStore.getState().saveState).toBe(SaveState.Saved));
    expect(saves).toHaveLength(1);
    expect(saves[0]).toMatchObject({ baseVersion: 3, deck: { title: "Three" } });
  });

  test("an edit made while a save is in flight is saved right after, on the new version", async () => {
    const { api, saves, results } = fakeApi([stored(deck, 0)]);
    let finishFirst: (result: SaveResult) => void = () => {};
    results.push(() => new Promise((resolve) => (finishFirst = resolve)));
    await start(api);

    titled(deck, "First");
    await vi.waitFor(() => expect(saves).toHaveLength(1));
    titled(deck, "Second");
    finishFirst({ ok: true, version: 1, meta: META });

    await vi.waitFor(() => expect(saves).toHaveLength(2));
    expect(saves[1]).toMatchObject({ baseVersion: 1, deck: { title: "Second" } });
  });

  test("a conflict stops saving this deck until the user chooses; 'theirs' loads the saved copy without saving", async () => {
    const { api, saves, results } = fakeApi([stored(deck, 0)]);
    const theirs = { ...deck, title: "Saved in another tab" };
    results.push({ ok: false, reason: "conflict", current: stored(theirs, 4) });
    const sync = await start(api);

    titled(deck, "Mine");
    await vi.waitFor(() => expect(useDecksStore.getState().conflict?.current.version).toBe(4));
    titled(deck, "Mine, edited again");
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(saves).toHaveLength(1); // paused while in conflict

    sync.resolveConflict("theirs");
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(useDecksStore.getState().decks[0].title).toBe("Saved in another tab");
    expect(useDecksStore.getState().conflict).toBeNull();
    expect(saves).toHaveLength(1);
  });

  test("'mine' saves this tab's copy over the other one", async () => {
    const { api, saves, results } = fakeApi([stored(deck, 0)]);
    results.push({ ok: false, reason: "conflict", current: stored({ ...deck, title: "Theirs" }, 4) });
    const sync = await start(api);

    titled(deck, "Mine");
    await vi.waitFor(() => expect(useDecksStore.getState().conflict).not.toBeNull());
    sync.resolveConflict("mine");

    await vi.waitFor(() => expect(saves).toHaveLength(2));
    expect(saves[1]).toMatchObject({ baseVersion: 4, deck: { title: "Mine" } });
  });

  test("keeps the change and retries when the server can't be reached", async () => {
    const { api, saves, results } = fakeApi([stored(deck, 0)]);
    results.push({ ok: false, reason: "failed", message: "Couldn't reach the server." });
    await start(api, [300]); // long enough to observe the failed state before the retry

    titled(deck, "Offline edit");
    await vi.waitFor(() => expect(useDecksStore.getState().saveState).toBe(SaveState.Failed));
    expect(useDecksStore.getState().saveError).toBe("Your latest changes aren't saved yet. Retrying…");

    await vi.waitFor(() => expect(useDecksStore.getState().saveState).toBe(SaveState.Saved));
    expect(saves).toHaveLength(2);
    expect(useDecksStore.getState().saveError).toBeNull();
  });

  test("stops trying when the session has ended, and says so", async () => {
    const { api, saves, results } = fakeApi([stored(deck, 0)]);
    results.push({ ok: false, reason: "unauthorized", message: "Your session has ended. Sign in again to keep saving your changes." });
    await start(api);

    titled(deck, "Edit");
    await vi.waitFor(() => expect(useDecksStore.getState().saveError).toContain("Your session has ended"));
    await new Promise((resolve) => setTimeout(resolve, 80));
    expect(saves).toHaveLength(1);
    expect(useDecksStore.getState().saveState).toBe(SaveState.Failed);
  });

  test("undo and redo are saved like any other change", async () => {
    const { api, saves } = fakeApi([stored(deck, 0)]);
    await start(api);

    titled(deck, "Renamed");
    await vi.waitFor(() => expect(saves).toHaveLength(1));
    useDecksStore.getState().restoreDeck(deck); // what undo does: put back the earlier deck
    await vi.waitFor(() => expect(saves).toHaveLength(2));
    expect(saves[1]).toMatchObject({ baseVersion: 1, deck: { title: deck.title } });

    useDecksStore.getState().restoreDeck({ ...deck, title: "Renamed" }); // redo
    await vi.waitFor(() => expect(saves).toHaveLength(3));
    expect(saves[2]).toMatchObject({ baseVersion: 2, deck: { title: "Renamed" } });
  });

  test("says whether each save is the user's own edit or the AI's, and keeps the attribution", async () => {
    const { api, saves } = fakeApi([stored(deck, 0)]);
    await start(api);

    // An AI chat turn or generation run groups its changes as a "run".
    useDecksStore.getState().applyOperation(deck.id, { type: "deck.rename", title: "By the AI" }, { kind: ChangeGroupKind.Run, id: "run-1" });
    await vi.waitFor(() => expect(saves).toHaveLength(1));
    expect(saves[0].options?.source).toBe("ai");
    await vi.waitFor(() => expect(useDecksStore.getState().meta[deck.id]?.lastEditSource).toBe("ai"));

    titled(deck, "By hand");
    await vi.waitFor(() => expect(saves).toHaveLength(2));
    expect(saves[1].options?.source).toBe("manual");

    useDecksStore.getState().restoreDeck(deck); // undo is the user's action
    await vi.waitFor(() => expect(saves).toHaveLength(3));
    expect(saves[2].options?.source).toBe("manual");
  });

  test("a deck started from an AI prompt is created as AI-created", async () => {
    const { api, saves } = fakeApi();
    const sync = await start(api);

    const created = useDecksStore.getState().createDeck({ createdWith: "ai" });
    await sync.flush();

    expect(saves[0]).toMatchObject({ baseVersion: null, options: { createdWith: "ai" } });
    expect(useDecksStore.getState().meta[created.id]?.createdWith).toBe("ai");
  });

  test("creates new decks and deletes removed ones on the server", async () => {
    const { api, saves, deletes } = fakeApi();
    const sync = await start(api);

    const created = useDecksStore.getState().createDeck();
    await sync.flush();
    expect(saves[0]).toMatchObject({ baseVersion: null, deck: { id: created.id } });

    useDecksStore.getState().deleteDeck(created.id);
    await vi.waitFor(() => expect(deletes).toEqual([created.id]));
  });
});
