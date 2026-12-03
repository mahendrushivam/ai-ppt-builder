import { z } from "zod";
import { create } from "zustand";

/*
 * The AI model the user chose for building presentations (Phase 2). One choice per browser, used for the outline,
 * the slides and chat edits; `null` means the server's default (AI_DEFAULT_MODEL). Saving it to the account is a
 * stretch goal (06 §11).
 */

export const MODEL_CHOICE_STORAGE_KEY = "ai-ppt-builder:model-choice";

const storedChoiceSchema = z.object({ version: z.literal(1), model: z.string().min(1).max(120).nullable() });

type ModelChoiceState = {
  /** "provider:model", or null for the server's default. */
  model: string | null;
  /** Whether the choice was read from localStorage (done on first use in the browser, never during server rendering). */
  loaded: boolean;
  setModel: (model: string | null) => void;
};

export const useModelChoiceStore = create<ModelChoiceState>((set) => ({
  model: null,
  loaded: false,
  setModel(model) {
    set({ model, loaded: true });
    try {
      localStorage.setItem(MODEL_CHOICE_STORAGE_KEY, JSON.stringify({ version: 1, model }));
    } catch {
      // A full or blocked storage only means the choice isn't remembered after a reload.
    }
  },
}));

/** Reads the saved choice once. Like every stored value, it is validated; anything invalid means the default. */
export function loadModelChoice(): void {
  if (useModelChoiceStore.getState().loaded) return;
  let model: string | null = null;
  try {
    const raw = localStorage.getItem(MODEL_CHOICE_STORAGE_KEY);
    const parsed = raw === null ? null : storedChoiceSchema.safeParse(JSON.parse(raw));
    if (parsed?.success) model = parsed.data.model;
  } catch {
    // Unreadable storage: use the default.
  }
  useModelChoiceStore.setState({ model, loaded: true });
}

/** The model AI requests should send, or undefined for the server's default. */
export function currentModelChoice(): string | undefined {
  loadModelChoice();
  return useModelChoiceStore.getState().model ?? undefined;
}
