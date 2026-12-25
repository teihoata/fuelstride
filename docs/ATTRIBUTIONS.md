# Attributions and licences

This file records the data, brand rules and open-source components Fuelstride must credit. Where
the app's About screen shows an attribution, it should match this file. The owner checklist
(`docs/OWNER_CHECKLIST.md`) includes confirming these before a store release.

## Food composition data: New Zealand FOODfiles™

Fuelstride includes a loader for New Zealand FOODfiles™ `Standard DATA.AP`
(`packages/core/src/nutrition/foodfiles.ts`, `loadFoodfiles`). The data file itself is **not**
committed to this repository; the operator supplies it.

- **Owner:** The New Zealand Institute for Bioeconomy Science Limited (trading as The
  Bioeconomy Science Institute) and the Ministry of Health (New Zealand) on behalf of the Crown.
- **Terms:** [FOODfiles Terms of Use](https://www.foodcomposition.co.nz/terms) and
  [FOODfiles downloads](https://www.foodcomposition.co.nz/foodfiles).
- **Required attribution (New Zealand FOODfiles™ 2024):**

  > Food composition data: New Zealand FOODfiles(TM) 2024, The New Zealand Institute for Bioeconomy
  > Science Limited and the Ministry of Health (New Zealand). Used unaltered.

- **Conditions:** do not modify the data; keep it in its original and unaltered form when
  presenting it; attribute the source on or within the product; tell third parties who receive
  works using the data that the FOODfiles Terms of Use apply; provide access to the works to the
  data owners on request; notify the owners if data security or integrity is threatened.
- **Derived values:** recipe and meal-plan totals are Fuelstride's calculations and must not be
  presented as FOODfiles values.

**Current build note:** the committed seed recipe library uses Fuelstride's own rounded reference
values (`apps/api/src/jobs/meals/foods.ts`), which are deliberately not FOODfiles data. The About
screens already carry FOODfiles credit; before a public launch the owner should either load
licensed FOODfiles data with `loadFoodfiles` (and switch the recipe library to it) or adjust the
About copy so it does not claim FOODfiles as the source of the seed values. See
`packages/core/src/nutrition/README.md` for the loader details and column choices.

Nutrition targets in `packages/core/src/nutrition/targets.ts` follow the **Nutrient Reference
Values for Australia and New Zealand** (NHMRC and the New Zealand Ministry of Health, 2006, updated
2017; [eatforhealth.gov.au](https://www.eatforhealth.gov.au/node/20)). The other scientific sources
and references are listed in `packages/core/src/nutrition/README.md`.

## Grocery prices: Stats NZ

National average grocery prices can be imported by the operator from Stats NZ's Food Price Index
“Selected Monthly Weighted Average Prices” table, including Figure.NZ's mirror of it, with the
importer in `apps/api/src/statsNzPrices.ts` (documented in `apps/api/scripts/README.md`). Each
item's newest month with a value is stored as a price per kg, per litre or each, and shown only as
a labelled `national_average` estimate with that month and its age. No Stats NZ dataset is
committed to this repository; the CSVs in `apps/api/test/fixtures` are invented test samples.

- **Source:** [Stats NZ Food price index](https://www.stats.govt.nz/topics/food-price-index) and
  Infoshare (<https://infoshare.stats.govt.nz/>). A Figure.NZ mirror is at
  <https://figure.nz/table/BbCZ4OW1Nk3LzCX5>.
- **Licence:** Creative Commons Attribution 4.0 International, as stated on
  [Stats NZ copyright](https://www.stats.govt.nz/about-us/copyright/), unless a table says
  otherwise.
- **Required statement (adapted/included in a collection):**

  > This work is based on/includes Stats NZ's data which are licensed by Stats NZ for reuse under
  > the Creative Commons Attribution 4.0 International licence.

- **Use in the app:** national averages are shown only as a labelled estimate with its basis and
  age, not as a shop's price. Fuelstride never scrapes supermarket prices.

## Provider brands and data policies

Fuelstride connects to third-party services. Each name and logo is the trademark of its owner, and
Fuelstride is not affiliated with or endorsed by any of them. Only use a provider's name factually
and follow its current brand and developer guidelines before enabling it.

- **Garmin.** The [Garmin Connect Developer Program](https://developer.garmin.com/gc-developer-program/overview/)
  is operator opt-in after programme approval, and the Garmin agreement limits sharing with
  services Garmin has not approved. The
  [Garmin API Brand Guidelines](https://developer.garmin.com/brand-guidelines/api-brand-guidelines/)
  (July 2025) require Garmin attribution — the Garmin tag logo plus device model, or the text
  “Garmin [model]” — on primary and secondary screens, exports and derived data. The server
  returns the attribution text `Garmin` with Garmin data
  (`packages/connectors/src/garmin/mapping.ts`, `packages/core/src/policy/sources.ts`), and the
  apps show “Garmin” beside Garmin-sourced workouts and on the connection card, except the iOS
  Today Train tile, which shows only sport and distance (the source is on the workout’s own
  screen; settle this against the guidelines before enabling Garmin). Before enabling
  Garmin, the owner must confirm the current brand guidelines' exact logo and device-model
  requirements against the screens and exports, and confirm the agreement allows the AI use the
  app's consent toggle offers.
- **Strava.** Follow the [Strava API Policy](https://www.strava.com/legal/api_policy) and Strava's
  brand guidelines; do not imply Strava endorses Fuelstride. Strava API data is display only:
  forbidden for AI, never served over `/mcp` or to external agents, shared only with the person
  who owns it, and deleted after 7 days. The app shows the policy note “Shown to you only, never
  used by AI, kept 7 days.” and labels Strava-sourced workouts “Strava”. If a Strava activity
  came from Garmin, Garmin attribution is also required (the origin app or device is shown where
  the record provides it). A new Strava API application can connect only one athlete until it is
  upgraded or reviewed.
- **Oura, WHOOP, Polar, Withings and Google Health.** Use the provider's name only to identify
  the connection, follow its developer terms and brand guidelines, and do not use its logo without
  permission. Google Health API scopes are restricted and the integration stays switched off until
  Google's verification and security assessment pass. See
  [Google Health app verification](https://developers.google.com/health/app-verification).
- **Apple Health, HealthKit, Health Connect and Google Play.** Use Apple's and Google's platform
  health UI and permission strings as required; do not imply endorsement. HealthKit and Health
  Connect data are never used for advertising or sold.
- **New Zealand supermarkets.** Woolworths NZ, New World, PAK'nSAVE, Four Square, FreshChoice,
  SuperValue, The Warehouse and Costco NZ are trademarks of their owners. Fuelstride has no
  affiliation with them, shows no copied prices, and links to their public search pages only as a
  hand-off (`packages/core/src/grocery/retailers.ts`). Do not enable any scraping.

## Google sign-in button (iOS)

- **Google Sans** Medium, subset to basic Latin, used only on "Continue with Google". Copyright 2025
  The Google Sans Project Authors, SIL Open Font License 1.1
  (`ios/Fuelstride/Resources/Fonts/GoogleSans-OFL.txt`, which ships in the app).
- The Google "G" comes unaltered from Google's sign-in button assets and is used only on that
  button, under the [branding guidelines](https://developers.google.com/identity/branding-guidelines).

## Open-source components shown in the apps

The About screen of each app lists the main components. Licences of dependencies are in
`package.json`/`package-lock.json` and the Gradle version catalog.

- **Fuelstride** — MIT licence (`LICENSE`).
- **Material Symbols Rounded** icon paths — Apache License 2.0, Google (`material-design-icons`).
  Android maps the paths in `android/design/src/main/kotlin/nz/fuelstride/design/FuelstrideSymbols.kt`.
- **Material Color Utilities** — Apache License 2.0, Google (design token generator).
- **Haze** — Apache License 2.0, Chris Banes (Android glass surfaces).
- **AndroidX and Jetpack Compose, Room, DataStore, WorkManager, Health Connect client** — Apache
  License 2.0, The Android Open Source Project / Google.
- **Ktor, kotlinx.serialization, kotlinx.coroutines** — Apache License 2.0, JetBrains.
- **Hono, Drizzle ORM, Zod, pino and other server dependencies** — licences as declared in
  `node_modules/<package>/LICENSE` and `package-lock.json`.
- **Roboto Flex** — SIL Open Font Licence 1.1 (Copyright 2017 The Roboto Flex Project Authors).
  Android bundles the variable font in `android/design/src/main/res/font/roboto_flex.ttf` with its
  licence file at `android/design/src/main/assets/licenses/roboto-flex-OFL.txt`, shown in the
  About screen. iOS uses the system San Francisco font (and Google Sans on the Google button, above).
- **Google Sans** — SIL Open Font Licence 1.1 (Copyright 2025 The Google Sans Project Authors).
  Android bundles a Latin subset at Medium weight, used only on the "Continue with Google" button, in
  `android/app/src/main/res/font/google_sans_medium.ttf`, with its licence file at
  `android/app/src/main/assets/licenses/google-sans-OFL.txt`.
- **Google "G" logo** — a trademark of Google LLC, cropped unaltered from Google's sign-in asset
  bundle and used only on the sign-in button, under Google's
  [sign-in branding guidelines](https://developers.google.com/identity/branding-guidelines).

When adding a dependency or dataset, add its licence and attribution here and to the app's About
screen if users see it.
