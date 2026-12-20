# Privacy & security — decisions and facts

Full review (audit, how to manage users' expectations, App Store / Google Play answers):
https://claude.ai/artifact/DR4gASeM9tbvpF8YPnCneV. Public pages: `/privacy/`, `/terms/`, `/support/`, `/delete-account/`
(source `v2/site/content_{en,az,ru}.py`, build `v2/tools/build_pages.py`). Change the page in the same commit as any
feature that changes what is collected or who sees it.

## What is true today (the public promises)

- Families are isolated by row-level security on every table (tested in `supabase/tests/rls_test.sql`).
- Data in Supabase, Frankfurt (EU); HTTPS only; security headers on every page (`vercel.json`).
- No ads, no trackers, no analytics, nothing sold. Third parties: Supabase, Vercel, jsDelivr (supabase-js, tesseract,
  leaflet), OpenStreetMap tiles, Google / DuckDuckGo icon services **through our `/logo/` proxy** (they never see users).
- The developer can technically read the database (to run the service) and says so honestly; never claim "even we
  can't see it" unless end-to-end encryption is built.
- Shortcut keys: 192-bit random, stored only as SHA-256.
- **Places**: only if the person installs the Apple Pay + map shortcut; *Save where I pay* off → the database trigger
  `drop_place_if_off` drops it; *Forget my places* erases saved ones.
- **Raw bank message text** deleted 90 days after the payment (nightly `forget-old-messages`); ignored messages and
  crash reports too.
- **Android bridge** (`api/android.js`) never forwards one-time codes or passwords.
- **Crash reports**: no user, family or payment data; long numbers masked; max 5 a session; can be switched off.
- **Feedback**: linked to the account so it can be answered; table is write-only from the app.
- **Delete my account**: in Settings → Your data, and `/delete-account/` (Google Play needs the web route). If the
  person is the family's only member the whole family is deleted; otherwise shared records stay with the family.

## Store answers (summary — the review doc has the tables)

Apple privacy label: Tracking **No**. Collected, linked, for App Functionality: email, name, other financial info,
payment info (card last 4), precise location (optional), customer support (feedback), other user content (notes,
receipts, raw message text), user ID. Crash data: collected, **not** linked.

Google Play Data safety: encrypted in transit **Yes**; deletion **Yes** (in app + web URL); shared **No** (service
providers don't count). If the Android app ever reads SMS itself, Google's SMS permission rules apply — prefer the
notification route.

Apple also requires **Sign in with Apple** if Google sign-in stays in the iPhone app (guideline 4.8) — build with E6.

## Open risks / to-dos

1. Self-host the three jsDelivr libraries (supply chain, IP exposure).
2. Widget accepts the key in the URL query string → move to a header.
3. Leaked-password protection off in Supabase Auth (Elmir to switch on).
4. Edge functions use `Access-Control-Allow-Origin: *`.
5. Possible later: encrypt notes and raw text with a family key (developer couldn't read them) if users ask.
6. A local lawyer should review the privacy policy and terms (Azerbaijan personal-data law + GDPR) before launch.


## Onboarding answers (Dec 2026)
The five questions before sign-up (goal, who, rough monthly spending, fixed costs, saving goal) are kept only on the phone (localStorage `v2-ob`). When the person creates a family they become ordinary budgets, bills and a goal, and the stored answers are deleted. Nothing new is collected beyond what budgets, bills and goals already hold, so the public privacy page needs no change.


## Location removed (Dec 2026)
The money map, the “Save where I pay” setting and every location feature are gone. The inbox ignores any lat/lng an old shortcut still sends, the browser permission for location is switched off (Permissions-Policy geolocation=()), and OpenStreetMap / Leaflet are no longer loaded. The privacy page says “Location: not collected” in all three languages. Places stored before this change stay in the `transactions.lat/lng` columns until Elmir approves deleting them.


## Receipt screenshots (Dec 2026)
iPhone Back Tap → screenshot → `/shot/` (Vercel) → `public.add_receipt_shot(key, img)` (migration 0021) stores the picture in `receipt_shots`, readable and deletable only by the family (RLS), never by anon. The app reads it on the phone (Tesseract, Azerbaijani) and deletes it after the receipt is saved or thrown away; a nightly job deletes anything older than 7 days. No outside service reads the receipt.

**Since 21 Dec 2026 the screenshot is read on our server, not on the phone:** `api/shot.js` runs on Vercel in **fra1 (Frankfurt)** (`regions` in vercel.json), reads the picture with tesseract.js and the Azerbaijani data bundled from npm (`@tesseract.js-data/aze`, nothing fetched at run time), sends only the text to the inbox as a receipt (same path as a shared receipt page: parts within 10 minutes are joined, items attached to the payment), and drops the picture — it is never written anywhere. Only if nothing readable comes out is the picture kept in `receipt_shots` for the app to read, as before. Privacy page updated in en/az/ru.
