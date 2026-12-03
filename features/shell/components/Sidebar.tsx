"use client";

import { FilePlusIcon, FileTextIcon, FlaskConicalIcon, HomeIcon, KeyRoundIcon, LayoutGridIcon, PanelLeftIcon, PlusIcon, SearchIcon, SparklesIcon } from "lucide-react";
import Link from "next/link";
import { useShallow } from "zustand/react/shallow";
import { useActivityStore } from "@/features/ai/hooks/use-activity-store";
import { AccountMenu } from "@/features/auth/components/AccountMenu";
import type { Deck } from "@/features/deck/types";
import { DecksStatus, useDecksStore } from "@/features/decks/hooks/use-decks-store";
import { useCreateDocument } from "@/features/documents/hooks/use-create-document";
import { focusPresentationSearch } from "../utils/sidebar-state";

export const RECENTS_LIMIT = 10;

type SidebarProps = {
  collapsed: boolean;
  /** Where the user is, to highlight the current page or presentation. */
  pathname: string;
  onToggle: () => void;
  onNewPresentation: () => void;
  /** Called after following a link, e.g. to close the sidebar when it is shown over the page. */
  onNavigate?: () => void;
};

/** The collapsible navigation (mocks 03 and 10): expanded 260px, or a 60px rail of icons. */
export function Sidebar({ collapsed, pathname, onToggle, onNewPresentation, onNavigate }: SidebarProps) {
  const status = useDecksStore((state) => state.status);
  const decks = useDecksStore((state) => state.decks);
  const recents = decks.toSorted((a, b) => b.updatedAt.localeCompare(a.updatedAt)).slice(0, RECENTS_LIMIT);
  const activeDeckId = /^\/decks\/([^/]+)/.exec(pathname)?.[1] ?? null;
  const within = (path: string) => pathname === path || pathname.startsWith(`${path}/`);
  // Phase 2: the model evaluation dashboard and the user's AI provider settings, one click away on every page.
  const aiLinks = [
    { href: "/evals", label: "Model evaluation", Icon: FlaskConicalIcon, current: within("/evals") },
    { href: "/settings/ai", label: "AI providers", Icon: KeyRoundIcon, current: within("/settings/ai") },
  ];

  const nav = [
    { href: "/", label: "Home", Icon: HomeIcon, current: pathname === "/" },
    { href: "/presentations", label: "All presentations", Icon: LayoutGridIcon, current: pathname === "/presentations", count: decks.length },
    // Phase 3: documents.
    { href: "/documents", label: "Documents", Icon: FileTextIcon, current: within("/documents"), count: undefined },
  ];
  const { create: createDocument, creating: creatingDocument } = useCreateDocument();

  if (collapsed) {
    return (
      <nav aria-label="Sidebar" className="flex h-full w-[60px] shrink-0 flex-col items-center gap-1 border-r border-border bg-sidebar py-2.5">
        <RailButton label="Expand sidebar (⌘\)" onClick={onToggle} ariaExpanded={false}>
          <PanelLeftIcon aria-hidden className="size-4" />
        </RailButton>
        <RailButton label="New presentation" onClick={onNewPresentation}>
          <span className="inline-flex size-7 items-center justify-center rounded-full bg-primary text-primary-foreground">
            <PlusIcon aria-hidden className="size-4" />
          </span>
        </RailButton>
        <RailButton label={creatingDocument ? "Creating a document…" : "New document"} onClick={() => void createDocument()}>
          <FilePlusIcon aria-hidden className="size-4" />
        </RailButton>
        {nav.map(({ href, label, Icon, current }) => (
          <Link
            key={href}
            href={href}
            aria-label={label}
            title={label}
            aria-current={current ? "page" : undefined}
            onClick={onNavigate}
            className={`inline-flex size-[38px] items-center justify-center rounded-lg hover:bg-sidebar-accent focus-visible:outline-2 focus-visible:outline-ring ${current ? "bg-sidebar-accent" : ""}`}
          >
            <Icon aria-hidden className="size-4" />
          </Link>
        ))}
        <Link
          href="/presentations?search=1"
          aria-label="Search presentations (⌘K)"
          title="Search (⌘K)"
          onClick={(event) => {
            if (focusPresentationSearch()) event.preventDefault();
            onNavigate?.();
          }}
          className="inline-flex size-[38px] items-center justify-center rounded-lg hover:bg-sidebar-accent focus-visible:outline-2 focus-visible:outline-ring"
        >
          <SearchIcon aria-hidden className="size-4" />
        </Link>
        {aiLinks.map(({ href, label, Icon, current }) => (
          <Link
            key={href}
            href={href}
            aria-label={label}
            title={label}
            aria-current={current ? "page" : undefined}
            onClick={onNavigate}
            className={`inline-flex size-[38px] items-center justify-center rounded-lg hover:bg-sidebar-accent focus-visible:outline-2 focus-visible:outline-ring ${current ? "bg-sidebar-accent" : ""}`}
          >
            <Icon aria-hidden className="size-4" />
          </Link>
        ))}
        <div className="mt-auto">
          <AccountMenu variant="avatar" />
        </div>
      </nav>
    );
  }

  return (
    <nav aria-label="Sidebar" className="flex h-full w-[260px] shrink-0 flex-col border-r border-border bg-sidebar px-2.5 py-2.5">
      <div className="flex h-10 items-center justify-between pr-0.5 pl-1.5">
        <Link href="/" onClick={onNavigate} className="flex items-center gap-2 text-sm font-semibold">
          <span className="inline-flex size-[26px] items-center justify-center rounded-[7px] bg-primary text-primary-foreground">
            <SparklesIcon aria-hidden className="size-3.5" />
          </span>
          Presentation Builder
        </Link>
        <RailButton label="Collapse sidebar (⌘\)" onClick={onToggle} ariaExpanded small>
          <PanelLeftIcon aria-hidden className="size-4" />
        </RailButton>
      </div>

      <button
        type="button"
        onClick={onNewPresentation}
        className="mt-2 flex cursor-pointer items-center gap-2.5 rounded-lg px-2 py-1.5 text-sm font-semibold text-primary hover:bg-sidebar-accent focus-visible:outline-2 focus-visible:outline-ring"
      >
        <span className="inline-flex size-6 items-center justify-center rounded-full bg-primary text-primary-foreground">
          <PlusIcon aria-hidden className="size-4" />
        </span>
        New presentation
      </button>
      <button
        type="button"
        onClick={() => void createDocument()}
        disabled={creatingDocument}
        className="flex cursor-pointer items-center gap-2.5 rounded-lg px-2 py-1.5 text-sm font-medium hover:bg-sidebar-accent focus-visible:outline-2 focus-visible:outline-ring disabled:opacity-60"
      >
        <span className="inline-flex size-6 items-center justify-center">
          <FilePlusIcon aria-hidden className="size-4" />
        </span>
        {creatingDocument ? "Creating…" : "New document"}
      </button>

      <ul className="mt-1.5 space-y-0.5">
        {nav.map(({ href, label, Icon, current, count }) => (
          <li key={href}>
            <Link
              href={href}
              aria-current={current ? "page" : undefined}
              onClick={onNavigate}
              className={`flex items-center gap-2.5 rounded-lg px-2 py-1.5 text-sm hover:bg-sidebar-accent focus-visible:outline-2 focus-visible:outline-ring ${current ? "bg-sidebar-accent font-semibold" : ""}`}
            >
              <Icon aria-hidden className="size-4" />
              {label}
              {count !== undefined && status === DecksStatus.Ready && <span className="ml-auto text-xs text-muted-foreground">{count}</span>}
            </Link>
          </li>
        ))}
        <li>
          <Link
            href="/presentations?search=1"
            onClick={(event) => {
              if (focusPresentationSearch()) event.preventDefault();
              onNavigate?.();
            }}
            className="flex items-center gap-2.5 rounded-lg px-2 py-1.5 text-sm hover:bg-sidebar-accent focus-visible:outline-2 focus-visible:outline-ring"
          >
            <SearchIcon aria-hidden className="size-4" />
            Search
            <kbd className="ml-auto rounded border border-border bg-card px-1 text-[11px] text-muted-foreground">⌘K</kbd>
          </Link>
        </li>
        {aiLinks.map(({ href, label, Icon, current }) => (
          <li key={href}>
            <Link
              href={href}
              aria-current={current ? "page" : undefined}
              onClick={onNavigate}
              className={`flex items-center gap-2.5 rounded-lg px-2 py-1.5 text-sm hover:bg-sidebar-accent focus-visible:outline-2 focus-visible:outline-ring ${current ? "bg-sidebar-accent font-semibold" : ""}`}
            >
              <Icon aria-hidden className="size-4" />
              {label}
            </Link>
          </li>
        ))}
      </ul>

      <h2 className="px-2 pt-4 pb-1.5 text-xs font-medium text-muted-foreground">Recents</h2>
      <div className="min-h-0 flex-1 overflow-y-auto">
        <Recents status={status} recents={recents} total={decks.length} activeDeckId={activeDeckId} onNavigate={onNavigate} />
      </div>

      <div className="border-t border-border pt-2">
        <AccountMenu variant="row" />
      </div>
    </nav>
  );
}

