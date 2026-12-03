"use client";

import { MessageSquareIcon, MoreHorizontalIcon, PencilIcon, SparklesIcon, Trash2Icon, UserIcon } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { buttonClassName } from "@/design-system/components/button";
import { ConfirmDialog } from "@/design-system/components/confirm-dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/design-system/components/dropdown-menu";
import { useCurrentUser } from "@/features/auth/components/CurrentUserProvider";
import type { Deck } from "@/features/deck/types";
import { TONE_LABELS } from "@/features/deck/utils/labels";
import { OutlineSlidePreview } from "@/features/ai/components/OutlineSlidePreview";
import { SlideRenderer } from "@/features/renderer/components/SlideRenderer";
import { themeStyle } from "@/features/themes/utils/theme-style";
import { THEMES } from "@/features/themes/utils/themes";
import { useDecksStore } from "../hooks/use-decks-store";
import { attributionOf, editorLabel } from "../utils/attribution";
import { audienceLabel } from "../utils/audience";
import { formatEdited } from "../utils/relative-time";
import { DeckTitleField } from "./DeckTitleField";

/** One presentation as a card (mock 03b): live thumbnail, status, slide count, last edit, and actions. */
export function PresentationCard({ deck }: { deck: Deck }) {
  const [isRenaming, setIsRenaming] = useState(false);
  const [isConfirmingDelete, setIsConfirmingDelete] = useState(false);
  const [renameError, setRenameError] = useState<string | null>(null);
  const me = useCurrentUser();
  const meta = useDecksStore((state) => state.meta[deck.id]);
  const origin = useDecksStore((state) => state.origins[deck.id]);
  const attribution = attributionOf(deck, meta, origin, me);

  const theme = THEMES[deck.themeId];
  const firstSlide = deck.slides.at(0);
  const isDraft = deck.slides.length === 0;
  // An outline draft shows its first planned slide until slides are written.
  const plannedSlide = deck.plan?.outline.slides.at(0);
  const plannedCount = `${deck.plan?.outline.slides.length ?? 0} ${deck.plan?.outline.slides.length === 1 ? "slide" : "slides"}`;
  const slideCount = `${deck.slides.length} ${deck.slides.length === 1 ? "slide" : "slides"}`;
  const href = `/decks/${deck.id}`;

  function rename(title: string) {
    const result = useDecksStore.getState().applyOperation(deck.id, { type: "deck.rename", title });
    setRenameError(result.ok ? null : result.message);
  }

  return (
    <li className="group relative flex flex-col overflow-hidden rounded-2xl border border-border bg-card transition-shadow hover:shadow-lg">
      <Link href={href} tabIndex={-1} aria-hidden className="relative block border-b border-border">
        {firstSlide ? (
          <SlideRenderer slide={firstSlide} theme={theme} />
        ) : plannedSlide ? (
          <div className="bg-muted/40 p-2">
            <OutlineSlidePreview item={plannedSlide} compact />
          </div>
        ) : (
          <div style={themeStyle(theme)} className="flex aspect-video items-center justify-center text-sm [background:var(--slide-background)] text-(--slide-muted)">
            No slides yet
          </div>
        )}
        {isDraft && (
          // Top-right, so it never covers the slide title (mock 03b, review 3).
          <span className="absolute top-2.5 right-2.5 rounded-full border border-border bg-card px-2 py-0.5 text-[11px] font-semibold text-muted-foreground shadow-sm">
            {deck.plan ? "Outline draft" : "Draft"}
          </span>
        )}
      </Link>

      <div className="flex flex-1 flex-col p-3.5">
        <div className="flex items-start gap-2">
          {isRenaming ? (
            <DeckTitleField title={deck.title} label="Presentation title" onRename={rename} onDone={() => setIsRenaming(false)} autoFocus className="flex-1" />
          ) : (
            <Link href={href} title={deck.title} className="line-clamp-2 min-w-0 flex-1 text-[14.5px] leading-snug font-semibold text-card-foreground hover:underline">
              {deck.title}
            </Link>
          )}
          <DropdownMenu modal={false}>
            <DropdownMenuTrigger aria-label={`More actions for ${deck.title}`} className={buttonClassName({ variant: "ghost", size: "icon" })}>
              <MoreHorizontalIcon aria-hidden className="size-4" />
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" collisionPadding={8} className="w-40">
              <DropdownMenuItem className="cursor-pointer" onSelect={() => setIsRenaming(true)}>
                <PencilIcon aria-hidden />
                Rename
              </DropdownMenuItem>
              <DropdownMenuItem variant="destructive" className="cursor-pointer" onSelect={() => setIsConfirmingDelete(true)}>
                <Trash2Icon aria-hidden />
                Delete
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
        <p className="mt-0.5 text-xs text-muted-foreground">
          {deck.plan ? `Outline · ${plannedCount} planned` : isDraft ? "No slides yet" : slideCount} · Edited {formatEdited(deck.updatedAt)} by {editorLabel(attribution, me)}
        </p>
        {(attribution.createdWith === "ai" || deck.brief) && (
          <ul aria-label="Details" className="mt-2 flex flex-wrap gap-1.5 text-[11.5px]">
            {attribution.createdWith === "ai" && (
              <li className="inline-flex items-center gap-1 rounded-full bg-primary/10 px-2 py-0.5 font-medium text-primary">
                <SparklesIcon aria-hidden className="size-3" />
                Created with AI
              </li>
            )}
            {deck.brief && (
              <>
                <li title="Audience" className="inline-flex items-center gap-1 rounded-full border border-border px-2 py-0.5 text-muted-foreground">
                  <UserIcon aria-hidden className="size-3" />
                  <span className="sr-only">Audience: </span>
                  {audienceLabel(deck.brief)}
                </li>
                <li title="Tone" className="inline-flex items-center gap-1 rounded-full border border-border px-2 py-0.5 text-muted-foreground">
                  <MessageSquareIcon aria-hidden className="size-3" />
                  <span className="sr-only">Tone: </span>
                  {TONE_LABELS[deck.brief.tone]}
                </li>
              </>
            )}
          </ul>
        )}
        {renameError && (
          <p role="alert" className="mt-1 text-sm text-destructive">
            {renameError}
          </p>
        )}
        {isDraft && (
          <Link href={href} className={`${buttonClassName({ size: "sm" })} mt-3 w-full`}>
            {deck.plan ? "Continue outline →" : "Continue →"}
          </Link>
        )}
      </div>

      {isConfirmingDelete && (
        <ConfirmDialog
          title="Delete presentation?"
          description={`"${deck.title}" and its ${slideCount} will be permanently deleted. This can't be undone.`}
          confirmLabel="Delete presentation"
          onConfirm={() => useDecksStore.getState().deleteDeck(deck.id)}
          onCancel={() => setIsConfirmingDelete(false)}
        />
      )}
    </li>
  );
}
