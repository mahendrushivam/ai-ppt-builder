import { loadEnvConfig } from "@next/env";
import { drizzle } from "drizzle-orm/node-postgres";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import pg from "pg";
import type { TestProject } from "vitest/node";
import { explainConnectionError } from "../../services/db/connection-hints.mjs";

declare module "vitest" {
  export interface ProvidedContext {
    testDatabaseUrl: string;
  }
}

/**
 * Prepares the database for `npm run test:db`: a separate database (never the dev one), rebuilt
 * from the real migrations on every run so tests always see the current schema.
 */
export default async function setup(project: TestProject) {
  loadEnvConfig(process.cwd());
  const url = testDatabaseUrl();
  const { pathname } = new URL(url);
  const name = decodeURIComponent(pathname.slice(1));
  if (!/^[a-z0-9_]+_test$/.test(name)) {
    throw new Error(`The test database name must end with "_test" (got "${name}"), so tests can never wipe real data.`);
  }

  await createDatabaseIfMissing(url, name);

  const pool = new pg.Pool({ connectionString: url });
  try {
    await pool.query("drop schema if exists drizzle cascade; drop schema public cascade; create schema public;");
    await migrate(drizzle(pool), { migrationsFolder: "drizzle" });
  } finally {
    await pool.end();
  }
  project.provide("testDatabaseUrl", url);
}

function testDatabaseUrl(): string {
  if (process.env.TEST_DATABASE_URL) return process.env.TEST_DATABASE_URL;
  const base = process.env.DATABASE_URL;
  if (!base) {
    throw new Error("Set TEST_DATABASE_URL in .env.test (or .env.test.local) and start the database: npm run db:up");
  }
  const url = new URL(base);
  url.pathname = `${url.pathname.replace(/\/$/, "")}_test`;
  return url.toString();
}

async function createDatabaseIfMissing(url: string, name: string) {
  const admin = new URL(url);
  admin.pathname = "/postgres";
  const client = new pg.Client({ connectionString: admin.toString(), connectionTimeoutMillis: 5000 });
  try {
    await client.connect();
  } catch (error) {
    throw new Error(`Can't reach PostgreSQL for the DB tests.\n${explainConnectionError(error, url)}`);
  }
  try {
    const { rowCount } = await client.query("select 1 from pg_database where datname = $1", [name]);
    if (rowCount === 0) await client.query(`create database "${name}"`);
  } finally {
    await client.end();
  }
}
