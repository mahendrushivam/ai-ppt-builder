"use client";

import Link from "next/link";
import { Redo2Icon, Undo2Icon } from "lucide-react";
import { useState } from "react";
import { flushSync } from "react-dom";
import { Button, buttonClassName } from "@/design-system/components/button";
import { ConfirmDialog } from "@/design-system/components/confirm-dialog";
import { Notice } from "@/design-system/components/notice";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/design-system/components/tabs";
import { ActivityPanel } from "@/features/ai/components/ActivityPanel";
import { ChatPanel } from "@/features/ai/components/ChatPanel";
import { DeckGenerator } from "@/features/ai/components/DeckGenerator";
import { GenerationProgress } from "@/features/ai/components/GenerationProgress";
import { isDrafting } from "@/features/ai/hooks/outline-drafts";
import { GenerationStep, useGeneration } from "@/features/ai/hooks/use-generation";
import type { Slide, SlideLayout } from "@/features/deck/types";
import { ConflictNotice } from "@/features/decks/components/ConflictNotice";
import { DeckTitleField } from "@/features/decks/components/DeckTitleField";
import { SaveStatus } from "@/features/decks/components/SaveStatus";
import { DecksStatus, useDecksStore } from "@/features/decks/hooks/use-decks-store";
import { ExportMenu } from "@/features/export/components/ExportMenu";
import { ThemeSelector } from "@/features/themes/components/ThemeSelector";
import { THEMES } from "@/features/themes/utils/themes";
import { useDeckHistory } from "../hooks/use-deck-history";
import { useSlideActions } from "../hooks/use-slide-actions";
import { editFieldId, selectionAfterDelete } from "../utils/slide-editing";
import { AddSlideMenu } from "./AddSlideMenu";
import { PlanningView } from "./PlanningView";
import { SlideCanvas } from "./SlideCanvas";
import { SlideInspector } from "./SlideInspector";
import { SlideList } from "./SlideList";

const SIDE_PANELS = ["activity", "chat", "slide"] as const;
type SidePanel = (typeof SIDE_PANELS)[number];

