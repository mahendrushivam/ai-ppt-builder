import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import type { SaveOutcome } from "@/services/documents/api";
import { createDocumentSync, type SyncStatus } from "../utils/document-sync";
import { newDocument } from "../utils/create";

const doc = newDocument();
const edited = (title: string) => ({ ...doc, title });

function setup(outcomes: SaveOutcome[]) {
  const statuses: SyncStatus["state"][] = [];
  const calls: { title: string; baseVersion: number; pages?: number }[] = [];
  const save = vi.fn(async (document: typeof doc, baseVersion: number, pages?: number) => {
    calls.push({ title: document.title, baseVersion, pages });
    return outcomes.shift() ?? { ok: true as const, version: baseVersion + 1 };
  });
  const sync = createDocumentSync({ version: 3, save, onStatus: (status) => statuses.push(status.state), debounceMs: 100, retryDelaysMs: [1000] });
  return { sync, statuses, calls, save };
}

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

describe("document sync", () => {
  test("debounces changes into one save based on the current version, then the next from the new one", async () => {
    const { sync, calls } = setup([]);
    sync.change(edited("a"));
    sync.change(edited("ab"), 2);
    await vi.advanceTimersByTimeAsync(150);
    expect(calls).toEqual([{ title: "ab", baseVersion: 3, pages: 2 }]);
    sync.change(edited("abc"));
    await vi.advanceTimersByTimeAsync(150);
    expect(calls[1]).toMatchObject({ title: "abc", baseVersion: 4 });
  });

  test("retries after a network failure without losing the change", async () => {
    const { sync, calls, statuses } = setup([{ ok: false, kind: "network", message: "offline" }]);
    sync.change(edited("a"));
    await vi.advanceTimersByTimeAsync(150);
    expect(statuses).toContain("offline");
    await vi.advanceTimersByTimeAsync(1000);
    expect(calls.map((call) => call.title)).toEqual(["a", "a"]);
    expect(statuses.at(-1)).toBe("saved");
  });

  test("a conflict stops saving until the user chooses; 'mine' saves over the other copy's version", async () => {
    const { sync, calls, statuses } = setup([{ ok: false, kind: "conflict", current: { document: edited("other tab"), version: 7 } }]);
    sync.change(edited("mine"));
    await vi.advanceTimersByTimeAsync(150);
    sync.change(edited("mine 2"));
    await vi.advanceTimersByTimeAsync(5000);
    expect(calls).toHaveLength(1);
    expect(statuses.at(-1)).toBe("conflict");
    sync.resolveConflict("mine");
    await vi.advanceTimersByTimeAsync(10);
    expect(calls[1]).toEqual({ title: "mine 2", baseVersion: 7, pages: undefined });
  });

  test("pauses while over the page limit and saves when back under it", async () => {
    const { sync, calls, statuses } = setup([]);
    sync.pause("Over 25 pages");
    sync.change(edited("long"));
    await vi.advanceTimersByTimeAsync(5000);
    expect(calls).toHaveLength(0);
    expect(statuses.at(-1)).toBe("paused");
    sync.pause(null);
    await vi.advanceTimersByTimeAsync(10);
    expect(calls.map((call) => call.title)).toEqual(["long"]);
  });

  test("a save in flight when saving pauses doesn't replace the paused status (the e2e race)", async () => {
    let finish: (outcome: SaveOutcome) => void = () => undefined;
    const statuses: SyncStatus["state"][] = [];
    const sync = createDocumentSync({
      version: 1,
      save: () => new Promise<SaveOutcome>((resolve) => (finish = resolve)),
      onStatus: (status) => statuses.push(status.state),
      debounceMs: 10,
    });
    sync.change(edited("24 pages"));
    await vi.advanceTimersByTimeAsync(20);
    sync.pause("Over 25 pages");
    sync.change(edited("26 pages"));
    finish({ ok: false, kind: "too_long", message: "Documents can have up to 25 pages" });
    await vi.advanceTimersByTimeAsync(5000);
    expect(statuses.at(-1)).toBe("paused");
    expect(sync.hasUnsavedChanges()).toBe(true);
  });

  test("resuming when saving wasn't paused doesn't save early", async () => {
    const { sync, calls } = setup([]);
    sync.change(edited("typing"));
    sync.pause(null);
    await vi.advanceTimersByTimeAsync(50);
    expect(calls).toHaveLength(0);
    await vi.advanceTimersByTimeAsync(100);
    expect(calls).toHaveLength(1);
  });

  test("an invalid save isn't retried, and says why", async () => {
    const { sync, save, statuses } = setup([{ ok: false, kind: "too_long", message: "Documents can have up to 25 pages" }]);
    sync.change(edited("x"));
    await vi.advanceTimersByTimeAsync(60_000);
    expect(save).toHaveBeenCalledTimes(1);
    expect(statuses.at(-1)).toBe("error");
    expect(sync.hasUnsavedChanges()).toBe(true);
  });
});
