import { fileURLToPath } from "node:url";
import nextEnv from "@next/env";
import { defineConfig } from "vitest/config";

/**
 * `npm run pdf:worker` (Phase 3): the PDF worker runs as one long Vitest "test", so it shares the app's aliases and the
 * `server-only` stand-in, like `npm run test:db`. Unlike the tests, it reads .env.local (development settings):
 * live runs need real provider keys, and the run is saved in the app database (DATABASE_URL).
 */
const previousNodeEnv = process.env.NODE_ENV;
// Vitest sets NODE_ENV=test, which would make @next/env load .env.test (dummy keys) instead of .env.local.
Object.assign(process.env, { NODE_ENV: "development" });
const { combinedEnv } = nextEnv.loadEnvConfig(process.cwd(), true, { info: () => {}, error: console.error });
Object.assign(process.env, { NODE_ENV: previousNodeEnv });

const env = Object.fromEntries(Object.entries(combinedEnv).flatMap(([key, value]) => (key !== "NODE_ENV" && value !== undefined ? [[key, value]] : [])));

export default defineConfig({
  resolve: {
    alias: {
      "@": fileURLToPath(new URL("./", import.meta.url)),
      "server-only": fileURLToPath(new URL("./testing/mocks/server-only.ts", import.meta.url)),
    },
  },
  test: {
    environment: "node",
    include: ["workers/**/*.run.ts"],
    env,
    // A live run of 10 cases on a few models takes minutes; this only stops a run that hangs.
    testTimeout: 3 * 60 * 60 * 1000,
    // Prints every result as it arrives.
    reporters: ["default"],
    silent: false,
  },
});
