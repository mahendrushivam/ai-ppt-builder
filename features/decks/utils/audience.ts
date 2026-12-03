import type { Deck, DeckBrief } from "@/features/deck/types";

/*
 * The Audience filter of All presentations (mock 03b). Audiences are free text, so "Leadership" and
 * "leadership " are one audience. Decks started blank have no brief and only match "All".
 */

export const ALL_AUDIENCES = "all";
const GENERAL = "General";

export function audienceLabel(brief: DeckBrief): string {
  return brief.audience.trim() || GENERAL;
}

function audienceKey(brief: DeckBrief): string {
  return audienceLabel(brief).toLowerCase();
}

/** One option per audience used, A to Z, labelled as first written. */
export function audienceOptions(decks: Deck[]): { value: string; label: string }[] {
  const options = new Map<string, string>();
  for (const deck of decks) {
    if (deck.brief && !options.has(audienceKey(deck.brief))) options.set(audienceKey(deck.brief), audienceLabel(deck.brief));
  }
  return [...options].map(([value, label]) => ({ value, label })).toSorted((a, b) => a.label.localeCompare(b.label));
}

export function matchesAudience(deck: Deck, filter: string): boolean {
  return filter === ALL_AUDIENCES || (deck.brief !== undefined && audienceKey(deck.brief) === filter);
}
