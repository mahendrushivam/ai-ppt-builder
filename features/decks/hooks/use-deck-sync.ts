import { useEffect } from "react";
import type { Deck } from "@/features/deck/types";
import { referencedUploadIds } from "@/features/deck/utils/uploaded-image";
import { deleteDeckRemote, fetchDecks, saveDeckRemote } from "@/services/decks/api";
import { deleteUnusedImages } from "@/services/indexedDb/images";
import { createDeckSync, type DeckSync } from "../utils/deck-sync";
import { DecksStatus, useDecksStore } from "./use-decks-store";

/** Uploads are kept a day after no deck uses them: another open tab may have just added one. */
const UNUSED_UPLOAD_KEEP_MS = 24 * 60 * 60 * 1000;

function removeUnusedUploads(decks: Deck[]): void {
  deleteUnusedImages(referencedUploadIds(decks), Date.now() - UNUSED_UPLOAD_KEEP_MS).catch((error: unknown) => {
    console.error("Unused uploaded images could not be removed:", error);
  });
}

/** The running sync of this tab (one per signed-in page), for the actions below. */
let activeSync: DeckSync | null = null;

/** Saves everything pending now. Call before signing out, while the session still works. */
export function flushDeckSaves(): Promise<void> {
  return activeSync?.flush() ?? Promise.resolve();
}

export function resolveDeckConflict(choice: "theirs" | "mine"): void {
  activeSync?.resolveConflict(choice);
}

/** Loads the signed-in user's decks from the server, then saves every change shortly after it's made. */
export function useDeckSync(): void {
  useEffect(() => {
    const sync = createDeckSync(useDecksStore, { fetchDecks: () => fetchDecks(), saveDeck: saveDeckRemote, deleteDeck: deleteDeckRemote });
    activeSync = sync;
    void sync.start().then(() => {
      const { status, decks, loadWarning } = useDecksStore.getState();
      // Decks that couldn't be read may still use uploads, so nothing is removed after a warning.
      if (status === DecksStatus.Ready && loadWarning === null) removeUnusedUploads(decks);
    });

    const warnBeforeLeaving = (event: BeforeUnloadEvent) => {
      if (!sync.hasUnsavedChanges()) return;
      sync.saveOnExit();
      event.preventDefault();
    };
    window.addEventListener("beforeunload", warnBeforeLeaving);

    return () => {
      window.removeEventListener("beforeunload", warnBeforeLeaving);
      void sync.flush();
      sync.stop();
      if (activeSync === sync) activeSync = null;
    };
  }, []);
}
