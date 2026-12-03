import { ArrowDownIcon, ArrowUpIcon, ChevronLeftIcon, ChevronRightIcon, MinusIcon, PlusIcon, SparklesIcon, Trash2Icon, XIcon } from "lucide-react";
import { type ReactNode, useState } from "react";
import { flushSync } from "react-dom";
import { Button } from "@/design-system/components/button";
import { Field, fieldClassName } from "@/design-system/components/field";
import type { DeckBrief, SlideLayout } from "@/features/deck/types";
import { LAYOUT_LABELS, TEXT_LENGTH_LABELS, TONE_LABELS } from "@/features/deck/utils/labels";
import { LIMITS, SLIDE_LAYOUTS } from "@/features/deck/utils/schema";
import { SlideVisual } from "../types";
import {
  addOutlineItem,
  type EditableOutline,
  type EditableOutlineItem,
  moveOutlineItem,
  outlineForGeneration,
  removeOutlineItem,
  updateOutlineItem,
} from "../utils/outline-editing";
import { GENERATION_LIMITS } from "../utils/slide-input";
import { OutlineSlidePreview, VISUAL_PLACEHOLDERS } from "./OutlineSlidePreview";

type StoryboardProps = {
  outline: EditableOutline;
  brief: DeckBrief;
  onChange: (outline: EditableOutline) => void;
  onGenerate: () => void;
  onStartOver: () => void;
};

/**
 * The outline review as a storyboard (mock 04): a draft of every planned slide in a grid, and the
 * selected slide's plan on the side (title, layout, visual, key points, position). Nothing is written
 * until the user generates.
 */
