import { loadEnvConfig } from "@next/env";
import { defineConfig } from "drizzle-kit";

// Same settings as the app: .env.local (and friends) are loaded the way Next.js loads them.
loadEnvConfig(process.cwd());

const url = process.env.DATABASE_URL;
if (!url) throw new Error("DATABASE_URL is not set. Copy .env.example to .env.local first.");

export default defineConfig({
  dialect: "postgresql",
  schema: "./services/db/schema.ts",
  out: "./drizzle",
  dbCredentials: { url },
  strict: true,
  verbose: true,
});
