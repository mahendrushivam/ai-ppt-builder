// What went wrong with the database, in words that say how to fix it. Shared by the db:* scripts,
// the DB test setup, and (in development only) the app's "unavailable" error messages.

/** Drizzle wraps driver errors ("Failed query: …"); the PostgreSQL error with its code is the cause. */
function rootError(error) {
  let current = error;
  while (current && typeof current === "object" && "cause" in current && current.cause && !("code" in current)) {
    current = current.cause;
  }
  return current;
}

function codeOf(error) {
  const root = rootError(error);
  return root && typeof root === "object" && "code" in root ? String(root.code) : "";
}

function messageOf(error) {
  const root = rootError(error);
  return root instanceof Error ? root.message : String(root);
}

function where(url) {
  try {
    const { hostname, port } = new URL(url);
    return `${hostname}:${port || "5432"}`;
  } catch {
    return "the database";
  }
}

/**
 * One sentence: the cause and the fix. Shown next to "unavailable" errors in development.
 * @param {unknown} error
 * @param {string | undefined} url  DATABASE_URL (the password is never included)
 * @returns {string}
 */
export function shortDatabaseHint(error, url) {
  const code = codeOf(error);
  const message = messageOf(error);
  if (!url || message.includes("DATABASE_URL is not set")) {
    return "DATABASE_URL is not set: copy .env.example to .env.local, then restart npm run dev.";
  }
  // 28000 role missing, 28P01 wrong password, 3D000 database missing: another PostgreSQL answered.
  if (code === "28000" || code === "28P01" || code === "3D000") {
    return `${where(url)} answered, but it is not this project's database (${message}). Check the port in DATABASE_URL in .env.local: the project database uses 5433.`;
  }
  if (code === "ECONNREFUSED") {
    return `Nothing is listening on ${where(url)}. Start the database with npm run db:up, or fix the port in DATABASE_URL in .env.local.`;
  }
  if (code === "ENOTFOUND" || code === "EAI_AGAIN") {
    return `The database host in DATABASE_URL was not found (${where(url)}). Check .env.local.`;
  }
  // 42P01 table missing, 42883 function missing: the migrations haven't been applied to this database.
  if (code === "42P01" || code === "42883") {
    return `The database has no tables yet (${message}). Run: npm run db:migrate`;
  }
  return `Database error: ${message}`;
}

/**
 * The longer, multi-line explanation for terminal commands (db:check, test:db).
 * @param {unknown} error
 * @param {string} url
 * @returns {string}
 */
export function explainConnectionError(error, url) {
  const code = codeOf(error);
  const { hostname, port: rawPort, username } = new URL(url);
  const port = rawPort || "5432";
  if (code === "28000" || code === "28P01" || code === "3D000") {
    return [
      `✘ ${messageOf(error)}`,
      `  A PostgreSQL server answered on ${hostname}:${port}, but it is not this project's Docker database`,
      `  (that one always has the role "${username}"). Usually a PostgreSQL installed on your machine`,
      `  (Homebrew, Postgres.app) is listening on the same port and takes "localhost" connections.`,
      `  See who is listening:  lsof -nP -iTCP:${port} -sTCP:LISTEN`,
      `  Fix: stop that server, or run Docker on a free port (DB_PORT=5434 npm run db:up) and use`,
      `  that port in DATABASE_URL (.env.local) and TEST_DATABASE_URL (.env.test.local).`,
    ].join("\n");
  }
  return `✘ ${shortDatabaseHint(error, url)}`;
}
