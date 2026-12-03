import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

const PROVIDER_KEYS = ["SARVAM_API_KEY", "GROQ_API_KEY", "GEMINI_API_KEY"];

/**
 * The dummy provider keys from `.env.test`, so the mocked-provider tests run every "provider configured" path.
 * Read explicitly from that one file: env loaders that pick a file by NODE_ENV could also read `.env.local`,
 * which holds real keys.
 */
function dummyProviderKeys(): Record<string, string> {
  const entries = readFileSync(new URL("./.env.test", import.meta.url), "utf8")
    .split("\n")
    .map((line) => /^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/.exec(line))
    .flatMap((match) => (match && PROVIDER_KEYS.includes(match[1]) ? [[match[1], match[2]] as const] : []));
  return Object.fromEntries(entries);
}

export default defineConfig({
  resolve: {
    alias: {
      "@": fileURLToPath(new URL("./", import.meta.url)),
      // The real package throws outside React Server Components; tests import server modules directly.
      "server-only": fileURLToPath(new URL("./testing/mocks/server-only.ts", import.meta.url)),
    },
  },
  test: {
    environment: "jsdom",
    // Tests choose the AI mode explicitly (mock-mode tests stub it), whatever is set in the shell. Provider keys are
    // dummies from .env.test; MSW answers every provider URL.
    env: { ...dummyProviderKeys(), AI_MODE: "live" },
    // Editor flow tests type real keystrokes; ~3s alone, but over 5s (the default) when all files run
    // in parallel on a busy machine. 15s still catches a real hang.
    testTimeout: 15_000,
    setupFiles: ["./testing/setup.ts"],
    include: ["**/__tests__/**/*.test.{ts,tsx}"],
    // Database tests need PostgreSQL and run separately: `npm run test:db` (vitest.db.config.mts).
    exclude: ["node_modules/**", ".next/**", "**/*.db.test.ts"],
  },
});
