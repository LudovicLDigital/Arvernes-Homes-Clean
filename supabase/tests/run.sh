#!/usr/bin/env bash
# Lance les tests SQL (migrations + RLS) dans une base Postgres jetable.
# Usage : PGHOST=... PGPORT=... PGUSER=postgres supabase/tests/run.sh
# Prérequis : un serveur Postgres 15+ accessible (psql dans le PATH).
set -euo pipefail
cd "$(dirname "$0")"
DB=ahc_test_$$
psql -q -v ON_ERROR_STOP=1 -d postgres -c "create database $DB"
trap 'psql -q -d postgres -c "drop database if exists $DB" >/dev/null' EXIT
psql -q -v ON_ERROR_STOP=1 -d "$DB" -f 00_stub_supabase.sql
for f in ../migrations/*.sql; do
  psql -q -v ON_ERROR_STOP=1 -d "$DB" -f "$f"
done
for f in [1-9]*_test.sql; do
  echo "▶ $f"
  psql -q -v ON_ERROR_STOP=1 -d "$DB" -f "$f"
done
echo "✔ Tous les tests SQL passent"
