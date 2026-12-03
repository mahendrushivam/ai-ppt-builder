import type { Deck } from "@/features/deck/types";
import type { DeckMeta, EditSource, Person } from "@/services/decks/api";

/*
 * Who created and who last edited a deck, for cards and the "Created by" / "Last edited by"
 * filters. "AI" means the AI made the change (a prompt, chat or generation). A deck created in this
 * tab and not saved yet has no server attribution: it was made by the signed-in user.
 */

export type Attribution = {
  createdWith: EditSource;
  /** null: a former member (their account was deleted). */
  createdBy: Person | null;
  lastEditSource: EditSource;
  updatedBy: Person | null;
};

export function attributionOf(deck: Deck, meta: DeckMeta | undefined, origin: EditSource | undefined, me: Person | null): Attribution {
  if (meta) return meta;
  const createdWith = origin ?? "manual";
  return { createdWith, createdBy: me, lastEditSource: createdWith, updatedBy: me };
}

/** "AI", "you", a collaborator's name, or "a former member". */
export function editorLabel(attribution: Attribution, me: Person | null): string {
  if (attribution.lastEditSource === "ai") return "AI";
  return personLabel(attribution.updatedBy, me);
}

function personLabel(person: Person | null, me: Person | null): string {
  if (person === null) return "a former member";
  return me === null || person.id === me.id ? "you" : person.name;
}

/** Filter values: "anyone", "ai", or "person:<user id>". */
export type ActorFilter = "anyone" | "ai" | `person:${string}`;

export function matchesCreatedBy(attribution: Attribution, filter: ActorFilter): boolean {
  if (filter === "anyone") return true;
  if (filter === "ai") return attribution.createdWith === "ai";
  return attribution.createdWith === "manual" && attribution.createdBy?.id === filter.slice("person:".length);
}

export function matchesEditedBy(attribution: Attribution, filter: ActorFilter): boolean {
  if (filter === "anyone") return true;
  if (filter === "ai") return attribution.lastEditSource === "ai";
  return attribution.lastEditSource === "manual" && attribution.updatedBy?.id === filter.slice("person:".length);
}

/** Everyone who appears in the decks (today: the signed-in user), for the filter menus. */
export function peopleIn(attributions: Attribution[], me: Person | null): { value: ActorFilter; label: string }[] {
  const people = new Map<string, Person>();
  if (me) people.set(me.id, me);
  for (const { createdBy, updatedBy } of attributions) {
    for (const person of [createdBy, updatedBy]) if (person) people.set(person.id, person);
  }
  return [...people.values()].map((person) => ({ value: `person:${person.id}`, label: me && person.id === me.id ? "You" : person.name }));
}
