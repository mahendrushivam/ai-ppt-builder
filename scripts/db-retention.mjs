// Deletes expired AI data and sessions now: `npm run db:retention`.
// Uses the same SQL function as the app (drizzle/0001_retention_function.sql).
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
  const { rows } = await client.query("select * from delete_expired_rows()");
  const [{ steps_deleted: steps, runs_deleted: runs, sessions_deleted: sessions }] = rows;
  console.log(`✔ Deleted ${runs} expired AI run(s), ${steps} step(s) and ${sessions} session(s).`);
  // Phase 3: images no document has used for a day.
  const unused = await client.query("delete from assets a where a.created_at < now() - interval '24 hours' and not exists (select 1 from document_assets da where da.asset_id = a.id)");
  console.log(`✔ Deleted ${unused.rowCount} unused image(s).`);
  const files = await client.query("delete from pdf_export_files where expires_at < now()");
  const exports = await client.query("delete from pdf_exports where expires_at < now()");
  console.log(`✔ Deleted ${files.rowCount} expired PDF file(s) and ${exports.rowCount} old export log row(s).`);
} catch (error) {
  // 42883 = function does not exist: the migrations haven't been applied yet.
  console.error(
    error.code === "42883" ? "✘ delete_expired_rows() is missing. Run: npm run db:migrate" : explainConnectionError(error, url),
  );
  process.exitCode = 1;
} finally {
  await client.end().catch(() => undefined);
}
