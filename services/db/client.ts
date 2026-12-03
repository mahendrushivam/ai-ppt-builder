import "server-only";
import { drizzle, type NodePgDatabase } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import { getDatabaseEnv } from "@/lib/env";
import { shortDatabaseHint } from "./connection-hints.mjs";
import * as schema from "./schema";

export type Database = NodePgDatabase<typeof schema> & { $client: Pool };

/** Creates a database handle with its own connection pool. The app uses `getDb()`; tests and scripts use this. */
export function createDb(connectionString: string): Database {
  const pool = new Pool({ connectionString, max: 10, idleTimeoutMillis: 30_000, connectionTimeoutMillis: 5_000 });
  // An idle client losing its connection must not crash the server; the pool replaces it.
  pool.on("error", (error) => console.error("Database connection error:", error));
  return drizzle(pool, { schema });
}

// Next.js re-evaluates modules on every edit in development, so the handle lives on globalThis
// to keep one pool per server process instead of one per reload. It remembers its URL: when
// DATABASE_URL changes (Next.js reloads .env.local on save), the old pool is closed and a new one
// is created, so fixing the URL takes effect without restarting the server.
const globalForDb = globalThis as typeof globalThis & { __appDb?: Database; __appDbUrl?: string };

/** The app's database. Created on first use, so a missing DATABASE_URL only fails requests that need it. */
export function getDb(): Database {
  const url = getDatabaseEnv().DATABASE_URL;
  if (globalForDb.__appDb && globalForDb.__appDbUrl !== url) {
    const stale = globalForDb.__appDb;
    globalForDb.__appDb = undefined;
    stale.$client.end().catch(() => undefined);
  }
  if (!globalForDb.__appDb) {
    globalForDb.__appDb = createDb(url);
    globalForDb.__appDbUrl = url;
  }
  return globalForDb.__appDb;
}

/**
 * The message for a "database unavailable" response. Production shows only `publicMessage`;
 * in development the cause and fix are added, because the terminal is easy to miss.
 */
export function unavailableMessage(publicMessage: string, error: unknown): string {
  if (process.env.NODE_ENV === "production") return publicMessage;
  return `${publicMessage} [Development: ${shortDatabaseHint(error, process.env.DATABASE_URL)}]`.slice(0, 500);
}
