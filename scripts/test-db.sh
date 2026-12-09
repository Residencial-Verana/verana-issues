#!/usr/bin/env bash
# Runs the migrations and the schema tests on a throwaway database.
# Uses the standard PGHOST / PGPORT / PGUSER variables, for example:
#   PGHOST=localhost PGPORT=5432 PGUSER=postgres scripts/test-db.sh
set -euo pipefail
cd "$(dirname "$0")/.."
db="verana_test_$$"
psql -d postgres -qc "create database $db"
trap 'psql -d postgres -qc "drop database if exists $db" >/dev/null' EXIT
psql -d "$db" -q -v ON_ERROR_STOP=1 -f supabase/tests/supabase_stub.sql
for f in supabase/migrations/*.sql; do psql -d "$db" -q -v ON_ERROR_STOP=1 -f "$f"; done
psql -d "$db" -v ON_ERROR_STOP=1 -f supabase/tests/schema_test.sql
