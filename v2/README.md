# Budget v2 — own database instead of Google Sheets

Built next to the current app (the files one folder up keep working unchanged).

| Part | Where | What it does |
|---|---|---|
| Database | `supabase/migrations/` | Families, members, invites, categories, budgets, shop rules, cards, payments, receipts. Every family sees only its own rows (row-level security). |
| Inbox | `supabase/functions/inbox/` | The web address the shortcuts post to. Reads bank messages, Apple Pay, cash and receipts exactly like the Google Sheets script. |
| Shared readers | `shared/` | `readers.js` is copied word-for-word from `expense_tracker.gs` by `tools/extract_readers.cjs`; `logic.js` / `inbox.js` / `import.js` are the parts that worked on sheet rows, rewritten for the database. |
| Import | `shared/import.js` | Copies the history from the Google Sheet (script function `apiExportAll`). Safe to run twice. |

## Tests
```
npm install
sh supabase/tests/run.sh                                   # database + family access rules (local Postgres)
PGHOST=/tmp PGPORT=5433 node shared/test/inbox.test.mjs     # the inbox end to end
GS=../expense_tracker.gs DATA=<your export folder> node shared/test/same_as_sheets.test.mjs
```
Your own exported data is only read from a folder outside this repo; it is never committed.

## After changing the Apps Script
```
node tools/extract_readers.cjs path/to/expense_tracker.gs && node tools/gen_seed.cjs path/to/expense_tracker.gs && sh tools/sync_shared.sh
```

## The app (`v2/app/`)
Same screens as the current app (built from `App.html` by `tools/build_app.py`), with a new data layer:
`backend.js` keeps the family's data on the phone, syncs with the database and receives new payments live;
`ui.js` adds sign-in, family invites, the phone's shortcut key and the history import.
Open it at `https://elmirjafar-arch.github.io/budget/v2/app/`.

Test in a browser against the local database: `node app/test/fake_supabase.mjs 8124 &` then
`REPO=.. DATA=<export folder> SB=<supabase-js esm bundle> node app/test/app.test.cjs`.
