"use client";

import { Button } from "@/design-system/components/button";
import { resolveDeckConflict } from "../hooks/use-deck-sync";
import { useDecksStore } from "../hooks/use-decks-store";

/**
 * Shown when this presentation was saved somewhere else (another tab or device) after this tab
 * loaded it (mock 09-6). Saving this deck pauses until the user chooses; nothing is overwritten silently.
 */
export function ConflictNotice({ deckId }: { deckId: string }) {
  const conflict = useDecksStore((state) => (state.conflict?.deckId === deckId ? state.conflict : null));
  if (!conflict) return null;

  return (
    <div role="alert" className="flex flex-wrap items-center gap-3 rounded-lg border border-warning-foreground/25 bg-warning px-4 py-3 text-sm text-warning-foreground">
      <p className="min-w-0 flex-1">
        <span className="font-medium">This presentation was changed in another tab or on another device.</span> Your latest
        changes here aren&apos;t saved until you choose which version to keep.
      </p>
      <div className="flex gap-2">
        <Button size="sm" onClick={() => resolveDeckConflict("theirs")}>
          Load latest
        </Button>
        <Button size="sm" variant="primary" onClick={() => resolveDeckConflict("mine")}>
          Keep my version
        </Button>
      </div>
    </div>
  );
}
