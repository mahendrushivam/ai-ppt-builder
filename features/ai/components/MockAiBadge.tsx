import { getAiMode } from "@/lib/env";

/**
 * A small, always-visible marker while the server runs with AI_MODE=mock, so canned AI responses
 * are never mistaken for the real model. Rendered on the server; it never blocks clicks. Bottom centre: every corner of the app holds controls.
 */
export function MockAiBadge() {
  let mode: string;
  try {
    mode = getAiMode();
  } catch {
    // An invalid AI_MODE already stops the server at start-up (instrumentation.ts).
    return null;
  }
  if (mode !== "mock") return null;

  return (
    <p className="pointer-events-none fixed bottom-3 left-1/2 z-50 -translate-x-1/2 rounded-full border border-warning-foreground/30 bg-warning px-2.5 py-1 text-xs font-medium text-warning-foreground shadow-sm">
      Mock AI · canned responses
    </p>
  );
}
