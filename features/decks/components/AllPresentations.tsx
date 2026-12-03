"use client";

import { SearchIcon } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { Button, buttonClassName } from "@/design-system/components/button";
import { fieldClassName } from "@/design-system/components/field";
import { Notice } from "@/design-system/components/notice";
import { useCurrentUser } from "@/features/auth/components/CurrentUserProvider";
import type { Deck } from "@/features/deck/types";
import { PRESENTATION_SEARCH_ID } from "@/features/shell/utils/sidebar-state";
import { DecksStatus, useDecksStore } from "../hooks/use-decks-store";
import { type ActorFilter, attributionOf, matchesCreatedBy, matchesEditedBy, peopleIn } from "../utils/attribution";
import { ALL_AUDIENCES, audienceOptions, matchesAudience } from "../utils/audience";
import { PresentationCard } from "./PresentationCard";

const PAGE_SIZE = 12;

const FILTERS = [
  { value: "all", label: "All" },
  { value: "drafts", label: "Drafts" },
  { value: "with-slides", label: "With slides" },
] as const;
type Filter = (typeof FILTERS)[number]["value"];

const SORTS = {
  edited: { label: "Last edited", compare: (a: Deck, b: Deck) => b.updatedAt.localeCompare(a.updatedAt) },
  created: { label: "Created", compare: (a: Deck, b: Deck) => b.createdAt.localeCompare(a.createdAt) },
  name: { label: "Name", compare: (a: Deck, b: Deck) => a.title.localeCompare(b.title, undefined, { sensitivity: "base" }) },
} as const;
type Sort = keyof typeof SORTS;

const matchesFilter = (deck: Deck, filter: Filter) =>
  filter === "all" || (filter === "drafts" ? deck.slides.length === 0 : deck.slides.length > 0);

