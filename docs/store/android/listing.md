# Play Store listing text

Copy is in New Zealand English, metric units, kilojoules by default and `dd/mm/yyyy` dates.

## Fields

| Field | Value |
| --- | --- |
| App name (30 characters max) | Fuelstride |
| Short description (80 characters max) | Training plans, meals and New Zealand grocery lists in one place. |
| Package name | `nz.fuelstride.app` |
| Category | Health & Fitness |
| Secondary category | Food & Drink |
| Content rating | 4+ (general wellbeing information, not medical advice) |
| Support URL | `https://fuelstride.nz/support` |
| Marketing URL | `https://fuelstride.nz` |
| Privacy policy URL | `https://fuelstride.marcusball.nz/privacy` (draft in `docs/PRIVACY.md`, R01) |
| Copyright | © 2026 Fuelstride |

The short description is 66 characters. The URLs are the production defaults in the release build
configuration; confirm the live pages in `docs/OWNER_CHECKLIST.md` before submitting.

## Full description (4000 characters max)

Fuelstride brings your training, food and groceries together around one goal.

**Training that fits your week**
Set a goal, a target date and the days you can train. Fuelstride writes a week-by-week training
plan with a purpose and intensity for every session. You review every plan before it becomes
active, and you can mark today's session done or skip it. Completed workouts from Health Connect
are merged with your plan so history and load sit in one place.

**Meals and targets that match the day**
Every day gets energy, protein, carbohydrate, fat, fibre and fluid targets based on whether it is
a rest, easy, hard or long day. See the day's meals as recipe cards, open a recipe scaled to the
servings you are cooking, and swap a meal or generate a new week. Every generated plan is shown for
review before you accept it.

**Groceries for New Zealand shoppers**
Turn a meal plan's week into a grocery list grouped by aisle, tick items off offline, and choose
your supermarket (Woolworths NZ, PAK'nSAVE, New World, Four Square, FreshChoice, SuperValue, The
Warehouse, Costco NZ or another). Each item links to a search at your chosen retailer. Estimated
totals show where each price came from: prices you entered or scanned from receipts come first,
then a clearly labelled Stats NZ national average. Fuelstride does not scrape supermarket sites.

**A coach that works from your data, only when you allow it**
Ask questions about your training, recovery, meals or list. The coach reads your data only from the
sources you choose in AI settings, and it suggests changes as proposals you accept or reject.
Depending on the server and the key in use, AI requests go to Anthropic's Claude API or Google's
Gemini API (or a personal key you add). Turn AI off with one switch, or choose Not now during
setup. Strava data is shown to you only, never sent to AI, and kept for 7 days.

**Your data stays yours**
Your data comes from Health Connect on your Android phone and the services you connect. You choose
each source's AI permission separately. Export your data or delete your account and data in
Settings at any time. No Fuelstride password: sign in with your Google account, or with a one-time code sent to your
email where the server offers it.

**Things to know**
- This is a fitness and meal-planning tool, not a medical device. It gives general guidance, not
  medical advice. Talk to a health professional about injury, illness or changes to your diet.
- Health Connect access is read-only: Fuelstride reads exercise sessions, heart rate, resting heart
  rate, heart rate variability, sleep, steps, VO2 max, weight, body fat and active and total
  calories burned. It never writes to Health Connect.
- Cloud connections are optional. Garmin and Google Health may not be available in every region or
  account while partner approvals are pending.
- Prices are estimates, not offers from a supermarket. Check the shelf price in store.

## Tags / search terms

training plan, running, marathon, meal plan, groceries, nz, receipts, health connect, workouts,
coach, protein

## What's new in 0.6.0

After a workout, see what to eat and drink. Get a weekly review, move a planned session and
follow fitness, weight and sleep trends.

## Store listing assets

- App icon: adaptive icon with a themed (monochrome) layer, previews in
  `screenshots/50-launcher-icon.png` and `screenshots/51-themed-icon.png`.
- Feature graphic: use the `field.dawn` splash artwork in `screenshots/52-splash.png` (or export a
  1024 × 500 crop from the same field); confirm in Play Console before publishing.
- Phone screenshots: `screenshots/01`–`screenshots/25` (see [screenshots.md](screenshots.md)).
- Large-screen screenshots: `screenshots/40`–`screenshots/45`.
- App Review notes and Health Connect explanations: [health-connect-declaration.md](health-connect-declaration.md).