export function DeckEditor({ deckId }: { deckId: string }) {
  const status = useDecksStore((state) => state.status);
  const deck = useDecksStore((state) => state.decks.find((candidate) => candidate.id === deckId));
  const saveError = useDecksStore((state) => state.saveError);

  const [selectedSlideId, setSelectedSlideId] = useState<string | null>(null);
  const [slidePendingDelete, setSlidePendingDelete] = useState<Slide | null>(null);
  const [sidePanel, setSidePanel] = useState<SidePanel>("chat");
  const [actionError, setActionError] = useState<string | null>(null);
  const actions = useSlideActions(deckId, setActionError);
  const history = useDeckHistory(deckId, setActionError);
  // Writing slides shows its steps as they happen.
  const generation = useGeneration(deckId, { onGenerationStart: () => setSidePanel("activity") });
  // Opened from the Home prompt: the presentation doesn't exist until its outline draft is saved.
  const [isNewPresentation] = useState(() => isDrafting(deckId));

  if (status === DecksStatus.Loading) {
    return (
      <div role="status" className="flex h-full items-center justify-center text-sm text-muted-foreground">
        Loading presentation…
      </div>
    );
  }

  const { step } = generation.state;

  // A presentation started from a prompt is planned full width; it exists once its outline draft is saved.
  if (!deck && (isNewPresentation || step === GenerationStep.DraftingOutline || step === GenerationStep.ReviewingOutline)) {
    return (
      <PlanningView
        generation={generation}
        deckId={null}
        savedTitle={null}
        blankAction={
          <Button
            size="sm"
            onClick={() => {
              generation.startOver();
              useDecksStore.getState().createDeck({ id: deckId });
            }}
          >
            Start with a blank presentation
          </Button>
        }
      />
    );
  }

  if (!deck) {
    return (
      <main className="mx-auto max-w-md px-4 py-24 text-center">
        <h1 className="text-xl font-semibold">Presentation not found</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          It may have been deleted, or it belongs to a different account.
        </p>
        <Link href="/" className={`${buttonClassName({ variant: "primary" })} mt-6`}>
          Back to presentations
        </Link>
      </main>
    );
  }

  const { slides } = deck;
  const theme = THEMES[deck.themeId];
  const selectedIndex = Math.max(0, slides.findIndex((slide) => slide.id === selectedSlideId));
  const selectedSlide = slides.at(selectedIndex);

  // Settings need a slide to show, so the chat is shown instead whenever nothing is selected.
  const activePanel = selectedSlide || sidePanel !== "slide" ? sidePanel : "chat";

  // The prompt replaces the canvas of an empty deck; while slides are generated they are shown as they arrive.
  const isPlanning = step === GenerationStep.DraftingOutline || (step === GenerationStep.Prompt && slides.length === 0);

  if (step === GenerationStep.ReviewingOutline) {
    return <PlanningView generation={generation} deckId={deck.id} savedTitle={deck.title} blankAction={null} />;
  }

  function addSlide(layout: SlideLayout) {
    const slideId = actions.addSlide(layout, selectedSlide?.id ?? null);
    if (!slideId) return;
    setSelectedSlideId(slideId);
    setSidePanel("slide");
  }

  function editTarget(target: string) {
    // Render the settings tab synchronously so the field exists before it is focused.
    flushSync(() => setSidePanel("slide"));
    document.getElementById(editFieldId(target))?.focus();
  }

  function confirmDelete(slide: Slide) {
    const nextSelection = selectionAfterDelete(slides, slide.id);
    if (actions.deleteSlide(slide.id)) setSelectedSlideId(nextSelection);
    setSlidePendingDelete(null);
  }

  return (
    <div className="flex h-full flex-col bg-background">
      <header className="flex flex-wrap items-center gap-3 border-b border-border bg-card px-4 py-2">
        <nav aria-label="Breadcrumb" className="flex items-center gap-1.5 text-sm">
          <Link href="/presentations" className="rounded px-1 text-muted-foreground hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring">
            Presentations
          </Link>
          <span aria-hidden className="text-muted-foreground/60">
            /
          </span>
        </nav>
        <DeckTitleField
          key={deck.title}
          title={deck.title}
          label="Presentation title"
          onRename={(title) => actions.renameDeck(title)}
          className="max-w-md min-w-40 flex-1 font-medium"
        />
        <SaveStatus deckId={deck.id} />
        <div className="ml-auto flex items-center gap-3">
          <div role="group" aria-label="History" className="flex items-center gap-0.5">
            <Button size="icon" variant="ghost" aria-label="Undo" title="Undo (Ctrl+Z / ⌘Z)" disabled={!history.canUndo} onClick={history.undo}>
              <Undo2Icon aria-hidden />
            </Button>
            <Button
              size="icon"
              variant="ghost"
              aria-label="Redo"
              title="Redo (Shift+Ctrl+Z / ⇧⌘Z)"
              disabled={!history.canRedo}
              onClick={history.redo}
            >
              <Redo2Icon aria-hidden />
            </Button>
          </div>
          <ExportMenu deck={deck} slide={selectedSlide} slideNumber={selectedIndex + 1} onError={setActionError} />
          <ThemeSelector value={deck.themeId} onChange={(themeId) => actions.setTheme(themeId)} />

        </div>
      </header>

      <div className="px-4 pt-3 empty:hidden">
        <ConflictNotice deckId={deck.id} />
      </div>
      {(actionError || saveError) && (
        <div className="space-y-2 px-4 pt-3">
          {actionError && (
            <Notice tone="error" onDismiss={() => setActionError(null)}>
              {actionError}
            </Notice>
          )}
          {saveError && <Notice tone="error">{saveError}</Notice>}
        </div>
      )}

      <div className="flex min-h-0 flex-1 flex-col lg:flex-row">
        <aside className="max-h-64 border-b border-border bg-card lg:max-h-none lg:w-60 lg:border-r lg:border-b-0">
          <SlideList
            deck={deck}
            selectedSlideId={selectedSlide?.id ?? null}
            onSelect={setSelectedSlideId}
            onAdd={addSlide}
            onMove={(slideId, { afterSlideId }) => actions.moveSlide(slideId, afterSlideId)}
            onDelete={setSlidePendingDelete}
          />
        </aside>

        <main className="min-h-0 flex-1 overflow-auto p-6">
          {generation.state.step === GenerationStep.Generating && (
            <GenerationProgress
              progress={generation.state}
              onStop={generation.cancel}
              onRetrySlide={(index) => void generation.retrySlide(index)}
              onResume={() => void generation.resume()}
              onDismiss={generation.dismiss}
            />
          )}
          {isPlanning ? (
            <DeckGenerator
              generation={generation}
              blankSlideAction={<AddSlideMenu onAdd={addSlide} label="Add first slide" />}
            />
          ) : (
            selectedSlide && (
              <SlideCanvas
                slide={selectedSlide}
                theme={theme}
                onEditTarget={editTarget}
                onChangeColumns={(columns) => actions.updateSlide(selectedSlide.id, { columns })}
                onMoveBlock={(blockId, toColumnId, toIndex) =>
                  actions.moveBlock(selectedSlide.id, blockId, toColumnId, toIndex)
                }
                onResize={(resize) => actions.resizeSlide(selectedSlide.id, resize)}
              />
            )
          )}
        </main>

        <aside className="flex h-[28rem] min-h-0 flex-col border-t border-border bg-card lg:h-auto lg:w-80 lg:border-t-0 lg:border-l">
          <Tabs
            value={activePanel}
            onValueChange={(value) => setSidePanel(SIDE_PANELS.find((panel) => panel === value) ?? "chat")}
            className="min-h-0 flex-1 gap-0"
          >
            <TabsList className="mx-3 mt-3 w-auto">
              <TabsTrigger value="activity">Activity</TabsTrigger>
              <TabsTrigger value="chat">AI chat</TabsTrigger>
              <TabsTrigger value="slide" disabled={!selectedSlide}>
                Slide settings
              </TabsTrigger>
            </TabsList>
            {/* Kept mounted while hidden, so switching tabs never loses the conversation or stops a running turn. */}
            <TabsContent value="chat" forceMount className="min-h-0 data-[state=inactive]:hidden">
              <ChatPanel key={deck.id} deckId={deck.id} selectedSlideId={selectedSlide?.id ?? null} />
            </TabsContent>
            <TabsContent value="activity" className="min-h-0">
              <ActivityPanel deckId={deck.id} />
            </TabsContent>
            <TabsContent value="slide" className="min-h-0 overflow-y-auto">
              {selectedSlide && (
                <SlideInspector
                  key={selectedSlide.id}
                  slide={selectedSlide}
                  position={selectedIndex + 1}
                  actions={actions}
                />
              )}
            </TabsContent>
          </Tabs>
        </aside>
      </div>

      {slidePendingDelete && (
        <ConfirmDialog
          title="Delete slide?"
          description={`"${slidePendingDelete.title || "Untitled slide"}" will be permanently deleted.`}
          confirmLabel="Delete slide"
          onConfirm={() => confirmDelete(slidePendingDelete)}
          onCancel={() => setSlidePendingDelete(null)}
        />
      )}
    </div>
  );
}