export function Storyboard({ outline, brief, onChange, onGenerate, onStartOver }: StoryboardProps) {
  const [selectedId, setSelectedId] = useState(outline.slides[0]?.id ?? null);
  const selectedIndex = Math.max(0, outline.slides.findIndex((item) => item.id === selectedId));
  const selected = outline.slides.at(selectedIndex);
  const isValid = outlineForGeneration(outline) !== null;
  const slideCount = outline.slides.length;

  function addSlide(afterId?: string) {
    const next = addOutlineItem(outline, afterId);
    const added = next.slides.find((item) => !outline.slides.some((existing) => existing.id === item.id));
    onChange(next);
    if (added) {
      // Show the new slide's plan and put the cursor in its title.
      flushSync(() => setSelectedId(added.id));
      const title = document.getElementById("storyboard-slide-title");
      if (title instanceof HTMLInputElement) {
        title.focus();
        title.select();
      }
    }
  }

  function removeSlide(item: EditableOutlineItem) {
    const index = outline.slides.findIndex((candidate) => candidate.id === item.id);
    const next = removeOutlineItem(outline, item.id);
    onChange(next);
    setSelectedId(next.slides[Math.min(index, next.slides.length - 1)]?.id ?? null);
  }

  return (
    <section aria-labelledby="storyboard-heading" className="flex h-full min-h-0 flex-col lg:flex-row">
      <div className="flex min-h-0 flex-1 flex-col">
        <div className="min-h-0 flex-1 overflow-y-auto px-6 py-5">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 id="storyboard-heading" className="text-xl font-semibold">
                Review your storyboard
              </h2>
              <p className="mt-1 text-sm text-muted-foreground">
                A draft of every slide. Select a slide to change its plan. The AI writes the final text, charts and images when you generate.
              </p>
            </div>
            <BriefChips brief={brief} />
          </div>

          <div className="mt-4 max-w-xl">
            <Field label="Presentation title" htmlFor="outline-deck-title">
              <input
                id="outline-deck-title"
                value={outline.deckTitle}
                maxLength={LIMITS.deckTitle}
                onChange={(event) => onChange({ ...outline, deckTitle: event.target.value })}
                className={fieldClassName}
              />
            </Field>
          </div>

          <ol aria-label="Planned slides" className="mt-5 grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {outline.slides.map((item, index) => {
              const isSelected = item.id === selected?.id;
              return (
                <li key={item.id}>
                  <button
                    type="button"
                    aria-current={isSelected || undefined}
                    onClick={() => setSelectedId(item.id)}
                    className={`block w-full overflow-hidden rounded-xl border bg-card text-left shadow-xs transition hover:border-primary/50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring ${isSelected ? "border-primary ring-2 ring-primary/30" : "border-border"}`}
                  >
                    <div className="border-b border-border bg-muted/40 p-2">
                      <OutlineSlidePreview item={item} compact />
                    </div>
                    <div className="flex items-center gap-2 px-3 py-2 text-sm">
                      {/* The name is the visible text ("2 Priorities Content"), plus the planned visual for screen readers. */}
                      <span className={`inline-flex size-5 shrink-0 items-center justify-center rounded text-xs font-medium ${isSelected ? "bg-primary text-primary-foreground" : "bg-muted"}`}>
                        {index + 1}
                      </span>{" "}
                      <span className="min-w-0 flex-1 truncate font-medium">{item.title.trim() || "Untitled slide"}</span>{" "}
                      <span className="shrink-0 text-xs text-muted-foreground">{LAYOUT_LABELS[item.layout]}</span>
                      {item.visual !== SlideVisual.None && <span className="sr-only">{`, with ${item.visual === SlideVisual.Image ? "an image" : `a ${item.visual}`}`}</span>}
                    </div>
                  </button>
                </li>
              );
            })}
            {slideCount < GENERATION_LIMITS.maxSlides && (
              <li>
                <button
                  type="button"
                  onClick={() => addSlide()}
                  className="flex aspect-[16/11] w-full flex-col items-center justify-center gap-1 rounded-xl border border-dashed border-input text-sm text-muted-foreground hover:border-primary/50 hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring"
                >
                  <PlusIcon aria-hidden className="size-5" />
                  Add slide
                </button>
              </li>
            )}
          </ol>
        </div>

        <div className="flex flex-wrap items-center gap-3 border-t border-border bg-card px-6 py-3">
          <Button variant="ghost" onClick={onStartOver}>
            Start over
          </Button>
          <p className="text-sm text-muted-foreground">{summarize(outline)}</p>
          {!isValid && <p className="text-sm text-destructive">The presentation and every slide need a title.</p>}
          <Button variant="primary" disabled={!isValid} onClick={onGenerate} className="ml-auto">
            <SparklesIcon aria-hidden />
            Generate {slideCount} {slideCount === 1 ? "slide" : "slides"}
          </Button>
        </div>
      </div>

      {selected && (
        <SlidePlan
          key={selected.id}
          item={selected}
          index={selectedIndex}
          count={slideCount}
          onChange={(changes) => onChange(updateOutlineItem(outline, selected.id, changes))}
          onSelect={(index) => setSelectedId(outline.slides[index]?.id ?? selected.id)}
          onMove={(direction) => onChange(moveOutlineItem(outline, selected.id, direction))}
          onAddAfter={() => addSlide(selected.id)}
          onRemove={() => removeSlide(selected)}
          canAdd={slideCount < GENERATION_LIMITS.maxSlides}
        />
      )}
    </section>
  );
}

function BriefChips({ brief }: { brief: DeckBrief }) {
  const chips = [`For ${brief.audience || "anyone"}`, TONE_LABELS[brief.tone], `${TEXT_LENGTH_LABELS[brief.length]} text`];
  return (
    <ul aria-label="Presentation settings" className="flex flex-wrap gap-1.5">
      {chips.map((chip) => (
        <li key={chip} className="rounded-full border border-border bg-card px-2.5 py-0.5 text-xs text-muted-foreground">
          {chip}
        </li>
      ))}
    </ul>
  );
}

type SlidePlanProps = {
  item: EditableOutlineItem;
  index: number;
  count: number;
  canAdd: boolean;
  onChange: (changes: Partial<EditableOutlineItem>) => void;
  onSelect: (index: number) => void;
  onMove: (direction: "up" | "down") => void;
  onAddAfter: () => void;
  onRemove: () => void;
};

