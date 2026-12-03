import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

/**
 * Database integration tests: `npm run test:db`. They need PostgreSQL (`npm run db:up`) and run
 * against a separate `<database>_test` database that is rebuilt from the migrations on every run.
 * Kept out of `npm test`, so the main suite still runs anywhere without a database.
 */
export default defineConfig({
  resolve: {
    alias: {
      "@": fileURLToPath(new URL("./", import.meta.url)),
      "server-only": fileURLToPath(new URL("./testing/mocks/server-only.ts", import.meta.url)),
    },
  },
  test: {
    environment: "node",
    include: ["**/__tests__/**/*.db.test.ts"],
    exclude: ["node_modules/**", ".next/**"],
    globalSetup: ["./testing/db/global-setup.ts"],
    // Files share one database, so they run one at a time.
    fileParallelism: false,
    testTimeout: 15_000,
  },
});
