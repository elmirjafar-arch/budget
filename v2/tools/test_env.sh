#!/bin/sh
# Local test environment: a throwaway Postgres (port 5433, socket /tmp), the database tests, the fake Supabase
# server the browser tests talk to, and a bundled supabase-js so the app runs offline.
#   sh tools/test_env.sh setup   once: npm install, Chromium, the supabase-js bundle
#   sh tools/test_env.sh db      start Postgres, rebuild the test database (all migrations + RLS tests), start the fake server
#   sh tools/test_env.sh all     db, then every test
# Needs PostgreSQL 16 on the PATH (macOS: brew install postgresql@16 && brew link postgresql@16 --force).
set -e
cd "$(dirname "$0")/.."
export PGHOST=${PGHOST:-/tmp} PGPORT=${PGPORT:-5433}
PGDIR=.cache/pg
setup() {
  npm install
  npx playwright install chromium
  mkdir -p .cache
  npx esbuild node_modules/@supabase/supabase-js/dist/module/index.js --bundle --format=esm --outfile=.cache/supabase.esm.js --log-level=warning
  echo "setup done"
}
db() {
  if ! psql -h "$PGHOST" -p "$PGPORT" -U postgres -c 'select 1' >/dev/null 2>&1; then
    if [ ! -d "$PGDIR" ]; then mkdir -p .cache && initdb -D "$PGDIR" -U postgres --auth=trust >/dev/null; fi
    pg_ctl -D "$PGDIR" -o "-p $PGPORT -k $PGHOST" -l .cache/pg.log start >/dev/null; sleep 2
  fi
  pkill -f "node app/test/fake_supabase" 2>/dev/null || true   # it holds connections: the test database can't be dropped while it runs
  sh supabase/tests/run.sh
  (node app/test/fake_supabase.mjs 8124 > .cache/fake.log 2>&1 &) ; sleep 1
}
all() {
  db
  for t in shared/test/*.mjs; do node "$t"; done
  node app/test/app.test.cjs
  sh supabase/tests/run.sh >/dev/null   # the app test changed the data: leave a clean database
}
case "${1:-all}" in setup) setup ;; db) db ;; all) all ;; *) echo "usage: sh tools/test_env.sh setup|db|all"; exit 1 ;; esac
