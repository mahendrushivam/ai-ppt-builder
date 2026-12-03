import type { SaveOutcome } from "@/services/documents/api";
import type { Doc } from "../types";

/*
 * Saves the open document (P3-M1; the time-boxed replacement for D35's shared engine). The same rules as decks:
 * whole-document saves shortly after a change, based on the version they started from; a conflict stops saving until
 * the user chooses; network and server failures keep the change and retry with backoff. Two additions: the delay
 * grows with the document's size, and saving pauses while the editor measures more than 25 pages (D42).
 */
export type SyncStatus =
  | { state: "saved" }
  | { state: "pending" }
  | { state: "saving" }
  | { state: "offline"; message: string }
  | { state: "conflict"; current: { document: Doc; version: number } | null }
  | { state: "paused"; message: string }
  | { state: "error"; message: string };

export type DocumentSyncOptions = {
  version: number;
  save: (document: Doc, baseVersion: number, pages: number | undefined) => Promise<SaveOutcome>;
  onStatus: (status: SyncStatus) => void;
  onVersion?: (version: number) => void;
  retryDelaysMs?: number[];
  /** For tests; otherwise the delay grows with the document's size. */
  debounceMs?: number;
};

export type DocumentSync = {
  /** A new state of the document; saved after a short delay. */
  change: (document: Doc, pages?: number) => void;
  /** Saves anything pending now (before leaving the page). */
  flush: () => Promise<void>;
  /** Stops saving with a message (over the page limit), or resumes. */
  pause: (message: string | null) => void;
  /** After a conflict: "mine" saves this copy over the other; "theirs" takes the saved copy (the caller loads it). */
  resolveConflict: (choice: "mine" | "theirs") => void;
  hasUnsavedChanges: () => boolean;
  dispose: () => void;
};

export function saveDelayFor(documentBytes: number): number {
  if (documentBytes < 100_000) return 500;
  if (documentBytes < 1_000_000) return 2000;
  return 5000;
}

export function createDocumentSync(options: DocumentSyncOptions): DocumentSync {
  const retryDelays = options.retryDelaysMs ?? [2000, 5000, 10_000, 30_000];
  let version = options.version;
  let pending: { document: Doc; pages?: number } | null = null;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let saving: Promise<void> | null = null;
  let retries = 0;
  let pausedMessage: string | null = null;
  let conflict: { document: Doc; version: number } | null | undefined;
  let disposed = false;

  const status = (next: SyncStatus) => {
    if (!disposed) options.onStatus(next);
  };

  const schedule = (delay: number) => {
    clearTimeout(timer);
    timer = setTimeout(() => void run(), delay);
  };

  async function run(): Promise<void> {
    if (saving) return saving;
    if (!pending || pausedMessage !== null || conflict !== undefined || disposed) return;
    const { document, pages } = pending;
    pending = null;
    status({ state: "saving" });
    saving = (async () => {
      const outcome = await options.save(document, version, pages);
      // Saving was paused while this save was in flight (over the page limit): the pause wins, whatever the outcome.
      const paused = () => pausedMessage !== null && (status({ state: "paused", message: pausedMessage }), true);
      if (outcome.ok) {
        version = outcome.version;
        retries = 0;
        options.onVersion?.(version);
        if (paused()) return;
        if (pending) schedule(0);
        else status({ state: "saved" });
        return;
      }
      // Keep the change unless something newer replaced it.
      pending ??= { document, pages };
      if (outcome.kind !== "conflict" && paused()) return;
      switch (outcome.kind) {
        case "conflict":
          conflict = outcome.current;
          status({ state: "conflict", current: outcome.current });
          return;
        case "network":
        case "server": {
          status(outcome.kind === "network" ? { state: "offline", message: outcome.message } : { state: "error", message: `${outcome.message} Retrying…` });
          schedule(retryDelays[Math.min(retries, retryDelays.length - 1)]);
          retries += 1;
          return;
        }
        default:
          // too_long / invalid / not_found / unauthenticated: retrying the same change can't help.
          status({ state: "error", message: outcome.message });
      }
    })().finally(() => {
      saving = null;
    });
    return saving;
  }

  return {
    change(document, pages) {
      pending = { document, pages };
      if (pausedMessage !== null || conflict !== undefined) return;
      status({ state: "pending" });
      schedule(options.debounceMs ?? saveDelayFor(JSON.stringify(document).length));
    },
    async flush() {
      clearTimeout(timer);
      if (saving) await saving;
      await run();
    },
    pause(message) {
      const wasPaused = pausedMessage !== null;
      pausedMessage = message;
      if (message !== null) {
        clearTimeout(timer);
        status({ state: "paused", message });
        return;
      }
      // Resuming only matters if saving was paused; otherwise pending changes keep their normal delay (an e2e
      // finding: resuming on every page-count change saved on every keystroke).
      if (!wasPaused) return;
      if (pending) {
        status({ state: "pending" });
        schedule(0);
      } else status({ state: "saved" });
    },
    resolveConflict(choice) {
      const current = conflict;
      conflict = undefined;
      if (choice === "mine") {
        if (current) version = current.version;
        status({ state: "pending" });
        schedule(0);
      } else {
        pending = null;
        if (current) {
          version = current.version;
          options.onVersion?.(version);
        }
        status({ state: "saved" });
      }
    },
    hasUnsavedChanges: () => pending !== null || saving !== null,
    dispose() {
      disposed = true;
      clearTimeout(timer);
    },
  };
}
