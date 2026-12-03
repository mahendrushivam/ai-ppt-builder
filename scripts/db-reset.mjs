// Empties the local database so `drizzle-kit migrate` can rebuild it: `npm run db:reset`.
// Refuses to touch anything that isn't on this machine; there is no undo.
import nextEnv from "@next/env";
import pg from "pg";
import { explainConnectionError } from "../services/db/connection-hints.mjs";

nextEnv.loadEnvConfig(process.cwd());

const url = process.env.DATABASE_URL;
if (!url) {
  console.error("DATABASE_URL is not set. Copy .env.example to .env.local first.");
  process.exit(1);
}

const { hostname, pathname } = new URL(url);
if (!["localhost", "127.0.0.1", "::1", "[::1]"].includes(hostname)) {
  console.error(`Refusing to reset "${hostname}": db:reset only works on a local database.`);
  process.exit(1);
}

const client = new pg.Client({ connectionString: url, connectionTimeoutMillis: 5000 });
try {
  await client.connect();
  await client.query("drop schema if exists drizzle cascade; drop schema public cascade; create schema public;");
  console.log(`✔ Emptied ${pathname.slice(1)} on ${hostname}. Rebuilding with migrations…`);
} catch (error) {
  console.error(explainConnectionError(error, url));
  process.exitCode = 1;
} finally {
  await client.end().catch(() => undefined);
}
