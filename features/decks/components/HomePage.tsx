"use client";

import { SparklesIcon } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { Button } from "@/design-system/components/button";
import { Notice } from "@/design-system/components/notice";
import { useCurrentUser } from "@/features/auth/components/CurrentUserProvider";
import { PromptForm } from "@/features/ai/components/PromptForm";
import { queueOutlineDraft } from "@/features/ai/hooks/outline-drafts";
import { newDeckId } from "@/features/deck/utils/create";
import { DEFAULT_BRIEF } from "@/features/deck/utils/schema";
import type { OutlineRequest } from "@/features/ai/types";
import { DecksStatus, useDecksStore } from "../hooks/use-decks-store";
import { PresentationCard } from "./PresentationCard";

/** How many recent presentations Home shows (review 2); the rest are on All presentations. */
export const HOME_RECENTS = 3;

function greeting(hour: number): string {
  if (hour < 12) return "Good morning";
  if (hour < 18) return "Good afternoon";
  return "Good evening";
}


/** Home (mock 03): the prompt first, then the 3 most recent presentations. */
export function HomePage({ focusPrompt }: { focusPrompt: boolean }) {
  const router = useRouter();
  const user = useCurrentUser();
  const status = useDecksStore((state) => state.status);
  const decks = useDecksStore((state) => state.decks);
  const loadWarning = useDecksStore((state) => state.loadWarning);
  const saveError = useDecksStore((state) => state.saveError);
  const dismissLoadWarning = useDecksStore((state) => state.dismissLoadWarning);
  const recent = decks.toSorted((a, b) => b.updatedAt.localeCompare(a.updatedAt)).slice(0, HOME_RECENTS);
  const firstName = user?.name.split(/\s+/)[0];

  useEffect(() => {
    if (focusPrompt) document.getElementById("generation-prompt")?.focus();
  }, [focusPrompt]);

  function startFromPrompt(request: OutlineRequest) {
    // The presentation is only created once its outline is approved; until then it is a plan in this tab.
    const deckId = newDeckId();
    queueOutlineDraft(deckId, request);
    router.push(`/decks/${deckId}`);
  }

  function startBlank() {
    const deck = useDecksStore.getState().createDeck();
    router.push(`/decks/${deck.id}`);
  }

  return (
    <main className="mx-auto w-full max-w-[1000px] px-6 pt-14 pb-12 sm:px-12">
      <h1 className="flex items-center justify-center gap-3 text-[30px] font-semibold tracking-tight">
        <span className="inline-flex size-[34px] items-center justify-center rounded-[9px] bg-primary text-primary-foreground">
          <SparklesIcon aria-hidden className="size-5" />
        </span>
        {/* The time of day is only known in the browser. */}
        <span suppressHydrationWarning>
          {greeting(new Date().getHours())}
          {firstName ? `, ${firstName}` : ""}
        </span>
      </h1>

      <section aria-label="New presentation" className="mt-7 rounded-2xl border border-border bg-card px-6 pt-1 pb-5 shadow-sm">
        <PromptForm initialRequest={{ prompt: "", slideCount: 6, brief: { ...DEFAULT_BRIEF } }} isDrafting={false} error={null} onSubmit={startFromPrompt} onCancel={() => {}} />
        <div className="mt-4 flex items-center justify-between gap-3 border-t border-border pt-3">
          <p className="text-xs text-muted-foreground">The AI drafts an outline first. You can edit it before any slide is written.</p>
          <Button size="sm" variant="ghost" onClick={startBlank}>
            + Blank presentation
          </Button>
        </div>
      </section>

      <div className="mt-6 space-y-3 empty:hidden">
        {loadWarning && (
          <Notice tone="warning" onDismiss={dismissLoadWarning}>
            {loadWarning}
          </Notice>
        )}
        {saveError && <Notice tone="error">{saveError}</Notice>}
      </div>

      <section aria-labelledby="recent-heading" className="mt-9">
        <div className="mb-3 flex items-center justify-between">
          <h2 id="recent-heading" className="font-semibold">
            Recent presentations
          </h2>
          {decks.length > 0 && (
            <Link href="/presentations" className="text-sm font-medium text-primary hover:underline">
              View all {decks.length} →
            </Link>
          )}
        </div>
        {status === DecksStatus.Loading ? (
          <ul aria-busy="true" aria-label="Loading presentations" className="grid gap-4 sm:grid-cols-3">
            {[0, 1, 2].map((placeholder) => (
              <li key={placeholder} className="aspect-[4/3] animate-pulse rounded-2xl bg-muted" />
            ))}
          </ul>
        ) : recent.length === 0 ? (
          <p className="rounded-2xl border border-dashed border-input px-6 py-10 text-center text-sm text-muted-foreground">
            Your presentations will appear here. Describe one above to get started.
          </p>
        ) : (
          <ul className="grid gap-4 sm:grid-cols-3">
            {recent.map((deck) => (
              <PresentationCard key={deck.id} deck={deck} />
            ))}
          </ul>
        )}
      </section>
    </main>
  );
}
