/**
 * Runs once when the Next.js server starts. Checks AI_MODE up front, so an invalid value, or the
 * development-only `mock` mode in a production build, stops the server instead of failing later.
 */
export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  const { getAiMode } = await import("./lib/env");
  const mode = getAiMode();
  if (mode === "mock") console.warn("⚠ AI_MODE=mock: AI responses are canned (services/ai/mock). Set AI_MODE=live for Sarvam.");

  // Evaluations queued from the dashboard (Phase 2, M6): resume the queue after a restart, and mark runs that were
  // running in a stopped process as interrupted. Skipped without a database (e.g. during a first setup).
  if (process.env.DATABASE_URL) {
    const { kickEvalWorker } = await import("./services/evals/worker");
    kickEvalWorker();
  }
}
