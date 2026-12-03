#!/usr/bin/env bash
# Verifies the Phase 2 schema proposal on top of the app's real migrations (drizzle/0000–0003), on a throwaway
# PostgreSQL 16 database. Usage: PGHOST=... PGPORT=... PGUSER=... ./run-tests.sh
set -euo pipefail
cd "$(dirname "$0")"
MIGRATIONS=../../../drizzle
DB="phase2_schema_test_$$"
P=(psql -v ON_ERROR_STOP=1 -q)
"${P[@]}" -d postgres -c "CREATE DATABASE $DB" >/dev/null
trap '"${P[@]}" -d postgres -c "DROP DATABASE IF EXISTS $DB" >/dev/null' EXIT
for f in "$MIGRATIONS"/000[0-3]_*.sql; do "${P[@]}" -d "$DB" -f "$f"; done && echo "✔ app migrations 0000–0003"
"${P[@]}" -d "$DB" -f 0004_phase2_proposal.sql && echo "✔ Phase 2 proposal applies"
"${P[@]}" -d "$DB" -f example_data.sql && echo "✔ example data"
"${P[@]}" -d "$DB" -f queries.sql >/dev/null && echo "✔ queries"
OUT=$("${P[@]}" -d "$DB" -t -f constraint_tests.sql 2>&1) || { echo "$OUT" | grep -E "FAIL|ERROR"; exit 1; }
echo "✔ $(echo "$OUT" | grep -c "ok ") constraint and cascade checks"
