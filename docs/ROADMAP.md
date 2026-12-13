# Roadmap — where the app stands (13 December 2026)

The living roadmap is the Claude doc "Budget app — to do": https://claude.ai/artifact/2PuNTdU2NgRfNm3gGQ7u3f
(sections A–E, with a Done tab). Market research: https://claude.ai/artifact/4qA97idU5K7attXx869ncd.
This file is the short version for coding sessions. Keep both in step when something ships.

## Done recently

| When | What |
|---|---|
| Dec 13 | **New Add screen**: built-in keypad, category tiles (most used first, More for the rest), subcategory chips, pills for date / card / who / note / receipt, repeat chips, category guessed from the family's rules as you type. A hand-picked category is saved as the person's choice. |
| Dec 12 | **Android**: `/android/` bridge (Vercel) + step-by-step MacroDroid guide in Family & shortcuts (en/az/ru). Not yet tested on a real Android phone. |
| Dec 12 | **Places are a choice**: Settings → Privacy → *Save where I pay* (database drops the location when off) and *Forget my places*. Map text no longer says "ask Claude". |
| Dec 12 | **90-day cleanup** (migration 0019): raw bank message text, ignored messages and crash reports older than 90 days are deleted nightly; currency notes kept. |
| Dec 12 | **E5 store rules**: Delete my account (in app + `/delete-account/`), privacy / terms / support pages in 3 languages, security headers, logo proxy, signed-out visitors can't call family functions (0018). |
| Dec 12 | **E8 feedback loop**: Send feedback form, anonymous crash reports (max 5 a session, numbers masked, can be switched off). |
| Dec 11–12 | Full Azerbaijani + Russian translation (A2), design pass (B1), polish D1–D3, D5–D7, budget-ring icons. |

## Next, in order

1. **Redesign + new onboarding** — see `docs/REDESIGN.md`. Pick a direction on the design board, build design tokens
   and a hidden *Settings → Look* switch so directions can be compared on a real phone, then restyle Home, Add and
   onboarding first. Onboarding = 6 skippable questions → "Your plan" → first steps.
2. **E1 real-phone check**: iPhone SE size, mobile data, keyboard over fields, notch/home bar.
3. **E2 self-serve setup with 3–5 friends' families** (iPhone and Android). Watch them; fix every stumble.
   Ask Android friends for screenshots of a bank-app and a Google Wallet notification (new reader formats).
4. **E3 every Azerbaijani bank**: Kapital, ABB, Leobank, Unibank, Yelo, Rabita, PASHA, AccessBank… from real samples.
   Unread messages are kept 90 days in `skipped` — look there.
5. **E4 families outside Azerbaijan**: currency per family, more banks.
6. **E6 native app** (iPhone + Android wrapper): Sign in with Apple (required by Apple while Google sign-in exists),
   real widgets, Android reads bank notifications itself (no MacroDroid).
7. **E7 Free / Pro**, **E9 store listing + website**, **E10 TestFlight / Play beta with 20–50 families, then launch in
   Azerbaijan**.

## Waiting on Elmir

- Support email (public pages show "[support email]"), and the developer name as it will appear in the stores.
- Turn on leaked-password protection: Supabase → Authentication (may need a paid plan).
- Make two Apple Pay shortcut versions and share both links in the app: **Apple Pay** (no location) and
  **Apple Pay + map** (with *Get Current Location*).
- The app's name (parked; working name "Budget"). Rejected so far: Ojaq, Damla, Bərəkət, Ortaq, Tempo, Keel, Büdcə,
  Xərc-ideas, SmartXərc, Xərcbin, Xərcnamə, Mangır, Haqq-hesab, Hesabdar. He wants one word, not cringe, about
  spending / money / budget.
- Apple Developer ($99/yr) and Google Play ($25) accounts — when E6 starts.
- Personal: both phones turn on weekly & monthly reports; add the kindergarten bill (₼800); retire the old Google
  Sheet after two calm weeks.

## Known issues

- `app/test/flow.test.cjs` fails before any change (stale selector) — rewrite or delete.
- Category names elsewhere may still show "Home" as *Əsas/Главная* (screen word) instead of *Ev/Дом*; the Add
  screen is fixed with `CAT_WORD` — move that into a shared `catName()` used everywhere.
- The `inbox` edge function in production predates the `placesOff` check in `shared/inbox.js` (the DB trigger covers it).