/** The plan of the selected slide. Every control is a native input, so the panel works from the keyboard. */
function SlidePlan({ item, index, count, canAdd, onChange, onSelect, onMove, onAddAfter, onRemove }: SlidePlanProps) {
  const name = `slide ${index + 1}`;
  const hasColumns = item.layout !== "title" && item.layout !== "section";
  const keyPoints = item.keyPoints;

  function setKeyPoint(pointIndex: number, text: string) {
    onChange({ keyPoints: keyPoints.map((point, candidate) => (candidate === pointIndex ? text : point)) });
  }

  function addKeyPoint() {
    flushSync(() => onChange({ keyPoints: [...keyPoints, ""] }));
    document.getElementById(`storyboard-key-point-${keyPoints.length}`)?.focus();
  }

  return (
    <aside
      aria-label={`Plan of slide ${index + 1}`}
      className="max-h-[60vh] shrink-0 overflow-y-auto border-t border-border bg-card p-4 lg:max-h-none lg:w-80 lg:border-t-0 lg:border-l"
    >
      <div className="flex items-center justify-between">
        <h3 className="text-sm font-semibold">
          Slide {index + 1} of {count}
        </h3>
        <div className="flex gap-0.5">
          <Button size="icon" variant="ghost" aria-label="Previous slide" disabled={index === 0} onClick={() => onSelect(index - 1)}>
            <ChevronLeftIcon aria-hidden />
          </Button>
          <Button size="icon" variant="ghost" aria-label="Next slide" disabled={index === count - 1} onClick={() => onSelect(index + 1)}>
            <ChevronRightIcon aria-hidden />
          </Button>
        </div>
      </div>

      <div className="mt-3 rounded-lg border border-border bg-muted/40 p-2">
        <OutlineSlidePreview item={item} />
      </div>

      <div className="mt-4 space-y-4">
        <Field label="Slide title" htmlFor="storyboard-slide-title">
          <input
            id="storyboard-slide-title"
            value={item.title}
            maxLength={LIMITS.slideTitle}
            onChange={(event) => onChange({ title: event.target.value })}
            className={fieldClassName}
          />
        </Field>

        <fieldset>
          <legend className="mb-1.5 text-xs font-medium">Layout</legend>
          <div className="grid grid-cols-3 gap-1.5">
            {SLIDE_LAYOUTS.map((layout) => (
              <TileOption key={layout} name="storyboard-layout" value={layout} checked={item.layout === layout} onSelect={() => onChange({ layout })} label={LAYOUT_LABELS[layout]}>
                <LayoutIcon layout={layout} />
              </TileOption>
            ))}
          </div>
        </fieldset>

        <fieldset disabled={!hasColumns}>
          <legend className="mb-1.5 text-xs font-medium">Visual</legend>
          <div className="grid grid-cols-4 gap-1.5">
            {Object.values(SlideVisual).map((visual) => {
              const Icon = visual === SlideVisual.None ? MinusIcon : VISUAL_PLACEHOLDERS[visual].icon;
              return (
                <TileOption
                  key={visual}
                  name="storyboard-visual"
                  value={visual}
                  checked={item.visual === visual}
                  onSelect={() => onChange({ visual })}
                  label={visual === SlideVisual.None ? "None" : visual[0].toUpperCase() + visual.slice(1)}
                >
                  <Icon aria-hidden className="size-4" />
                </TileOption>
              );
            })}
          </div>
          {!hasColumns && <p className="mt-1.5 text-xs text-muted-foreground">Title and section slides have no visual.</p>}
        </fieldset>

        <fieldset>
          <legend className="mb-1.5 flex w-full items-baseline justify-between text-xs font-medium">
            Key points
            <span className="font-normal text-muted-foreground">
              {keyPoints.length} of {GENERATION_LIMITS.keyPointsPerSlide}
            </span>
          </legend>
          {!hasColumns && <p className="mb-1.5 text-xs text-muted-foreground">The first one is used as the subtitle.</p>}
          <ul className="space-y-1.5">
            {keyPoints.map((point, pointIndex) => (
              <li key={pointIndex} className="flex items-center gap-1">
                <input
                  id={`storyboard-key-point-${pointIndex}`}
                  aria-label={`Key point ${pointIndex + 1}`}
                  value={point}
                  maxLength={GENERATION_LIMITS.keyPoint}
                  onChange={(event) => setKeyPoint(pointIndex, event.target.value)}
                  className={fieldClassName}
                />
                <Button
                  size="icon"
                  variant="ghost"
                  aria-label={`Remove key point ${pointIndex + 1}`}
                  onClick={() => onChange({ keyPoints: keyPoints.filter((_, candidate) => candidate !== pointIndex) })}
                >
                  <XIcon aria-hidden />
                </Button>
              </li>
            ))}
          </ul>
          {keyPoints.length < GENERATION_LIMITS.keyPointsPerSlide && (
            <Button size="sm" variant="ghost" className="mt-1.5" onClick={addKeyPoint}>
              <PlusIcon aria-hidden />
              Add a key point
            </Button>
          )}
        </fieldset>

        <div role="group" aria-label={`Arrange ${name}`} className="flex flex-wrap gap-1.5 border-t border-border pt-4">
          <Button size="sm" disabled={index === 0} onClick={() => onMove("up")}>
            <ArrowUpIcon aria-hidden />
            Move earlier
          </Button>
          <Button size="sm" disabled={index === count - 1} onClick={() => onMove("down")}>
            <ArrowDownIcon aria-hidden />
            Move later
          </Button>
          <Button size="sm" disabled={!canAdd} onClick={onAddAfter}>
            <PlusIcon aria-hidden />
            Add after
          </Button>
          <Button size="sm" variant="ghost" disabled={count === 1} onClick={onRemove} className="text-destructive hover:bg-destructive/10">
            <Trash2Icon aria-hidden />
            Remove {name}
          </Button>
        </div>
      </div>
    </aside>
  );
}