function Recents({
  status,
  recents,
  total,
  activeDeckId,
  onNavigate,
}: {
  status: DecksStatus;
  recents: Deck[];
  total: number;
  activeDeckId: string | null;
  onNavigate?: () => void;
}) {
  // Decks with an AI request running in this tab get a pulsing dot.
  const workingDeckIds = useActivityStore(useShallow((state) => state.runs.filter((run) => run.status === "running").map((run) => run.deckId)));
  if (status === DecksStatus.Loading) {
    return (
      <ul aria-busy="true" aria-label="Loading recent presentations" className="space-y-1.5 px-2">
        {[0, 1, 2].map((row) => (
          <li key={row} className="h-5 animate-pulse rounded bg-sidebar-accent" />
        ))}
      </ul>
    );
  }
  if (recents.length === 0) {
    return <p className="px-2 text-xs leading-relaxed text-muted-foreground">No presentations yet. Describe one on the Home page and it will show up here.</p>;
  }
  return (
    <>
      <ul aria-label="Recent presentations" className="space-y-0.5">
        {recents.map((deck) => (
          <li key={deck.id}>
            <Link
              href={`/decks/${deck.id}`}
              aria-current={deck.id === activeDeckId ? "page" : undefined}
              aria-label={workingDeckIds.includes(deck.id) ? `${deck.title} (the AI is working on it)` : undefined}
              onClick={onNavigate}
              className={`flex items-center gap-2 rounded-md px-2 py-1.5 text-[13.5px] hover:bg-sidebar-accent focus-visible:outline-2 focus-visible:outline-ring ${deck.id === activeDeckId ? "bg-sidebar-accent font-semibold" : ""}`}
            >
              <span className="min-w-0 flex-1 truncate">{deck.title}</span>
              {deck.plan && <span className="shrink-0 text-[11px] font-medium text-muted-foreground">Outline</span>}
              {workingDeckIds.includes(deck.id) && (
                <span aria-hidden title="The AI is working on it" className="size-2 shrink-0 animate-pulse rounded-full bg-primary motion-reduce:animate-none" />
              )}
            </Link>
          </li>
        ))}
      </ul>
      {total > recents.length && (
        <Link href="/presentations" onClick={onNavigate} className="mt-1 block px-2 py-1.5 text-[13px] text-muted-foreground hover:text-foreground">
          View all {total} →
        </Link>
      )}
    </>
  );
}

function RailButton({
  label,
  onClick,
  ariaExpanded,
  small = false,
  children,
}: {
  label: string;
  onClick: () => void;
  ariaExpanded?: boolean;
  small?: boolean;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      title={label}
      aria-expanded={ariaExpanded}
      className={`inline-flex cursor-pointer items-center justify-center rounded-lg text-foreground hover:bg-sidebar-accent focus-visible:outline-2 focus-visible:outline-ring ${small ? "size-8" : "size-[38px]"}`}
    >
      {children}
    </button>
  );
}
