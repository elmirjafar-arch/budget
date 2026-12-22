# Redesign + onboarding brief

## Design system (Dec 2026 · "quietly confident premium fintech") — on the test app (`dev`)

One token block at the top of the `<style>` in `v2/app/src/App.html` is the only place for colours, type, space, corners,
depth and motion. Components use the tokens; the older names (`--fs-*`, `--sp-*`, `--r-*`) are mapped onto the same scale.
The app always sets `data-theme="light" | "dark"`, so there are no `prefers-color-scheme` blocks.

- Brand: lime `#C6F432`, ink `#111214`. Lime is the brand and the chosen state, not "good". Income is green with "+".
- Type: Inter (interface), Inter Tight (headings, money). Hero 48 · page title 30 · section 22 · card 18 · body 16 ·
  secondary 14 · label 13 · meta 12 (`--t-*`). Money uses tabular numbers.
- Space: 4 · 8 · 12 · 16 · 20 · 24 · 32 · 40 · 48 (`--space-1…9`). Screen edge 16, card padding 20, card gap 16.
- Corners: card 24, tile 16, input 14, button 16. Cards: solid surface + hairline, no blur, no shadow.
  Blur and shadow only on floating things (bottom bar, sheets, menus, top bar when scrolled).
- Bottom bar: ink pill, icon + label for Home · Spending · Plan · Payments, the lime ＋ in the middle; chosen tab lime.
- Text size: Settings → Feel → Text size (Like my iPhone · Standard · Large · Larger). Every type token is multiplied by
  `--ts`; "Like my iPhone" reads the iPhone's Text Size through the `-apple-system-body` font (17px = 1.0) and is the
  default on iPhone. Body text is 16px.
- Motion: iPhone's Reduce Motion stops all animation; repeated things (jar waves) move briefly, then stay still.
- Every swipe action is also a button in the payment's sheet.
- 37 `!important` rules remain: each was tested in the browser and still changes the result; fold them in when those
  components are next touched.
- Layout: phones keep one column and the floating bar. ≥900px every screen is an explicit 12-column grid with fixed
  places per card (no CSS columns); ≥1024px the bar becomes a left sidebar with an "Add payment" button on top.
