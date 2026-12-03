// Checks that DATABASE_URL points at a reachable PostgreSQL 16+ server: `npm run db:check`.
// Loads .env.local the same way Next.js does, so the app and this script read the same settings.
import { readFileSync } from "node:fs";
import nextEnv from "@next/env";
import pg from "pg";
import { explainConnectionError } from "../services/db/connection-hints.mjs";

nextEnv.loadEnvConfig(process.cwd());

const url = process.env.DATABASE_URL;
if (!url) {
  console.error("DATABASE_URL is not set. Copy .env.example to .env.local first.");
  process.exit(1);
}

const client = new pg.Client({ connectionString: url, connectionTimeoutMillis: 5000 });
try {
  await client.connect();
  const { rows } = await client.query(
    "select current_database() as database, current_setting('server_version_num')::int as version_num, version() as version",
  );
  const [{ database, version_num: versionNum, version }] = rows;
  if (versionNum < 160000) {
    console.error(`Connected to "${database}", but PostgreSQL 16 or newer is required. Found: ${version}`);
    process.exitCode = 1;
  } else {
    console.log(`✔ Connected to "${database}": ${version.split(" on ")[0]}`);
    await checkMigrations(client);
  }
} catch (error) {
  console.error(explainConnectionError(error, url));
  process.exitCode = 1;
} finally {
  await client.end().catch(() => undefined);
}

/** The app needs every migration in drizzle/ applied; a connected but empty database fails sign-in. */
async function checkMigrations(db) {
  const expected = JSON.parse(readFileSync("drizzle/meta/_journal.json", "utf8")).entries.length;
  let applied = 0;
  try {
    ({ rows: [{ applied }] } = await db.query("select count(*)::int as applied from drizzle.__drizzle_migrations"));
  } catch (error) {
    // 42P01 / 3F000: the migrations table (or its schema) doesn't exist yet.
    if (error.code !== "42P01" && error.code !== "3F000") throw error;
  }
  if (applied >= expected) {
    console.log(`✔ All ${expected} migrations applied.`);
  } else {
    console.error(`✘ ${applied} of ${expected} migrations applied, so the app can't sign anyone in. Run: npm run db:migrate`);
    process.exitCode = 1;
  }
}
