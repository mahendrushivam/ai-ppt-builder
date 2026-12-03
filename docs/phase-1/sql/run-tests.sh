#!/usr/bin/env bash
# Verifies the execution schema against a throwaway PostgreSQL 16 database.
# Usage: PGHOST=... PGPORT=... PGUSER=... ./run-tests.sh
set -euo pipefail
cd "$(dirname "$0")"
DB="exec_schema_test_$$"
P=(psql -v ON_ERROR_STOP=1 -q)
"${P[@]}" -d postgres -c "CREATE DATABASE $DB" >/dev/null
trap '"${P[@]}" -d postgres -c "DROP DATABASE IF EXISTS $DB" >/dev/null' EXIT
"${P[@]}" -d "$DB" -f 001_execution_schema.sql   && echo "✔ schema"
"${P[@]}" -d "$DB" -f 002_example_trace.sql      && echo "✔ example trace"
"${P[@]}" -d "$DB" -f 003_queries.sql >/dev/null && echo "✔ queries"
"${P[@]}" -d "$DB" -t -f 004_constraint_tests.sql 2>&1 | grep -c "ok " | xargs -I{} echo "✔ {} constraint checks"