- Accessibility layer: zoom allowed (no maximum-scale); tappable rows get role=button + keyboard stop, Enter/Space taps;
  sheets take focus, keep Tab inside, Escape closes, focus returns to what opened them. Text colours checked for AA
  in light and dark (success #157a40, warning #a86100 in light).
- Signature — the Month Line: one line is the whole budget. Ink = spent (split by who paid: ink for you, rose for the
  other person, with initials), hatched = bills still to come this month, lime = free, a white notch = where you usually
  are by today. Elmir kept Home's bar and Plan's ring as they were (Dec 2026); the line is used in budget-by-category rows,
  the add-payment budget hint, the insights sheet and the welcome slides. Always with a text legend and an aria-label. Lime means "free money", never "good".
- Insights (insights()): only with evidence — over budget, ahead of budget pace (≥70% used and 15 points ahead of the
  month), the biggest rise against the same days last month (only if it also had ≥₼20 then), bills due within 7 days.
  Quiet by request: none on Home; on Spending one small line under the header (+n), tap → "What changed" sheet.
- Category colours: CAT_COLORS in App.html gives every built-in category one permanent colour (Groceries is always
  lime); a family's own categories get one from CHART by a hash of the name. catColor(name) is the only way charts,
  legends, budget rows, trends, Money flow and the race pick a colour. Never by rank. Inside one category the
  subcategories take CHART in order. Category icons stay ink on the soft lime circle (Elmir's choice).
- Motion tokens: --d-press .12s · --d-1 .15s · --d-2 .25s · --d-3 .4s · --d-chart .75s; --ease (sheets, bars),
  --ease-nav (screen to screen), --spring, --pop (small confirmation), --pop-strong (milestones). Chart entrances play
  only when the data changes (period, filter), not on tab switches or live refresh.
- Controls: one segmented control (.seg2: soft pill track, chosen = raised white pill, 36px), one secondary button
  (.chip-btn: soft fill, ink text, 36px), one primary button (54px, 16px corners, ink in light / lime in dark).
- Shared family: every payment row shows who paid (initial on the icon); the add screen shows the payer; family setup
  says plainly that all payments are shared and there are no private payments.

Status: **built and live (Dec 2026)** — glass, ink and lime (accent lime), Inter / Inter Tight self-hosted; board: https://claude.ai/artifact/6CJ5FevrhESZSRDsF7z4om. Onboarding (5 questions + Your plan) is built in `ui.js` (`onboard`, `planScreen`, `applyPlan`). Older notes below.

Previous status: direction not chosen yet. Elmir agreed the current look "really looks like an iPhone settings page — no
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

## Brand (Dec 2026)
- Name shown everywhere: **Budce** (Home Screen label, title, welcome, sign-in, notifications, share card, public pages).
- Mark: lowercase b from two parts that never touch (pill + half-disc) — "two parts, one budget". Ink on lime app icon.
- Source of truth: `v2/brand/` + `tools/build_brand.py`. Rejected: nested pair (read "lo"), Month Line bar (a toggle),
  ledger b (a list icon), ring b (the old gauge/pie). The old blue-gradient donut-and-manat icon is retired from v2.

## Premium palette (Dec 2026)
- Ivory page #f4efe8, paper cards #fffcf8, sand fills #ebe4d9, espresso text #1c1815, stone #6e655c; apricot #eea07a is the
  brand accent (fills only: + button, app icon, spent bar in dark); terracotta #a94f2b for links; sage/amber/garnet/slate for
  meaning. Dark: night #13110f, cards #221e1b, main button apricot. `--lime` keeps its name but now holds apricot.
- Signature "two parts": the budget bar's spent and left parts are separated by a 4px gap; Home avatar is the family pair
  (your initial in a tall pill, your partner's in a half-disc); empty states show the mark (sand stem, apricot bowl).
- Category colours: the same fixed map, softened (less saturated) to sit with the warm palette.
- Brand kit with tokens and components: the "Budce" Design System artifact.

## Forest & Linen (Dec 2026, replaces Warm Ivory)
- Linen page #f3f1ea, oat cards #fdfcf8, flax fills #e6e2d6, forest text and main buttons #18342b, moss #5f6b62; sage
  #a9cba4 is the brand accent (+ button, app icon, spent bar and main button in dark); fern #2f6b4f for links and "under
  budget". Dark: #0e1814 page, #1a2a23 cards. Token names `--lime`/`--apricot` are kept and hold sage.
- Fraunces (OFL, soft serif) for amounts and headings via `--font-num`; Latin + Azerbaijani covered, ₼ comes from Inter Tight,
  Cyrillic falls back to Inter Tight. Inter stays for text.
- Logo: the same two-part b; wordmark in Fraunces 600; app icon sage b on forest.
- Font (later the same day): Fraunces dropped ("looks like every other site"); amounts, headings and the wordmark are Inter Tight again, text Inter.

## Design system clean-up (Dec 2026)
Token names are semantic now (App.html top `:root`, dark overrides below it):
- brand: `--brand-forest`, `--brand-sage`, `--brand-sage-soft`, `--on-accent` (text on sage/light fills)
- surfaces: `--surface-linen` (page), `--surface-oat` (cards), `--surface-soft`, `--fill-muted` (flax: tracks, chips, inputs),
  `--fill-subtle`, `--surface-overlay`, `--surface-sheet`, `--surface-inverse` + `--on-inverse` (tab bar, undo bar, chosen options)
- text: `--text-primary`, `--text-secondary`, `--text-tertiary`; lines: `--border-subtle`, `--border-overlay`
- actions: `--interactive-primary`, `--interactive-on-primary`; controls: `--control-selected`, `--control-off`
- status/money: `--success`, `--warning`, `--error`, `--savings`; fixed fills with light labels: `--danger-fill`, `--caution-fill`, `--slate-fill`
- data: `--bar-track`, `--bar-spent`, `--series-1`, `--ml-p2` (partner part, clay rose), category colours in `CAT_COLORS`
- type: `--t-hero/title/section/card/body/small/label/meta`, `--t-amount` (56px); corners: `--r-xs/sm/md/lg/xl/card/pill` + roles
  `--r-btn` 16, `--r-input` 14, `--r-tile` 16; sizes `--h-btn` 54, `--h-input` 52; motion `--d-press/1/2/3/chart`, `--ease`, `--spring`, `--pop`.
Removed: `--lime`, `--apricot`, `--ink`, `--sand`, `--glass*`, `--accent`, `--crit`, `--warn`, `--over`, `--income`, `--good`, `--fs-*`, `--sp-*`,
`--r-ctl`, `--r-2xl` and ~25 unused tokens; `.glass` → `.overlay`. A test checks every semantic token resolves.

- Zoom (Dec 2026): the app does not zoom (Elmir: "it is not a photo"). viewport maximum-scale=1, user-scalable=no; Safari pinch blocked via gesturestart; touch-action: manipulation stops double-tap zoom. Bigger text: Settings → Text size (follows the iPhone setting).
