import type { DeckBrief, TextLength, Tone } from "@/features/deck/types";

/*
 * How a deck's brief (audience, tone, text length) is put to the model. Shared by outline drafting,
 * slide writing and chat, so every AI request writes for the same reader in the same voice.
 */

const TONE_GUIDANCE: Record<Tone, string> = {
  neutral: "neutral: factual and even-handed",
  formal: "formal: precise, complete phrases, no slang or exclamation marks",
  friendly: "friendly: warm and conversational, plain words, speak to the reader directly",
  persuasive: "persuasive: lead with benefits and evidence, end sections with a clear ask",
};

/** Key points per outline slide, and bullets per block, for each text length. */
export const LENGTH_RULES: Record<TextLength, { keyPoints: [number, number]; bullets: [number, number]; words: number; guidance: string }> = {
  brief: { keyPoints: [2, 3], bullets: [2, 3], words: 8, guidance: "brief: few words per slide, put detail in the speaker notes" },
  balanced: { keyPoints: [2, 5], bullets: [3, 5], words: 15, guidance: "balanced: enough text to stand on its own" },
  detailed: { keyPoints: [3, 6], bullets: [4, 6], words: 25, guidance: "detailed: full sentences, for reading without a presenter" },
};

export function audienceOf(brief: DeckBrief): string {
  return brief.audience.trim() === "" ? "a general audience" : brief.audience.trim();
}

/** Lines for a system prompt: who the deck is for and how it should read. */
export function describeBrief(brief: DeckBrief): string[] {
  return [
    `Audience: ${audienceOf(brief)}. Choose what to include and the level of detail for them.`,
    `Tone: ${TONE_GUIDANCE[brief.tone]}.`,
    `Text length: ${LENGTH_RULES[brief.length].guidance}.`,
  ];
}
