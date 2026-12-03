// Starts, stops and opens the project's database: `npm run db:up | db:down | db:psql | db:logs`.
//
// With Docker (your machine): runs docker-compose.yml, as before.
// Without Docker, but with PostgreSQL 16+ installed (sandboxes, CI containers): runs a local server
// with the SAME settings as the Docker one (port 5435 or DB_PORT, role app, database
// ai_ppt_builder), with its data in ./.pgdata (git-ignored). Everything else (`db:migrate`,
// `test:db`, `npm run dev`) can't tell the difference.
//
// Local development only: the database has no password ("trust" authentication) and only accepts
// connections from this machine (127.0.0.1). Databases created before this change still asked for
// a password; `db:up` switches them over in place, keeping their data.
import { spawnSync } from "node:child_process";
import {
  existsSync,
  readFileSync,
  writeFileSync,
  appendFileSync,
} from "node:fs";
import path from "node:path";
import pg from "pg";

const USER = "app";
const DATABASE = "ai_ppt_builder";
const PORT = process.env.DB_PORT ?? "5435";
const DATA_DIR = path.resolve(".pgdata");
const LOG_FILE = path.join(DATA_DIR, "server.log");

// pg_hba.conf rule lines (not comments) that still ask for a password.
const PASSWORD_RULE = /^(?!\s*#)(.*\s)(scram-sha-256|md5|password)\s*$/gm;

const command = process.argv[2];
const commands = { up, down, psql, logs };
if (!(command in commands)) {
  console.error(
    `Usage: node scripts/db-local.mjs <${Object.keys(commands).join("|")}>`,
  );
  process.exit(1);
}
await commands[command]();

// ---------------------------------------------------------------------------

function run(bin, args, options = {}) {
  return spawnSync(bin, args, { encoding: "utf8", ...options });
}

function dockerAvailable() {
  // `docker info` fails when the CLI is missing *or* the daemon isn't running.
  return run("docker", ["info"], { stdio: "ignore" }).status === 0;
}

/** Major version of the installed PostgreSQL server binaries, or null when there are none. */
function nativePostgresMajor() {
  const result = run("pg_ctl", ["--version"]);
  if (result.status !== 0) return null;
  const match = /(\d+)(?:\.\d+)?/.exec(result.stdout);
  return match ? Number(match[1]) : null;
}

function mode() {
  if (process.env.DB_MODE === "docker" || process.env.DB_MODE === "native")
    return process.env.DB_MODE;
  if (dockerAvailable()) return "docker";
  const major = nativePostgresMajor();
  if (major !== null && major >= 16) return "native";
  console.error(
    major === null
      ? "✘ Neither Docker nor PostgreSQL is available. Install Docker (recommended) or PostgreSQL 16+."
      : `✘ Docker is not available and the installed PostgreSQL is ${major}; version 16 or newer is needed.`,
  );
  process.exit(1);
}

function compose(args) {
  const result = run("docker", ["compose", ...args], { stdio: "inherit" });
  process.exit(result.status ?? 1);
}

function nativeRunning() {
  return (
    existsSync(path.join(DATA_DIR, "PG_VERSION")) &&
    run("pg_ctl", ["-D", DATA_DIR, "status"]).status === 0
  );
}

/** Docker: switch a database volume created with a password to passwordless, keeping its data. */
function dockerDropPassword() {
  const script = [
    'f="$PGDATA/pg_hba.conf"',
    `grep -qE '^[^#]*(scram-sha-256|md5|password)[[:space:]]*$' "$f" || exit 0`,
    `sed -i -E '/^[[:space:]]*#/!s/(scram-sha-256|md5|password)[[:space:]]*$/trust/' "$f"`,
    `psql -qAt -U ${USER} -d postgres -c 'select pg_reload_conf()' >/dev/null`,
    "echo switched",
  ].join(" && ");
  const result = run("docker", ["compose", "exec", "-T", "db", "sh", "-c", script]);
  if (result.status !== 0) {
    console.error(`✘ Could not switch the database to passwordless:\n${result.stderr}`);
    process.exit(1);
  }
  if (result.stdout.includes("switched"))
    console.log("✔ Switched the existing database to passwordless (data kept).");
}

/** Native: same as dockerDropPassword for ./.pgdata. Returns true when pg_hba.conf changed. */
function nativeDropPassword() {
  const hba = path.join(DATA_DIR, "pg_hba.conf");
  const before = readFileSync(hba, "utf8");
  const after = before.replace(PASSWORD_RULE, "$1trust");
  if (after === before) return false;
  writeFileSync(hba, after);
  console.log("✔ Switched the existing database to passwordless (data kept).");
  return true;
}

async function up() {
  if (mode() === "docker") {
    const result = run("docker", ["compose", "up", "-d", "--wait", "db"], {
      stdio: "inherit",
    });
    if (result.status !== 0) process.exit(result.status ?? 1);
    dockerDropPassword();
    process.exit(0);
  }

  if (!existsSync(path.join(DATA_DIR, "PG_VERSION"))) {
    console.log(
      `No Docker here: creating a local PostgreSQL in ${path.relative(process.cwd(), DATA_DIR)}/ (same settings as Docker).`,
    );
    const init = run("initdb", [
      "-D",
      DATA_DIR,
      "-U",
      USER,
      "--auth=trust",
      "-E",
      "UTF8",
      "--locale=C",
    ]);
    if (init.status !== 0) {
      console.error(`✘ initdb failed:\n${init.stderr}`);
      process.exit(1);
    }
    // TCP on localhost only, like the Docker port mapping; no Unix socket (avoids path-length issues).
    appendFileSync(
      path.join(DATA_DIR, "postgresql.conf"),
      "\nlisten_addresses = 'localhost'\nunix_socket_directories = ''\n",
    );
  }

  const changed = nativeDropPassword();
  if (nativeRunning()) {
    if (changed) run("pg_ctl", ["-D", DATA_DIR, "reload"]);
    console.log(`✔ Local PostgreSQL is already running on localhost:${PORT}.`);
  } else {
    const start = run("pg_ctl", [
      "-D",
      DATA_DIR,
      "-l",
      LOG_FILE,
      "-w",
      "-o",
      `-p ${PORT}`,
      "start",
    ]);
    if (start.status !== 0) {
      console.error(
        `✘ PostgreSQL did not start. Last log lines:\n${tail(LOG_FILE, 8)}`,
      );
      process.exit(1);
    }
  }

  const client = new pg.Client({
    host: "localhost",
    port: Number(PORT),
    user: USER,
    database: "postgres",
  });
  await client.connect();
  const { rowCount } = await client.query(
    "select 1 from pg_database where datname = $1",
    [DATABASE],
  );
  if (rowCount === 0) await client.query(`create database ${DATABASE}`);
  await client.end();
  console.log(
    `✔ Local PostgreSQL is running on localhost:${PORT} (database ${DATABASE}). Next: npm run db:migrate`,
  );
}

function down() {
  if (mode() === "docker") compose(["down"]);
  if (!nativeRunning()) {
    console.log("Local PostgreSQL is not running.");
    return;
  }
  const stop = run("pg_ctl", ["-D", DATA_DIR, "-m", "fast", "-w", "stop"]);
  if (stop.status !== 0) {
    console.error(`✘ Could not stop PostgreSQL:\n${stop.stderr}`);
    process.exit(1);
  }
  console.log("✔ Stopped local PostgreSQL (data kept in .pgdata/).");
}

function psql() {
  if (mode() === "docker")
    compose([
      "exec",
      "db",
      "psql",
      "-U",
      USER,
      "-d",
      DATABASE,
      ...process.argv.slice(3),
    ]);
  const url = `postgres://${USER}@localhost:${PORT}/${DATABASE}`;
  const result = run("psql", [url, ...process.argv.slice(3)], {
    stdio: "inherit",
  });
  process.exit(result.status ?? 1);
}

function logs() {
  if (mode() === "docker") compose(["logs", "-f", "db"]);
  console.log(
    existsSync(LOG_FILE)
      ? readFileSync(LOG_FILE, "utf8")
      : "No local PostgreSQL log yet.",
  );
}

function tail(file, lines) {
  return existsSync(file)
    ? readFileSync(file, "utf8").trim().split("\n").slice(-lines).join("\n")
    : "(no log)";
}
