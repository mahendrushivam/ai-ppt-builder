import Link from "next/link";
import { CheckIcon } from "lucide-react";
import type { ReactNode } from "react";
import { DeckGenerator } from "@/features/ai/components/DeckGenerator";
import { type GenerationController, GenerationStep } from "@/features/ai/hooks/use-generation";
import { draftTitle } from "@/features/ai/utils/outline-editing";
import { SaveStatus } from "@/features/decks/components/SaveStatus";

type PlanningViewProps = {
  generation: GenerationController;
  /** The saved presentation (an outline draft, or an empty deck); `null` while a new one is being drafted. */
  deckId: string | null;
  /** The saved title, for a presentation that already exists. */
  savedTitle: string | null;
  blankAction: ReactNode;
};

const STEPS = ["Describe", "Review outline", "Generate"] as const;

/**
 * A presentation being planned (M6): describing it, then reviewing its storyboard, full width. A new
 * presentation exists only in this tab while its outline is drafted; the outline is then saved to the
 * account as an outline draft, and becomes a presentation with slides when the user generates.
 */
export function PlanningView({ generation, deckId, savedTitle, blankAction }: PlanningViewProps) {
  const { state } = generation;
  const isNew = deckId === null;
  const title =
    state.step === GenerationStep.ReviewingOutline
      ? state.outline.deckTitle.trim() || draftTitle(state.request.prompt)
      : (savedTitle ?? (draftTitle(state.request.prompt) || "New presentation"));
  const current = state.step === GenerationStep.ReviewingOutline ? 1 : 0;

  return (
    <div className="flex h-full flex-col bg-background">
      <header className="flex flex-wrap items-center gap-3 border-b border-border bg-card px-4 py-2.5">
        <nav aria-label="Breadcrumb" className="flex min-w-0 items-center gap-1.5 text-sm">
          <Link href="/presentations" className="rounded px-1 text-muted-foreground hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring">
            Presentations
          </Link>
          <span aria-hidden className="text-muted-foreground/60">
            /
          </span>
          <span className="truncate font-medium">{title}</span>
        </nav>
        {state.step === GenerationStep.ReviewingOutline ? (
          <span title="Saved to your account. Slides are written when you generate." className="rounded bg-muted px-1.5 py-0.5 text-xs text-muted-foreground">
            Outline draft
          </span>
        ) : (
          isNew && (
            <span title="Saved as an outline draft once the outline arrives" className="rounded bg-muted px-1.5 py-0.5 text-xs text-muted-foreground">
              Draft
            </span>
          )
        )}
        {deckId && <SaveStatus deckId={deckId} />}
        <ol aria-label="Steps" className="ml-auto flex items-center gap-2 text-sm">
          {STEPS.map((step, index) => (
            <li key={step} aria-current={index === current ? "step" : undefined} className="flex items-center gap-2">
              {index > 0 && <span aria-hidden className="h-px w-6 bg-border" />}
              <span
                className={`inline-flex size-5 items-center justify-center rounded-full text-xs ${
                  index < current ? "bg-green-700 text-white dark:bg-green-500" : index === current ? "bg-primary text-primary-foreground" : "border border-border text-muted-foreground"
                }`}
              >
                {index < current ? <CheckIcon aria-hidden className="size-3" /> : index + 1}
              </span>
              <span className={index === current ? "font-medium" : "text-muted-foreground"}>
                {step}
                {index < current && <span className="sr-only"> (done)</span>}
              </span>
            </li>
          ))}
        </ol>
      </header>

      <div className={`min-h-0 flex-1 ${state.step === GenerationStep.ReviewingOutline ? "" : "overflow-y-auto px-4 pb-10"}`}>
        <DeckGenerator generation={generation} blankSlideAction={blankAction} isNewPresentation={isNew} />
      </div>
    </div>
  );
}
