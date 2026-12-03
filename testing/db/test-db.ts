import { sql } from "drizzle-orm";
import { afterAll, afterEach, beforeEach, inject, vi } from "vitest";
import { createDb, type Database } from "@/services/db/client";

/**
 * Gives a DB test file a handle on the test database (prepared by `global-setup.ts`) and empties
 * every table before each test, so tests never depend on each other.
 */
export function setupTestDb(): Database {
  const url = inject("testDatabaseUrl");
  const db = createDb(url);
  beforeEach(async () => {
    // Code under test that calls the app's getDb() (route handlers, guards) uses the test database
    // too. Set before every test, because tests may point it elsewhere (and are unstubbed after).
    vi.stubEnv("DATABASE_URL", url);
    await db.execute(sql`truncate users, sessions, decks, ai_runs, ai_steps, eval_runs restart identity cascade`);
  });
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });
  afterAll(async () => {
    await db.$client.end();
    const appDb = (globalThis as { __appDb?: Database }).__appDb;
    if (appDb) {
      await appDb.$client.end();
      delete (globalThis as { __appDb?: Database }).__appDb;
    }
  });
  return db;
}
