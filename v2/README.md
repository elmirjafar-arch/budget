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
sh tools/test_env.sh setup     # once: npm install, Chromium, offline supabase-js bundle
sh tools/test_env.sh all       # local Postgres, database + family access rules, shared tests, the app in a browser
GS=../expense_tracker.gs DATA=<your export folder> node shared/test/same_as_sheets.test.mjs   # optional, private data
```
Your own exported data is only read from a folder outside this repo; it is never committed. The app test uses the
invented demo family in `app/test/fixtures/` unless `DATA=` points elsewhere.

## After changing the Apps Script
```
node tools/extract_readers.cjs path/to/expense_tracker.gs && node tools/gen_seed.cjs path/to/expense_tracker.gs && sh tools/sync_shared.sh
```

## The app (`v2/app/`)
Built from `app/src/App.html` by `tools/build_app.py`. `backend.js` keeps the family's data on the phone, syncs with
the database and receives new payments live; `ui.js` adds sign-in, family invites, phone keys and the Android guide.
Live at https://budceaz.vercel.app. See `../CLAUDE.md` for how everything fits together and the working rules.