function TileOption({ name, value, checked, onSelect, label, children }: { name: string; value: string; checked: boolean; onSelect: () => void; label: string; children: ReactNode }) {
  return (
    <label className="flex cursor-pointer flex-col items-center gap-1 rounded-md border border-border px-1 py-1.5 text-center text-[11px] leading-tight text-muted-foreground hover:border-primary/50 has-checked:border-primary has-checked:bg-primary/5 has-checked:font-medium has-checked:text-primary has-focus-visible:outline-2 has-focus-visible:outline-ring has-disabled:cursor-not-allowed has-disabled:opacity-50">
      <input type="radio" name={name} value={value} checked={checked} onChange={onSelect} className="sr-only" />
      {children}
      {label}
    </label>
  );
}

/** A small wireframe of each layout. */
function LayoutIcon({ layout }: { layout: SlideLayout }) {
  const bar = "rounded-sm bg-current opacity-60";
  const frame = "flex h-6 w-9 flex-col gap-0.5 rounded-sm border border-current/40 p-0.5";
  switch (layout) {
    case "title":
      return (
        <span aria-hidden className={`${frame} items-center justify-center`}>
          <span className={`${bar} h-1 w-5`} />
          <span className={`${bar} h-0.5 w-3`} />
        </span>
      );
    case "section":
      return (
        <span aria-hidden className={`${frame} justify-center`}>
          <span className={`${bar} h-1 w-6`} />
        </span>
      );
    case "content":
      return (
        <span aria-hidden className={frame}>
          <span className={`${bar} h-1 w-5`} />
          <span className={`${bar} h-0.5 w-7`} />
          <span className={`${bar} h-0.5 w-6`} />
        </span>
      );
    case "two-column":
    case "comparison":
      return (
        <span aria-hidden className={frame}>
          <span className={`${bar} h-1 w-5`} />
          <span className="flex gap-0.5">
            <span className="flex flex-1 flex-col gap-0.5">
              {layout === "comparison" && <span className={`${bar} h-0.5 w-2 opacity-100`} />}
              <span className={`${bar} h-0.5`} />
              <span className={`${bar} h-0.5`} />
            </span>
            <span className="flex flex-1 flex-col gap-0.5">
              {layout === "comparison" && <span className={`${bar} h-0.5 w-2 opacity-100`} />}
              <span className={`${bar} h-0.5`} />
              <span className={`${bar} h-0.5`} />
            </span>
          </span>
        </span>
      );
  }
}

/** "8 slides · 2 charts · 2 tables · 1 image". */
function summarize(outline: EditableOutline): string {
  const count = (visual: SlideVisual) =>
    outline.slides.filter((item) => item.visual === visual && item.layout !== "title" && item.layout !== "section").length;
  const parts = [plural(outline.slides.length, "slide")];
  const charts = count(SlideVisual.Chart);
  const tables = count(SlideVisual.Table);
  const images = count(SlideVisual.Image);
  if (charts > 0) parts.push(plural(charts, "chart"));
  if (tables > 0) parts.push(plural(tables, "table"));
  if (images > 0) parts.push(plural(images, "image"));
  return parts.join(" · ");
}

function plural(count: number, noun: string): string {
  return `${count} ${noun}${count === 1 ? "" : "s"}`;
}
