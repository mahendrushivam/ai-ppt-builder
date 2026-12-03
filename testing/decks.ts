import type { Deck } from "@/features/deck/types";
import { contentSlide, deckWith } from "./fixtures";

/** A deck titled `title`, last edited `minutesAgo` minutes ago, with one slide unless `empty`. */
export function deckEdited(title: string, minutesAgo: number, { empty = false } = {}): Deck {
  const at = new Date(Date.now() - minutesAgo * 60_000).toISOString();
  const base = empty ? deckWith() : deckWith(contentSlide(`${title}-slide`));
  return { ...base, id: `deck_${Math.random().toString(36).slice(2, 14).padEnd(12, "0")}`, title, createdAt: at, updatedAt: at };
}