/** All presentations (mock 03b): search, filter, sort, and a card grid, 12 at a time. */
export function AllPresentations({ focusSearch }: { focusSearch: boolean }) {
  const status = useDecksStore((state) => state.status);
  const decks = useDecksStore((state) => state.decks);
  const loadWarning = useDecksStore((state) => state.loadWarning);
  const saveError = useDecksStore((state) => state.saveError);
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<Filter>("all");
  const [sort, setSort] = useState<Sort>("edited");
  const [createdBy, setCreatedBy] = useState<ActorFilter>("anyone");
  const [editedBy, setEditedBy] = useState<ActorFilter>("anyone");
  const [audience, setAudience] = useState(ALL_AUDIENCES);
  const audiences = audienceOptions(decks);
  const me = useCurrentUser();
  const meta = useDecksStore((state) => state.meta);
  const origins = useDecksStore((state) => state.origins);
  const attribution = (deck: Deck) => attributionOf(deck, meta[deck.id], origins[deck.id], me);
  const actorOptions: { value: ActorFilter; label: string }[] = [
    { value: "anyone", label: "Anyone" },
    ...peopleIn(decks.map(attribution), me),
    { value: "ai", label: "AI" },
  ];
  const [visible, setVisible] = useState(PAGE_SIZE);
  const searchRef = useRef<HTMLInputElement>(null);

  // Also when the page is already open and ⌘K / Search navigates to it again.
  useEffect(() => {
    if (focusSearch) searchRef.current?.focus();
  }, [focusSearch]);

  const needle = query.trim().toLowerCase();
  const shown = decks
    .filter(
      (deck) =>
        matchesFilter(deck, filter) &&
        matchesCreatedBy(attribution(deck), createdBy) &&
        matchesEditedBy(attribution(deck), editedBy) &&
        matchesAudience(deck, audience) &&
        (needle === "" || deck.title.toLowerCase().includes(needle)),
    )
    .toSorted(SORTS[sort].compare);

  return (
    <main className="w-full px-6 pt-7 pb-12 sm:px-10">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">All presentations</h1>
          <p className="mt-0.5 text-sm text-muted-foreground">
            {status === DecksStatus.Ready ? `${decks.length} ${decks.length === 1 ? "presentation" : "presentations"}, saved to your account` : "Loading…"}
          </p>
        </div>
        <div className="flex items-center gap-2.5">
          <FilterSelect
            label="Sort"
            value={sort}
            options={(Object.keys(SORTS) as Sort[]).map((value) => ({ value, label: SORTS[value].label }))}
            onChange={setSort}
          />
          <Link href="/?new=1" className={buttonClassName({ variant: "primary" })}>
            + New presentation
          </Link>
        </div>
      </div>

      <div className="mt-5 flex flex-wrap items-center gap-2.5">
        <label className="relative w-full max-w-[14rem]">
          <span className="sr-only">Search presentations</span>
          <SearchIcon aria-hidden className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
          <input
            ref={searchRef}
            id={PRESENTATION_SEARCH_ID}
            type="search"
            value={query}
            onChange={(event) => {
              setQuery(event.target.value);
              setVisible(PAGE_SIZE);
            }}
            placeholder="Search by title"
            className={`${fieldClassName} h-9 pl-8`}
          />
        </label>
        <div role="radiogroup" aria-label="Show" className="inline-flex h-9 overflow-hidden rounded-md border border-input bg-card text-sm">
          {FILTERS.map(({ value, label }) => {
            const count = decks.filter((deck) => matchesFilter(deck, value)).length;
            return (
              <button
                key={value}
                type="button"
                role="radio"
                aria-checked={filter === value}
                onClick={() => {
                  setFilter(value);
                  setVisible(PAGE_SIZE);
                }}
                className={`cursor-pointer border-r border-border px-3 last:border-r-0 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring ${filter === value ? "bg-primary/10 font-semibold text-primary" : ""}`}
              >
                {label} <span className="text-muted-foreground">{count}</span>
              </button>
            );
          })}
        </div>
        <FilterSelect label="Created by" value={createdBy} options={actorOptions} onChange={(value) => { setCreatedBy(value); setVisible(PAGE_SIZE); }} />
        <FilterSelect label="Last edited by" value={editedBy} options={actorOptions} onChange={(value) => { setEditedBy(value); setVisible(PAGE_SIZE); }} />
        {audiences.length > 0 && (
          <FilterSelect
            label="Audience"
            value={audience}
            options={[{ value: ALL_AUDIENCES, label: "All" }, ...audiences]}
            onChange={(value) => {
              setAudience(value);
              setVisible(PAGE_SIZE);
            }}
          />
        )}
      </div>

      <div className="mt-5 space-y-3 empty:hidden">
        {loadWarning && <Notice tone="warning">{loadWarning}</Notice>}
        {saveError && <Notice tone="error">{saveError}</Notice>}
      </div>

      {status === DecksStatus.Loading ? (
        <ul aria-busy="true" aria-label="Loading presentations" className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {[0, 1, 2, 3].map((placeholder) => (
            <li key={placeholder} className="aspect-[4/3] animate-pulse rounded-2xl bg-muted" />
          ))}
        </ul>
      ) : shown.length === 0 ? (
        <div className="mt-5 rounded-2xl border border-dashed border-input px-6 py-14 text-center">
          <p className="font-medium">{decks.length === 0 ? "No presentations yet" : "No presentations match"}</p>
          <p className="mt-1 text-sm text-muted-foreground">
            {decks.length === 0 ? "Start one from Home: describe it and the AI drafts an outline." : "Try another search or filter."}
          </p>
          {decks.length > 0 && (
            <Button
              size="sm"
              className="mt-4"
              onClick={() => {
                setQuery("");
                setFilter("all");
                setCreatedBy("anyone");
                setEditedBy("anyone");
                setAudience(ALL_AUDIENCES);
              }}
            >
              Clear search and filters
            </Button>
          )}
        </div>
      ) : (
        <>
          <ul aria-label="Presentations" className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {shown.slice(0, visible).map((deck) => (
              <PresentationCard key={deck.id} deck={deck} />
            ))}
          </ul>
          {shown.length > visible && (
            <div className="mt-5 flex justify-center">
              <Button size="sm" onClick={() => setVisible((count) => count + PAGE_SIZE)}>
                Show {Math.min(PAGE_SIZE, shown.length - visible)} more
              </Button>
            </div>
          )}
        </>
      )}
    </main>
  );
}

/** A select with its label inside the same compact pill ("Audience  All ▾"), so the toolbar fits on one row. */
function FilterSelect<T extends string>({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: T;
  options: { value: T; label: string }[];
  onChange: (value: T) => void;
}) {
  return (
    <label className="flex h-9 items-center gap-1 rounded-md border border-input bg-card pl-2.5 text-sm whitespace-nowrap text-muted-foreground focus-within:outline-2 focus-within:outline-ring/30">
      {label}
      <select
        value={value}
        onChange={(event) => {
          const option = options.find((candidate) => candidate.value === event.target.value);
          if (option) onChange(option.value);
        }}
        className="h-full cursor-pointer rounded-md bg-transparent pr-1.5 font-medium text-foreground focus:outline-none"
      >
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
    </label>
  );
}
