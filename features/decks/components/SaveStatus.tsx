"use client";

import { CloudAlertIcon, CloudCheckIcon, Loader2Icon } from "lucide-react";
import { SaveState, useDecksStore } from "../hooks/use-decks-store";

/**
 * "Saving… / Saved / Not saved" next to the presentation title (mock 05, header). A deck in conflict
 * is "Not saved": its latest changes wait for the user to choose a version.
 */
export function SaveStatus({ deckId }: { deckId: string }) {
  const storeState = useDecksStore((state) => state.saveState);
  const saveError = useDecksStore((state) => state.saveError);
  const inConflict = useDecksStore((state) => state.conflict?.deckId === deckId);
  const saveState = inConflict ? SaveState.Failed : storeState;

  const { Icon, label, className, spin } = {
    [SaveState.Idle]: { Icon: CloudCheckIcon, label: "Saved", className: "text-muted-foreground", spin: false },
    [SaveState.Saved]: { Icon: CloudCheckIcon, label: "Saved", className: "text-muted-foreground", spin: false },
    [SaveState.Saving]: { Icon: Loader2Icon, label: "Saving…", className: "text-muted-foreground", spin: true },
    [SaveState.Failed]: { Icon: CloudAlertIcon, label: "Not saved", className: "text-destructive", spin: false },
  }[saveState];

  return (
    <p role="status" aria-live="polite" title={inConflict ? "Changed somewhere else: choose a version above" : saveState === SaveState.Failed ? (saveError ?? undefined) : undefined} className={`flex shrink-0 items-center gap-1.5 text-xs ${className}`}>
      <Icon aria-hidden className={`size-4 ${spin ? "animate-spin" : ""}`} />
      {label}
    </p>
  );
}
