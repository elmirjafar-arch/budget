#!/bin/sh
# Runs the database tests on a throwaway local Postgres database.
set -e
cd "$(dirname "$0")/.."
DB=budget_test; P="psql -h ${PGHOST:-/tmp} -p ${PGPORT:-5433} -U postgres -q"
$P -c "drop database if exists $DB" -c "create database $DB" >/dev/null 2>&1
for f in tests/supabase_shim.sql migrations/*.sql; do $P -d $DB -v ON_ERROR_STOP=1 -f "$f" >/dev/null; done
$P -d $DB -f tests/rls_test.sql 2>&1 | grep -v "^$"
