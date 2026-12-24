# App Store listing text

Copy is in New Zealand English, metric units, kilojoules by default and `dd/mm/yyyy` dates.

## Fields

| Field | Value |
| --- | --- |
| App name (30 characters max) | Fuelstride |
| Subtitle (30 characters max) | Training, meals and groceries |
| Bundle ID | `nz.fuelstride.app` |
| Primary category | Health & Fitness |
| Secondary category | Food & Drink |
| Age rating | 4+ (no objectionable content; general wellbeing information, not medical advice) |
| Support URL | `https://fuelstride.nz/support` |
| Marketing URL | `https://fuelstride.nz` |
| Privacy policy URL | `https://fuelstride.nz/privacy` (the draft lives in `docs/PRIVACY.md`, R01) |
| Copyright | © 2026 Fuelstride |

The URLs are the production host defaults in `ios/Config/Release.xcconfig`; confirm the live
pages in `docs/OWNER_CHECKLIST.md` before submitting.

## Promotional text (170 characters max)

Build a training plan around your goal, and turn the week's meals into a New Zealand grocery list
with prices from your own receipts. No account passwords.

(167 characters.)

## Description (4000 characters max)

Fuelstride brings your training, food and groceries together around one goal.

**Training that fits your week**
Set a goal, a target date and the days you can train. Fuelstride writes a week-by-week training
plan with a purpose and intensity for every session. You review every plan before it becomes
active, and you can mark today's session done or skip it. Completed workouts from Apple Health
are merged with your plan so history and load sit in one place.

**Meals and targets that match the day**
Every day gets energy, protein, carbohydrate, fat, fibre and fluid targets based on whether it is
a rest, easy, hard or long day. See the day's meals as recipe cards, open a recipe scaled to the
servings you are cooking, and swap a meal or generate a new week. Every generated plan is shown
for review before you accept it.

**Groceries for New Zealand shoppers**
Turn a meal plan's week into a grocery list grouped by aisle, tick items off offline, and choose
your supermarket (Woolworths NZ, PAK'nSAVE, New World, Four Square, FreshChoice, SuperValue, The
Warehouse, Costco NZ or another). Each item links to a search at your chosen retailer. Estimated
totals show where each price came from: prices you entered or scanned from receipts come first,
then a clearly labelled Stats NZ national average. Fuelstride does not scrape supermarket sites.

**A coach that works from your data, only when you allow it**
Ask questions about your training, recovery, meals or list. The coach reads your data only from
the sources you choose in AI settings, and it suggests changes as proposals you accept or reject.
Depending on the server and the key in use, AI requests go to Anthropic's Claude API or Google's
Gemini API (or a personal key you add). Turn AI off with one switch, or choose Not now during
setup. Strava data is shown to you only, never sent to AI, and kept for 7 days.

**Your data stays yours**
Your data comes from Apple Health on your iPhone and the services you connect. You choose each
source's AI permission separately. Export your data or delete your account and data in Settings
at any time. No Fuelstride password: sign in with your Google account, or with a one-time code sent to your
email where the server offers it.

**Things to know**
- This is a fitness and meal-planning tool, not a medical device. It gives general guidance, not
  medical advice. Talk to a health professional about injury, illness or changes to your diet.
- Apple Health access is read-only: Fuelstride reads workouts, heart rate, resting heart rate,
  heart rate variability, sleep, steps, VO2 max, body mass, body fat and active and basal energy.
  It never writes to Apple Health.
- Cloud connections are optional. Garmin and Google Health may not be available in every region
  or account while partner approvals are pending. Where the server allows it, you can connect Garmin
  with a key you create on Garmin Connect.
- You can also import the export file from Apple's Health app. It is read on your iPhone.
- Prices are estimates, not offers from a supermarket. Check the shelf price in store.

## Keywords (100 characters max)

training plan,running,marathon,meal plan,groceries,nz,receipts,health,workouts,coach,protein

(94 characters, comma separated, no spaces.)

## What's new in 0.4.0

Edit your meal preferences and allergies, and get a grocery list that buys for your household. Days
without a training plan say No plan. Fixes for the offline message, expired sign-ins and empty
grocery lists.

## App Review contact and notes

App Review notes and the HealthKit explanation are in
[healthkit-review-notes.md](healthkit-review-notes.md).
