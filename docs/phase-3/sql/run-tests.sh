#!/usr/bin/env bash
# Verifies the Phase 3 schema proposal on top of the app's real migrations (drizzle/0000–0006), on a throwaway
# PostgreSQL 16 database. Usage: PGHOST=... PGPORT=... PGUSER=... ./run-tests.sh
set -euo pipefail
cd "$(dirname "$0")"
MIGRATIONS=../../../drizzle
DB="phase3_schema_test_$$"
P=(psql -v ON_ERROR_STOP=1 -q)
# UTF-8 explicitly: full-text search of Hindi (and any non-ASCII text) needs it, whatever the cluster's default is.
"${P[@]}" -d postgres -c "CREATE DATABASE $DB TEMPLATE template0 ENCODING 'UTF8' LC_COLLATE 'C' LC_CTYPE 'C'" >/dev/null
trap '"${P[@]}" -d postgres -c "DROP DATABASE IF EXISTS $DB" >/dev/null' EXIT
for f in "$MIGRATIONS"/000[0-6]_*.sql; do "${P[@]}" -d "$DB" -f "$f" >/dev/null; done && echo "✔ app migrations 0000–0006"
"${P[@]}" -d "$DB" -f 0007_documents_proposal.sql && echo "✔ Phase 3 proposal applies"
"${P[@]}" -d "$DB" -f example_data.sql && echo "✔ example data"
Q=$("${P[@]}" -d "$DB" -t -A -f queries.sql)
echo "$Q" | grep -q "^doc_q3review0001|" || { echo "✘ queries: search didn't find the document"; exit 1; }
echo "$Q" | grep -qx "37" || { echo "✘ queries: the optimistic save didn't return version 37"; exit 1; }
echo "$Q" | grep -qx "asset_oldunused0000001" || { echo "✘ queries: retention didn't pick the unused upload"; exit 1; }
echo "$Q" | grep -q "^50000000-0000-0000-0000-000000000003|doc_meetnotes001|3$" || { echo "✘ queries: the worker didn't claim the queued export"; exit 1; }
echo "$Q" | grep -qx "succeeded|1|t" || { echo "✘ queries: the finished export isn't downloadable"; exit 1; }
echo "✔ queries (list, search incl. Hindi, optimistic save, asset list, quota, retention, export queue: claim → file → download)"
OUT=$("${P[@]}" -d "$DB" -t -f constraint_tests.sql 2>&1) || { echo "$OUT" | grep -E "FAIL|ERROR"; exit 1; }
echo "✔ $(echo "$OUT" | grep -c "ok ") constraint checks"
OUT=$("${P[@]}" -d "$DB" -t -f cascade_tests.sql 2>&1) || { echo "$OUT" | grep -E "FAIL|ERROR"; exit 1; }
echo "✔ $(echo "$OUT" | grep -c "ok ") cascade checks"
