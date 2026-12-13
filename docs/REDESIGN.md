# Redesign + onboarding brief

Status: **five looks built on branch `redesign-looks`** (not merged) so Elmir can compare them on his phone with real
data: Classic (today), Midnight (A), Bold colour (B), Warm local (C), Mix (C's colours + A's headlines and 2-column
tiles). Switch with the floating pill (bottom-left), Settings → Look, or a link `?look=classic|midnight|bold|warm|mix`.
Code: `<style id="looks">` and the `LOOKS` block in `App.html` (`applyLook()`, per-look category palettes `LK_PAL`);
fonts self-hosted in `v2/app/fonts/` (OFL). Fonts missing a letter are swapped per language: Bricolage Grotesque has
no ə/Ə or Cyrillic → **Geologica** (az, ru); Manrope has no capital Ə → **Onest** (az); DM Sans → **Onest** (ru);
Fraunces → **Literata** (ru). When a look wins: keep its tokens, delete the others and the switcher.

Round 2 (Elmir: "Midnight has character but looks like apps I've seen a lot — needs its own design"): three looks of
the app's own, listed first in the switcher with a "New" tag. **Xalça** (`?look=xalca`, dark only): a carpet at night,
the Home card is a small rug (woven bands, a slowly turning göl medallion), octagon category tiles, Playfair Display.
**Çek** (`?look=cek`, light + dark): the app is built on receipts, so it looks like one: paper slips with torn edges,
JetBrains Mono digits, a marker stroke under the total, a rubber stamp for the status, a barcode. **Od** (`?look=od`,
dark only): land of fire, charcoal with an ember glow breathing from below, tall Oswald numbers filled with flame.
All three fonts cover ə/Ə and Cyrillic.

Earlier status: direction not chosen yet. Elmir agreed the current look "really looks like an iPhone settings page — no
character, no signature element". Next step: he picks A, B, C or a mix on the design board; then build.

Design board (mock-ups, comment there): https://claude.ai/artifact/DyhEVKpkx8ohLtScjmsrqH
- Row 1–2: the onboarding flow in the *current* look (sign-in, 6 questions, Your plan, First steps). He liked the flow
  and the content of all of it except screen 1 (sign-in: too busy and still bland).
- Row 3: three bolder directions, each with a sign-in screen and the same question restyled.

## Honest critique of the current look (agreed)

1. Grey background, white rounded boxes, one system blue — reads as iOS Settings, not a product.
2. Every screen has the same skeleton (back, bubble, heading, white list, blue button) → feels like a form.
3. Typography is quiet: one font, small jump between heading and body. Big confident headlines carry "premium".
4. No signature element (colour, illustration, object) anyone would remember the app by.
5. No reward or motion: numbers should count up, rings fill, a small celebration when a goal fits.
6. Sign-in tries to show everything at once.

## The three directions

| | A · Midnight | B · Bold colour | C · Warm local |
|---|---|---|---|
| Feel | premium, calm, international | playful, young, confident | warm, family, distinctly Azerbaijani |
| Ground | near-black `#070b14` with soft green + blue glows | full cobalt `#3047ff` hero screens, light lilac `#f4f3ff` content | cream `#f6efe4`, card `#fffaf2` |
| Accent | mint `#2ee6a6` (money colour) | white + one bright colour per item (`#ffd84d #ff6b8b #5fe3b0 #9ab8ff #ffb36b`) | pomegranate `#b3122e`, saffron `#e2a12a`, ink `#2a1d17` |
| Type | Bricolage Grotesque 800 headlines, Inter body | Unbounded headlines, DM Sans body | Fraunces serif (italic accents), Manrope body |
| Signature | glass cards, glowing ring, tilted payment cards | giant ₼ watermark, chat-bubble facts | buta (paisley) line motif, gradient saffron→pomegranate progress |
| Choices | 2-column big tiles | colourful icon rows, chosen row turns dark | soft cards with round tinted icons, red ring when chosen |
| Risk | can feel cold; dark-only identity | loud for an app opened daily | serif + pattern must stay subtle to not feel old |

Recommendation given: **C** for families in Azerbaijan (nobody in budgeting looks like it), **A** for a wider market;
mixing is fine (e.g. C's colours with A's big headlines and tile grid). Dark mode must exist for whichever is chosen.
Before choosing a font, check it covers Azerbaijani (ə ğ ı ö ş ç ü) **and Cyrillic** for Russian (Google Fonts lists
the supported scripts per family); if not, pick a matching fallback per language.

## How to build it

1. **Design tokens**: move colours, fonts, radii, shadows, card and button styles in `App.html` into CSS variables
   grouped per theme (`[data-look="midnight|bold|warm|classic"]`). Many already exist (`--bg --surface --accent
   --sheet-bg --sheet-group --fill --sep --text --text-2 --good --crit`); add font and radius tokens.
2. **Settings → Look** (hidden for now, later maybe a user choice): switches `data-look` on `<html>`, saved in
   localStorage. Lets Elmir compare directions on his own phone with real data.
3. Restyle in this order: **onboarding + sign-in → Home → Add → payment sheet → Plan → the rest**.
4. Motion: count-up numbers, ring fill on load, success moment after adding a payment / reaching a goal. Respect
   `prefers-reduced-motion` (the app already has `CALM()`).
5. Screenshot each step with `tools/shot.cjs` in en + az, light + dark; show Elmir before pushing to main.

## Onboarding spec (content approved)

Asked **before** creating the account (answers kept on the phone, applied when the family is created); people
joining by invite skip it. Every question has Skip. Progress bar, one question per screen, the app "replies" to
the previous answer in a small bubble, and each answer shows its effect live.

1. **What do you want most?** See where money goes / Spend less / Save for something / Pay off a loan or taksit /
   Share money with my partner → what Home puts first.
2. **Who's in this budget?** Just me / Me and my partner / Family with kids / Others too; number of children and
   ages → creates Kids, Childcare categories; prepares the invite step.
3. **About how much does the family spend a month?** Slider (₼500–₼5,000+) and quick chips → starting budget and the
   live line "about ₼80 a day … ₼45 a day is yours to spend".
4. **What do you pay every month?** Rent/mortgage, kindergarten, car loan/leasing, loan/taksit, internet & phone,
   + something else, each with an amount → bills with reminders; "₼995 a month is already spoken for".
5. **Saving for something?** Rainy-day fund / car / summer trip / home / other, amount + date → goal; live
   "₼500 a month" and the effect on safe-to-spend.
6. **Your phone and banks**: iPhone / Android; ABB, Birbank, Leobank, Kapital, Unibank, other → which setup guide
   (Shortcuts or MacroDroid) and how many shortcuts.

Then **Your plan** (safe to spend a day, budget / fixed / savings chips, top 4 category limits split from typical
family shares, the goal) → **First steps** (budget ready ✓, connect Apple Pay/SMS or Android, invite partner, "try
it now: add something you paid today" using the new Add screen). The existing spotlight tour of Home and the
Getting-started checklist stay, after this.

Sign-in screen (to redo in the chosen direction): one strong headline, one living element (payments landing / ring
filling), *Continue with Apple* (when native), *Continue with Google*, *email*, and a trust line "No bank login ·
Only your family sees it · Data in the EU". Remember the last email.

## Lessons taken from Strongy (a gym app Elmir liked) — structure, not style

Take: one question per screen; segmented progress; big tappable choices; Skip; a reacting voice; the live
consequence of an answer; a "your plan" payoff screen. Don't take: photos of people / gym look, paywall before any
value, ten questions.
