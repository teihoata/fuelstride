# Fuelstride build plan

Each task below is built by one agent in its own branch and merges when its checks pass. `After`
lists the tasks that must be merged first. Tick a task here when it is merged.

Every task also follows `AGENTS.md`. "Done when" always includes: the checks for the part you
touched pass, new code has tests, and the docs you made untrue are updated.

## Progress

### Foundations
- [x] T01 Server workspace scaffold
- [x] T02 Android app scaffold
- [x] T03 iOS app scaffold
- [x] T04 Core domain schemas
- [x] T05 API contracts and fixtures
- [x] T06 Design token generator

### Server
- [x] T07 API foundation
- [x] T08 Training analytics engine
- [x] T09 Nutrition engine
- [x] T10 Grocery engine
- [x] T11 Provider adapter framework
- [x] T12 WHOOP and Polar adapters
- [x] T13 Withings and Google Health
- [x] T14 Garmin and Strava adapters
- [x] T15 Workout file import
- [x] T16 AI plan generators
- [x] T17 AI coach agent
- [x] T18 Ingest and data routes
- [x] T19 Provider connections API
- [x] T20 Training plan API
- [x] T21 Nutrition and meals API
- [x] T22 Grocery and prices API
- [x] T23 Coach chat API
- [x] T24 MCP server and tokens
- [x] T25 Server deploy and ops
- [x] T26 API authorisation audit
- [x] T27 API journey test

### Android
- [x] A01 Android design system
- [x] A02 Android data layer
- [x] A03 Android Health Connect sync
- [x] A04 Android onboarding flow
- [x] A05 Android Today and Train
- [x] A06 Android Fuel screens
- [x] A07 Android Shop screens
- [x] A08 Android Coach chat
- [x] A09 Android Settings screens
- [x] A10 Android release readiness

### iOS
- [x] I01 iOS design system
- [x] I02 iOS data layer
- [x] I03 iOS HealthKit sync
- [x] I04 iOS onboarding flow
- [x] I05 iOS Today and Train
- [x] I06 iOS Fuel screens
- [x] I07 iOS Shop screens
- [x] I08 iOS Coach chat
- [x] I09 iOS Settings screens
- [x] I10 iOS release readiness

### Hosting

- [x] H01 NAS deploy workflow (the server on the owner's Synology NAS, gated by `NAS_DEPLOY`)
- [x] H02 Point apps at the NAS server (`https://fuelstride.marcusball.nz` in release builds)

### Release
- [x] R01 Docs and privacy pack
- [x] R02 Release 0.1.0

Found during the build:

- [x] F01 Fix ZoneBar zero zone crash (the zone bar crashed when a zone had zero seconds)
- [x] F02 Fix flaky app shell screenshot (the shell test rendered a live load)
- [x] F03 Android glass app shell (the shell still used the stock navigation bar; A10 waits for it)
- [x] F04 Fix iOS double token refresh (concurrent requests could refresh the session twice; I10 waits for it)
- [x] F05 Accept all coach proposals (the journey test found that a coach meal swap or grocery change could be offered but not accepted)

Design pass, version 2 of the design language ("Two energies", `docs/DESIGN_LANGUAGE.md`, D-24).
Android release readiness and Release 0.1.0 wait for all of it:

- [x] P01 Design tokens v2 (schemes, fields, type, shape, motion, data and aisle colours, glyphs)
- [x] P02 Android design system v2 (after P01 and F03)
- [x] P03 iOS design system v2 and rendered images (after P01)
- [x] P04 Android bold Today and shell (after P02)
- [x] P05 Android bold Train (after P02)
- [x] P06 Android bold Fuel (after P02)
- [x] P07 Android bold Shop (after P02)
- [x] P08 Android bold Coach and rest (after P02)
- [x] P09 iOS bold Today and shell (after P03)
- [x] P10 iOS bold Train (after P03)
- [x] P11 iOS bold Fuel (after P03)
- [x] P12 iOS bold Shop (after P03)
- [x] P13 iOS bold Coach and rest (after P03)

Gemini and personal AI keys (the owner mostly uses Gemini; neither Google nor Anthropic lets an app
use a person's subscription by signing in, so each person can give the app their own key). Android
release readiness and Release 0.1.0 wait for the screens:

- [x] G01 Gemini with personal AI keys (second provider behind `AiClient`, `/v1/settings/ai`)
- [x] G02 Android AI key screen (after G01 and P02)
- [x] G03 iOS AI key screen (after G01 and P03)

After Release 0.1.0:

- [x] N01 iPhone on-device coach (the coach's fallback when no AI is connected; iPhone only, read-only)
- [x] L01 Fix iOS Shop leftovers (three minor review findings left by P12: tab colour, wrapped row price gap, offline notice)
- [x] L02 One top banner on iOS (`Screen` and `HeroScreen` become one; no image may change)
- [x] Google sign-in on the server (allowed list, `/v1/auth/google/*` and `GET /v1/auth/methods`, D-38)
- [x] Google sign-in on Android (browser sheet flow and button, offered when the server has it on)
- [x] Google sign-in on iPhone (browser sheet flow and button, D-40)
- [x] Fix connecting apps on iPhone (follow the server's connection redirect)
- [x] Privacy and terms pages on the server (`/privacy`, `/terms`, D-41)
- [x] Garmin key on the server (the person's own Personal API key, D-42)
- [x] Garmin key screen on iPhone (D-43)
- [x] Import Apple Health export (iPhone, D-44)
- [x] Refuel card after a workout, on both apps, the coach and MCP (D-52)
- [x] Weekly review, on both apps, the coach and MCP (D-53)
- [x] Fitness, fatigue, weight, sleep and HRV trends on both apps (D-54)
- [x] Move a planned session to another day, on both apps (D-55)

## Screen specifications

Both apps build these screens with the same content, order and copy. Every screen has loading,
empty, error and offline states.

**Onboarding.** Welcome (what Fuelstride does, in three short points) → Sign in (email, then a
6-digit code) → About you (birth year, sex, height, weight; all optional, with why each helps) →
Goal (kind, title, sport, target date, days per week, minutes per day) → Connect sources (the
health store permission with a plain rationale first; cloud providers from `GET /v1/connections`,
showing only those available; file import) → AI consent (what is sent, to whom, a toggle per
source, and a clear "not now" that leaves AI features off) → AI key (optional and skippable: connect
a free Gemini key from Google AI Studio or a Claude key from the Claude Console) → first sync with
progress → offer to generate the first plan.

**Today.** Date; readiness (score, the drivers behind it: sleep, HRV, resting heart rate, recent
load; or "not enough data yet" with what is missing); the day's statement; today's workout (the
planned session with done and skip, or the completed workout matched to it); fuel (today's energy
target and next meal); shop (items left and estimated total); a ticket when proposals are waiting;
sync status with last sync time. Macro targets and the full meal list are in Fuel. Layout: design
language §9.1.

**Train.** Week strip and plan calendar; planned workout detail (purpose, intensity, steps);
history of completed workouts merged across sources, each with its source attribution; workout
detail (duration, distance, heart rate, power, zone bar); trends (load, fitness and fatigue chart;
weekly volume); generate or regenerate plan (goal summary → progress → review the proposal week by
week with its rationale → accept or reject).

**Fuel.** Day selector; targets (energy, protein, carbohydrate, fat, fibre, fluid, and why today is
a rest, easy, hard or long day); the day's meals as recipe cards; recipe detail (ingredients
scaled by servings, steps, nutrition per serving); swap a meal; generate the week (preferences
summary, edited in the meal preferences editor, and this week or next → progress → review proposal →
accept); add the week to a grocery list.

**Meal preferences.** One editor, opened from generate the week and from Settings › Account: dietary
pattern, allergies, dislikes, cooking skill, weeknight limit and household size, saved together with
`PATCH /v1/me`. Untouched starting values are flagged to check, allergies first, and every place that
shows allergies says to check ingredients and labels. A week is never generated from preferences
that could not be checked with the server. (iPhone; Android does not have the editor yet.)

**Shop.** Current list grouped by aisle with tick-off that works offline; estimated total with its
basis and age ("from your prices, 12/12/2026" or "national average estimate"); retailer picker and
"search at <retailer>" per item (deep link), share and copy the list; pantry (add, edit, remove,
and "already have it" from a list item); price book (add a price by hand; scan a receipt → review
the lines read from it → save).

**Coach.** One conversation with history; streamed replies; a chip while the coach reads data
("Looking at your last 4 weeks"); proposal cards inline with accept and reject; a clear state when
AI is off (no consent, or not configured on the server) with how to turn it on; a standing note
that the coach is not medical advice.

**Settings.** Account (email, edit profile, meal preferences, sign out, delete account with confirmation);
Connections (health store status, last sync, sync now; cloud providers connect and disconnect
through the system browser with the `fuelstride://connections/callback` deep link; file import;
each source's policy note, for example Strava "shown to you only, never used by AI, kept 7 days");
AI (which key is in use, connect a Gemini or Claude key in three steps, remove a personal key);
Privacy and data (AI consent per source, export my data, delete my data); Agents (personal access
tokens: create with scopes, shown once, revoke; the MCP endpoint and how to connect an agent);
Appearance (system, light or dark; seed colour, and dynamic colour on Android 12+; kJ or kcal);
About (version, licences, attributions, disclaimer).

## Tasks

### T01 · Server workspace scaffold
After: none
Scope: root config, `apps/api`, `packages/*` skeletons, `.github/workflows/server.yml`

- npm workspaces at the root: `apps/api`, `packages/core`, `packages/connectors`, `packages/ai`,
  `design`. Node 22 (`.nvmrc`, `engines`), ES modules, TypeScript ~6.0 with a shared
  `tsconfig.base.json` (`strict`, `noUncheckedIndexedAccess`), project references.
- ESLint 10 flat config with typescript-eslint (strict, type-checked), the import boundaries from
  `docs/ARCHITECTURE.md` §2, and Prettier. Vitest 5 in each workspace with coverage.
- Each package builds to `dist/` with type declarations and has one real, tested export so the
  pipeline is proven (for example `core` exports `SOURCE_IDS`).
- `apps/api`: Hono on `@hono/node-server` with `GET /healthz` returning `{ status: 'ok' }`, config
  parsed by Zod, pino logging, and a test that calls the route in-process.
- Root scripts: `build`, `lint`, `format`, `format:check`, `typecheck`, `test`, `verify` (all of
  them in order), plus `contracts` and `tokens` as stubs that later tasks fill in.
- `.github/workflows/server.yml`: on every push to any branch that touches server paths (and on
  `workflow_dispatch`), run `npm ci` and `npm run verify` on Node 22 with npm caching. Use the
  `push` trigger only, so a task branch is checked as soon as it is pushed and a pull request does
  not run it twice.
- `.editorconfig`, and `.env.example` for the API.

Done when: `npm ci && npm run verify` passes from a clean clone and the workflow is green.

### T02 · Android app scaffold
After: none
Scope: `android/`, `.github/workflows/android.yml`

- Gradle (Kotlin DSL, version catalog in `gradle/libs.versions.toml`) with modules `:app`, `:core`
  and `:design`. Current stable Kotlin, AGP, Compose BOM and Material 3. Application id
  `nz.fuelstride.app`, minSdk 28, compile and target SDK 36. If the chosen AGP needs a newer JDK
  than `~/opt/jdk-17*`, install a Temurin JDK under `~/opt` and record it in `AGENTS.md`.
- Single-activity Compose app, edge to edge, with a `NavHost` and a Material 3 navigation bar for
  the five tabs (Today, Train, Fuel, Shop, Coach), plus `onboarding` and `settings` graphs. Each
  destination lives in its own file under `app/src/main/kotlin/.../feature/<name>/` and exposes one
  `fun NavGraphBuilder.<name>Graph(...)`, so later feature tasks only touch their own package. Until
  a feature lands, its screen shows the design system's `EmptyState` with the feature name.
- A small manual DI container (`AppContainer`) created in `Application`; no DI framework.
- `:design` has a minimal Material 3 theme using dynamic colour on Android 12+ and a fixed fallback
  scheme (A01 replaces it). `:core` has one tested function so the module is real.
- Quality: Kotlin warnings as errors, explicit API mode in `:core` and `:design`, detekt and ktlint
  wired into `check`, Android lint with `abortOnError`. Tests: JUnit, Robolectric, and one
  Roborazzi screenshot test of the app shell in light and dark.
- Build config field `API_BASE_URL` from a Gradle property (`fuelstride.apiUrl`), defaulting to
  `http://10.0.2.2:8787` for debug.
- `.github/workflows/android.yml`: on every push to any branch touching `android/**` (and on
  `workflow_dispatch`; `push` trigger only), set up JDK and the Android SDK on `ubuntu-latest`, run
  `./gradlew check assembleDebug` with Gradle caching, and upload screenshots and reports as
  artifacts.

Done when: `./gradlew check assembleDebug` passes locally and in the workflow, and the screenshot
shows the five-tab shell.

### T03 · iOS app scaffold
After: none
Scope: `ios/`, `.github/workflows/ios.yml`

- `ios/FuelstrideKit`: a Swift package (Swift 6 language mode, complete concurrency checking) with
  library targets `FuelstrideKit` (models, API, sync; added by later tasks) and `FuelstrideDesign`
  (tokens), using Foundation only so it builds on Linux. One tested function per target. Pin the
  toolchain in `ios/.swift-version` and prove `swift test` passes in the matching `swift` Docker
  image.
- `ios/project.yml` for XcodeGen: app target `Fuelstride` (bundle id `nz.fuelstride.app`, iOS 17
  minimum, iPhone and iPad), a unit test target, the local package as a dependency, HealthKit
  capability and entitlements, the HealthKit usage strings, the `fuelstride` URL scheme, and
  warnings as errors. No `.xcodeproj` is committed.
- SwiftUI app with a `TabView` for the five tabs (Today, Train, Fuel, Shop, Coach) using SF
  Symbols, plus onboarding and settings entry points. Each feature has its own folder under
  `ios/Fuelstride/Features/<Name>/` with one root view, so later tasks only touch their own folder.
  Until a feature lands, its root view shows an empty state with the feature name.
- A small `AppEnvironment` object for dependency injection, and `API_BASE_URL` from an xcconfig.
- SwiftLint with a strict config (no force unwraps, no `try!`).
- `.github/workflows/ios.yml`: on every push to any branch touching `ios/**` (and on
  `workflow_dispatch`; `push` trigger only, so pushing a task branch is enough to test it), on a
  GitHub-hosted macOS runner with an Xcode that has the iOS 26 SDK:
  install XcodeGen and SwiftLint, lint, `swift test` the package, generate the project, and
  `xcodebuild test` on an available iPhone simulator with code signing off. Find the right runner
  label and Xcode path from GitHub's runner-images documentation; do not assume.

Done when: the package tests pass in Docker here and the workflow is green on your branch.

### T04 · Core domain schemas
After: T01
Scope: `packages/core/src/schemas`, `packages/core/src/policy`, `packages/core/src/units`

- Every entity in `docs/ARCHITECTURE.md` §3 as a Zod 4 schema with an inferred type, grouped by
  area (`identity`, `health`, `training`, `nutrition`, `grocery`, `proposals`), with the enums
  exported as `as const` arrays too. Shared primitives: `Uuid`, `IsoDateTime`, `LocalDate`, `Cents`.
- `policy/sources.ts`: `SourcePolicy` and the table from §5, with `policyFor(source)` and
  `canUseForAi(source, consent)` / `canServeExternalAgents(source)`.
- `units/`: conversions (kJ and kcal, km and miles, kg and lb, pace and speed) and formatting
  helpers for `en-NZ` (dates `dd/mm/yyyy`, durations, distances, money from cents).
- `errors.ts`: the `ErrorCode` enum and the error body schema from §4.
- An `examples/` module with one valid example object per schema, used by tests here and by the
  fixtures in T05.

Done when: every schema has tests for a valid example and for its important rejections, the policy
table is tested row by row, and coverage for the package is at least 90% of lines.

### T05 · API contracts and fixtures
After: T04
Scope: `packages/core/src/api`, `contracts/`, root `contracts` script, server workflow

- For every route in `docs/ARCHITECTURE.md` §4: request (params, query, body) and response Zod
  schemas, collected in a typed route table (`method`, `path`, `auth`, schemas, error codes).
  Cursor pagination (`{ items, nextCursor }`) for lists. The SSE events of the coach stream are a
  discriminated union (`text_delta`, `tool_activity`, `proposal`, `done`, `error`).
- `npm run contracts` generates `contracts/openapi.json` (OpenAPI 3.1 built from the route table
  with Zod's JSON Schema output) and `contracts/fixtures/<route-name>.<request|response>.json`
  golden payloads built from the examples, plus `contracts/fixtures/index.json` listing each file
  with the schema it belongs to.
- A test validates every fixture against its schema. `npm run verify` fails if the committed
  contracts differ from freshly generated ones.
- `contracts/README.md` explains how the apps use the fixtures.

Done when: the contracts are committed, `npm run verify` passes, and changing a schema without
regenerating makes it fail.

### T06 · Design token generator
After: T01, T02, T03
Scope: `design/`, generated files under `android/design` and `ios/FuelstrideKit/Sources/FuelstrideDesign`

- `design/tokens.ts` is the single source: seeds (brand `#1F8A70`, ember `#FF8A3D`, and four more
  the user can choose), shape radii, spacing, the type scale, motion springs, and the data colour
  sets (heart-rate zones, sleep stages, macros) from `docs/DESIGN_LANGUAGE.md`.
- `npm run tokens` uses `@material/material-color-utilities` to build light and dark Material 3
  schemes for every seed (all roles in the design language) and writes `GeneratedTokens.kt` for
  `android/design` and `GeneratedTokens.swift` for `FuelstrideDesign`, each with a
  "generated, do not edit" header. Output is deterministic.
- Tests: contrast for every text-on-surface role pair (4.5:1) and graphic pair (3:1) in every
  scheme; generated files are up to date (wired into `npm run verify`).
- Both generated files compile: the Android module builds, and `swift test` passes with a test
  that reads a token.

Done when: `npm run verify` and the Android and Kit checks pass with the generated files committed.

### T07 · API foundation
After: T05
Scope: `apps/api`

- Config by Zod (`DATABASE_URL`, `JWT_SECRET`, `TOKEN_ENCRYPTION_KEY`, optional
  `ANTHROPIC_API_KEY`, email and provider keys). A missing optional key turns that feature off with
  one startup warning.
- Drizzle schema and committed migrations for users, profiles, goals, consents, OTP codes, refresh
  tokens and jobs. A test harness that runs the app against PGlite with migrations applied.
- Middleware: request id, pino logging without personal data, the error shape from §4, body size
  limit, strict CORS, security headers, per-IP and per-user rate limits, and an auth guard that
  puts the user on the context.
- A route helper that takes a contract from `@fuelstride/core`, validates params, query and body,
  and validates the response in tests.
- Routes: auth (email OTP: 6 digits, 10-minute expiry, 5 attempts, hashed at rest; 15-minute HS256
  access JWT; rotating opaque refresh token stored hashed, reuse revokes the family; logout),
  `me`, consent, goals. An `EmailSender` port with a logging implementation and one for an HTTP
  email API chosen by env.
- Job runner: a `jobs` table claimed with `FOR UPDATE SKIP LOCKED`, typed handlers, retries with
  backoff, `GET /v1/jobs/:id`.
- `GET /readyz` (database reachable), `GET /v1/openapi.json` (serves the generated contract),
  graceful shutdown.

Done when: every route has integration tests for success, validation failure, auth failure and
rate limiting, and token rotation and reuse detection are tested.

### T08 · Training analytics engine
After: T04
Scope: `packages/core/src/training`

Pure functions, no I/O, deterministic, documented with the formula and its source:

- Heart-rate zones from max and resting heart rate; time-in-zone helpers.
- Session load: heart-rate based (TRIMP) when heart rate exists, power based when power and a
  threshold exist, and an RPE × duration fallback.
- Daily load series, acute (7-day) and chronic (42-day) exponentially weighted load, form, and the
  acute-to-chronic ratio with a "ramping too fast" flag.
- `dedupeWorkouts` with the rule and source priority in §3.2.
- `buildDailySummaries` from workouts, samples and sleep (per local day in the user's time zone).
- `readiness`: a 0–100 score from HRV against its 28-day baseline, resting heart rate against
  baseline, last night's sleep against need, and recent load, returning the score, each driver's
  contribution and a `insufficient_data` result when fewer than 7 days exist.
- `validateTrainingPlan(plan, goal, history)`: weekly load ramp no more than 10% (15% from a low
  base), at least one rest day a week, respects availability, no hard sessions back to back, a
  taper before an event. Returns a list of typed violations.

Done when: each function has table-driven tests including edge cases (empty history, missing heart
rate, time-zone boundaries), and package coverage stays at least 90%.

### T09 · Nutrition engine
After: T04
Scope: `packages/core/src/nutrition`

Pure functions with sources cited in comments (Nutrient Reference Values for Australia and New
Zealand; sports nutrition consensus ranges):

- Resting energy (Mifflin-St Jeor) and daily energy from resting energy, non-exercise activity
  and the day's planned or completed training.
- Day type (`rest`, `easy`, `hard`, `long`) from planned or completed workouts.
- `nutritionTargets(profile, goal, day)`: energy in kJ; protein, carbohydrate and fat in grams
  periodised by day type and goal (weight change limited to a safe weekly rate, with an energy
  floor); fibre and fluid.
- `recipeNutrition(recipe, foods)` per serving, and `scaleRecipe`.
- `validateMealPlan(plan, targets, prefs)`: daily energy within 10% of target, protein within
  range, no allergens or excluded foods, dietary pattern respected, weeknight time limit, not the
  same dinner twice in a week. Returns typed violations.
- A `FoodComposition` type and loader for the New Zealand FOODfiles format (the data file itself
  is not committed; tests use a small invented sample in the same format). Document the licence
  terms (unaltered, attributed) in the module README.

Done when: table-driven tests cover each function, including the safety floors, and coverage stays
at least 90%.

### T10 · Grocery engine
After: T04
Scope: `packages/core/src/grocery`

Pure functions:

- `buildGroceryList(mealPlan, recipes, pantry)`: sum ingredients across the week, normalise units
  (g, ml, each, with spoon and cup conversions), subtract the pantry, round up to sensible buying
  quantities, group and sort by aisle, and record which recipes each item comes from.
- Unit pricing per the NZ rules (per kg or 100 g, per L or 100 ml, each), multi-buy and member
  price handling, and "best price for the quantity needed".
- `estimateItem` and `estimateList(list, observations, averages, options)`: priority own price
  book, then feed, then national average; each estimate carries its basis, retailer and age; a
  per-retailer total with how many items are estimates or have no price.
- `retailers.ts`: the `Retailer` table with display name, whether it has member pricing, and the
  search deep link template for each (`docs/research/nz-grocery-data.md` §4), with a function that
  builds a safely encoded link for an item.
- A `PriceFeed` interface for a licensed feed (no implementation).
- Name matching between an ingredient and a price observation (normalised tokens, brand and size
  ignored where sensible) with a confidence value.

Done when: table-driven tests cover unit conversion, pantry subtraction, each price rule, estimate
priority and link encoding; coverage stays at least 90%.

### T11 · Provider adapter framework
After: T04
Scope: `packages/connectors`

- `ProviderAdapter` interface: `id`, `displayName`, `authorizeUrl`, `exchangeCode`,
  `refreshTokens`, `revoke`, `fetchSince(tokens, cursor)` returning normalised `Workout`,
  `MetricSample` and `SleepSession` records plus the next cursor, and `verifyWebhook` /
  `parseWebhook` where the provider has webhooks.
- Shared pieces: OAuth 2 helpers (PKCE, state), a fetch-based HTTP client with timeouts, retry on
  429 and 5xx honouring `Retry-After`, typed errors (`auth_expired`, `rate_limited`,
  `provider_down`), HMAC verification helpers, and a fixture harness that replays recorded
  responses.
- The **Oura** adapter (API v2) as the reference implementation: sleep, daily readiness, daily
  activity, heart rate, workouts, VO2 max; single-use refresh tokens handled. See
  `docs/research/fitness-provider-apis.md`.
- A registry that lists adapters with their `SourcePolicy` and whether their env keys are set.

Done when: the Oura adapter maps invented fixture responses to valid core records (schema-checked
in tests), token refresh and each error path are tested, and no test touches the network.

### T12 · WHOOP and Polar adapters
After: T11
Scope: `packages/connectors/src/whoop`, `packages/connectors/src/polar`

Adapters following the Oura reference. WHOOP v2: recovery (HRV rMSSD, resting heart rate, SpO2,
skin temperature), cycles and strain, sleep stages, workouts; rotating refresh tokens; signed
webhooks; the 8-character `state` rule. Polar AccessLink v3: user registration call, exercises,
sleep, nightly recharge, daily activity, cardio load; long-lived token without refresh; signed
webhook. Map sports to the core `Sport` enum with an explicit table and an `other` fallback.

Done when: fixtures map to valid core records, webhook signatures are verified in tests (good and
bad), and both adapters appear in the registry.

### T13 · Withings and Google Health
After: T11
Scope: `packages/connectors/src/withings`, `packages/connectors/src/googleHealth`

Withings: weight, fat percentage and mass, muscle, bone (value × 10^unit), activity and sleep
summaries, the `action=requesttoken` exchange, rotating refresh tokens, notification subscriptions.
Google Health API (the Fitbit replacement): exercise, steps, sleep, heart rate, resting heart
rate, HRV, weight, body fat, VO2 max through `dataPoints` list and reconcile; Google OAuth with
PKCE; marked `operator_opt_in`. Look up the current endpoint shapes before writing.

Done when: fixtures map to valid core records, token handling is tested, and both adapters appear
in the registry.

### T14 · Garmin and Strava adapters
After: T11
Scope: `packages/connectors/src/garmin`, `packages/connectors/src/strava`

Both ship behind `operator_opt_in` and their source policy.

- Garmin Connect Developer Program: OAuth 2 with PKCE, push webhooks for the Health API (dailies,
  sleeps, HRV, stress and Body Battery, body composition, user metrics) and Activity API
  (summaries). Exact paths are behind Garmin's portal: isolate them in one `endpoints.ts` with a
  comment that the operator confirms them on approval, and keep everything else testable against
  invented payloads. Attribution text is returned with every record.
- Strava: OAuth 2 (server-side exchange, rotating refresh tokens, `/oauth/revoke`), activities
  list and detail, the single webhook subscription with the `hub.challenge` handshake, rate-limit
  headers. The adapter's metadata states the policy: display only, no AI, no external agents,
  7-day retention.

Done when: fixtures map to valid core records, webhook handshakes and verification are tested, and
a test asserts the Strava policy values.

Added later: the Garmin Connect Personal API (`packages/connectors/src/garmin/personal`), a key
per person, pulled on a schedule by the server (ARCHITECTURE §5.1). The iPhone key screen is a
separate task.

### T15 · Workout file import
After: T04
Scope: `packages/connectors/src/files`

Parse FIT (with Garmin's official FIT SDK for JavaScript), GPX and TCX into core `Workout` records
(sport, times, distance, elevation gain, heart rate average and max, power, cadence, time in zone
when zones are supplied) with `source: 'file_import'` and a stable `sourceRecordId` derived from
the file's content hash. Reject files over 25 MB, malformed files and unsupported types with typed
errors. Never trust file names.

Done when: small invented sample files of each type parse to schema-valid workouts, and malformed
and oversized inputs are rejected in tests.

### T16 · AI plan generators
After: T08, T09, T10
Scope: `packages/ai`

Follow `docs/ARCHITECTURE.md` §6 exactly. Use `@anthropic-ai/sdk`; read its current documentation
for `client.messages.parse`, `zodOutputFormat` and streaming before writing.

- `createAiClient(config)` wrapping the SDK client; model from config (default
  `claude-opus-5-5`), effort set explicitly through `output_config.effort`, no `temperature`,
  `budget_tokens` or forced `tool_choice`.
- `generateTrainingPlan(input)`, `generateMealPlan(input)` and `readReceipt(image)`: each a single
  structured-output call with a Zod output schema, a stable system prompt (kept in its own file,
  with the guardrails from §6), and the user's context as the user message. Stream long outputs
  and take the final message.
- Guardrail loop: run the core validator; on violations, send them back once for a repair; if it
  still fails, return a typed failure with the violations.
- Handle `stop_reason` (`refusal`, `max_tokens`) before reading content, and map SDK error classes
  to core `ErrorCode`s. No hand-written retry loop.
- `testing/`: a fake client that returns scripted responses, used by all tests here and by the API.
- Input builders that take only policy-filtered data (a `CoachDataPort`), and never include email,
  name or exact birth date.

Done when: tests cover a valid generation, a repaired generation, a failed repair, a refusal, a
truncated response and an API error for each generator, with no network access.

### T17 · AI coach agent
After: T16
Scope: `packages/ai/src/coach`

- The coach as a streaming agent on `client.beta.messages.toolRunner` with `betaZodTool` tools:
  the read tools and the proposal tools listed in §6, each implemented against `CoachDataPort`.
  A `max_iterations` limit. Tool results are compact, pre-aggregated JSON (weekly summaries rather
  than raw samples).
- A stable system prompt and tool order so the prefix caches; prompt caching on the system prompt;
  volatile context only in messages. Today's date goes in the user turn, not the system prompt.
- An async iterator of typed events matching the SSE union from T05 (`text_delta`,
  `tool_activity` with a human label, `proposal`, `done`, `error`).
- Conversation state is passed in and returned (full message content blocks preserved), never held
  in memory between requests.
- Safety behaviour in the prompt and tested with the fake client: not medical advice; injury,
  illness, disordered eating and under-18 questions are redirected; no extreme deficits; explains
  its reasoning.

Done when: tests drive the coach with the fake client through a plain answer, a multi-tool turn, a
proposal, a tool error and a refusal, and assert the event sequence.

### T18 · Ingest and data routes
After: T07, T08, T15
Scope: `apps/api/src/data`, `apps/api/src/routes/{ingest,workouts,daily,insights,imports}`

- Tables and migrations for workouts, metric samples and sleep sessions with the unique key
  `(user_id, source, source_record_id)`, and indexes for time-range reads.
- `POST /v1/ingest/batch`: idempotent upsert of up to 500 records, honouring deletions, with an
  idempotency key. `POST /v1/imports/file` using the file parsers.
- `GET /v1/workouts` (deduped across sources, cursor paginated, filters), `GET /v1/workouts/:id`,
  `GET /v1/daily`, `GET /v1/insights/training` (load series, fitness, fatigue, form, readiness),
  all computed with the core engine in the user's time zone.
- `data/policy.ts`: `selectForDisplay`, `selectForAi` and `selectForExternalAgents`, applying the
  source policy and the user's consent. A daily job purges Strava-sourced rows older than 7 days.

Done when: integration tests cover upsert idempotency, dedupe, time-zone day boundaries, the
purge job, and prove that Strava rows never come out of `selectForAi` or
`selectForExternalAgents`, and that nothing does without consent.

### T19 · Provider connections API
After: T12, T13, T14, T18
Scope: `apps/api/src/routes/{connections,webhooks}`, `apps/api/src/jobs/sync`

- `connections` table with tokens encrypted by AES-256-GCM (`TOKEN_ENCRYPTION_KEY`, key id stored
  for rotation). `GET /v1/connections` lists every source with availability, status, last sync and
  its policy note.
- `POST /v1/connections/:provider/start` (state and PKCE verifier stored server-side, returns the
  authorise URL), `GET /v1/connections/:provider/callback` (exchanges the code, then redirects to
  `fuelstride://connections/callback?provider=…&status=…`), `DELETE` (revokes at the provider and
  deletes that source's data).
- `POST /v1/webhooks/:provider`: verify, answer fast, enqueue a sync job. Sync jobs call
  `fetchSince`, upsert through the ingest layer, refresh tokens with a per-connection lock, back
  off on rate limits, and mark a connection `needs_reauth` when refresh fails.

Done when: integration tests run the full connect, sync, webhook and disconnect flow against a
fake adapter, cover bad state, bad signature and expired tokens, and show tokens are never logged
or returned.

### T20 · Training plan API
After: T16, T18
Scope: `apps/api/src/routes/{plans,proposals}`, `apps/api/src/jobs/plans`

- Tables for training plans, planned workouts and proposals. `POST /v1/plans/generate` enqueues a
  job that builds the input through `selectForAi`, calls `generateTrainingPlan`, and stores the
  result as a `Proposal`. It returns `503 feature_unavailable` without an AI key and
  `403 consent_required` without consent.
- `GET /v1/proposals`, accept and reject. Accepting a training plan archives the previous active
  plan in one transaction.
- `GET /v1/plans/active`, `GET /v1/plans/:id`, and `PATCH` for a planned workout (done, skipped,
  moved). Completed workouts from ingest are matched to planned ones (same day, same sport
  family).

Done when: integration tests cover generation with the fake AI client, validator failure, consent
and feature gating, accept and reject, and workout matching.

### T21 · Nutrition and meals API
After: T07, T09, T16
Scope: `apps/api/src/routes/{nutrition,mealPlans,recipes}`, `apps/api/src/jobs/meals`

- Tables for recipes, meal plans and a seed library of at least 40 original recipes suited to NZ
  supermarkets and seasons (stored as data with a seed script; each with ingredients in grams,
  steps, tags and nutrition computed by the core engine).
- `GET /v1/nutrition/targets` from the core engine and the active training plan.
- `POST /v1/meal-plans/generate` (job, proposal, same gating as plans), `GET
  /v1/meal-plans/current`, `PATCH /v1/meal-plans/:id/meals` to swap a meal for another recipe,
  `GET /v1/recipes`, `GET /v1/recipes/:id`.

Done when: integration tests cover targets on rest and hard days, generation with the fake AI
client, allergen rejection, swapping, and the seed recipes all pass schema and nutrition checks.

### T22 · Grocery and prices API
After: T07, T10, T16
Scope: `apps/api/src/routes/{grocery,pantry,prices,receipts,retailers}`

- Tables for grocery lists and items, pantry items, price observations and national average
  prices. A script that imports the Stats NZ food price averages from a CSV the operator downloads
  (document where; commit a small invented sample for tests, not the dataset).
- `POST /v1/grocery-lists` from a meal plan (core engine, minus pantry), list and item routes with
  per-item version numbers so offline tick-offs merge cleanly, `GET
  /v1/grocery-lists/:id/estimate` per retailer with basis and age, pantry CRUD, `POST /v1/prices`,
  `GET /v1/retailers` with deep link templates.
- `POST /v1/receipts`: accepts an image up to 8 MB, enqueues `readReceipt`, and returns the lines
  for the user to confirm before they are saved as price observations. Images are deleted after
  reading.

Done when: integration tests cover list building, concurrent item updates, estimates from each
basis, and the receipt flow with the fake AI client.

### T23 · Coach chat API
After: T17, T20, T21, T22
Scope: `apps/api/src/routes/coach`, `apps/api/src/ai`

- Tables for coach threads and messages (full content blocks stored). The API's implementation of
  `CoachDataPort` on top of `selectForAi` and the plan, meal and grocery stores; proposal tools
  write `Proposal` rows.
- `POST /v1/coach/threads/:id/messages` streams the coach's events as SSE with heartbeats, stops
  cleanly when the client disconnects, stores the turn when it completes, and enforces a per-user
  daily message limit. Thread list, get and create.
- Feature and consent gating as in T20.

Done when: integration tests cover a streamed turn with tool use and a proposal, disconnect
mid-stream, the limit, gating, and that a second user can never read a thread.

### T24 · MCP server and tokens
After: T18, T21, T22
Scope: `apps/api/src/routes/{accessTokens,mcp,export}`

- Personal access tokens: created with scopes, shown once, stored hashed, listable and revocable,
  with last-used time.
- `POST /mcp`: a stateless Streamable HTTP MCP server built with `@modelcontextprotocol/sdk`
  (read its current docs), authenticated by a personal access token, exposing read tools for
  training summary, workouts, recovery trend, active plan, nutrition targets, meal plan and
  grocery list. Every tool reads through `selectForExternalAgents` and checks the token's scopes.
- `GET /v1/me/export` (a JSON archive of everything the user's account holds) and `DELETE /v1/me`
  (erases the account and all data, and revokes provider connections).

Done when: tests drive the MCP endpoint with the SDK's client for each tool, prove scope and
policy enforcement (no Strava or Garmin data), and prove export completeness and full erasure.

### T25 · Server deploy and ops
After: T07
Scope: `Dockerfile`, `docker-compose.yml`, `docs/RUNBOOK.md`, `.github/workflows/server-image.yml`

- A multi-stage Dockerfile for the API (non-root, production dependencies only, health check) and
  a compose file with the API and Postgres, migrations applied on start, volumes and restart
  policy.
- A workflow that builds the image on `main` and pushes it to GitHub Container Registry.
- `docs/RUNBOOK.md`: environment variables, first deploy, migrations, backups and restore, key
  rotation (JWT and token encryption), turning providers on, logs, and what each `/readyz` failure
  means.

Done when: `docker compose up` brings up a healthy API on this machine and the runbook's first
deploy steps work as written.

### T26 · API authorisation audit
After: T19, T20, T21, T22, T23, T24
Scope: `apps/api` tests and fixes

A table-driven test that walks every route in the contract table and asserts: unauthenticated
requests are refused where auth is required; user B gets `404` for every resource owned by user A
(read, change and delete); oversized and malformed bodies are refused; rate limits apply. Fix
anything it finds. Add `SECURITY.md` with how to report a problem.

Done when: the audit test covers every route (it fails if a new route is not listed) and passes.

### T27 · API journey test
After: T26
Scope: `apps/api/test/journey`

One end-to-end test with the fake AI client and a fake provider: sign up, set a goal, give
consent, ingest four weeks of invented health data, connect a provider and sync, generate and
accept a training plan, generate and accept a meal plan, build a grocery list, scan a receipt,
estimate the list, chat with the coach and accept its proposal, read the data over MCP, export,
and delete the account. It asserts the state after each step.

Done when: the journey passes in `npm run verify`.

### A01 · Android design system
After: T02, T06
Scope: `android/design`

Build `docs/DESIGN_LANGUAGE.md` in Compose: the theme (dynamic colour on Android 12+, generated
seed schemes otherwise, user choice of seed and light or dark held in a `ThemeSettings`),
`GlassSurface` (Haze backdrop blur with a tint on Android 12+, opaque fallback below, opaque when
the system reduces transparency), every component in §8 of the design language, the shape, spacing,
type and motion tokens from the generated file, haptics helpers, and the symbol mapping. The
platform's Material 3 components are used and themed, not rebuilt. A gallery composable shows
every component.

Done when: Roborazzi screenshots of every component in light, dark and at 200% font scale are
committed and look right, each component has semantics for TalkBack, and `./gradlew check` passes.

### A02 · Android data layer
After: T02, T05
Scope: `android/core`

- Models for every payload in `contracts/fixtures` with kotlinx.serialization, and a test that
  decodes and re-encodes every fixture listed in `contracts/fixtures/index.json`.
- A Ktor API client covering every route in the contract, with a typed result (`Success`, the
  API's error codes, `Offline`), bearer auth with single-flight refresh, and SSE for the coach.
- Session: tokens in DataStore encrypted with an Android Keystore key; sign-in state as a
  `StateFlow`.
- Room: cached responses with fetch time, the outbox for offline writes, sync cursors.
  Repositories per area (account, training, nutrition, grocery, coach, connections) returning
  `Flow<Loadable<T>>` with stale-while-revalidate.
- Formatters for `en-NZ`: dates `dd/mm/yyyy`, durations, distance, kJ or kcal, money.
- Everything is registered in `AppContainer`.

Done when: unit tests with Ktor MockEngine and in-memory Room cover each repository's success,
error, offline and refresh paths, and `./gradlew check` passes.

### A03 · Android Health Connect sync
After: A02
Scope: `android/core/.../health`, `android/core/.../sync`, manifest

- Health Connect reader with the stable `connect-client`: availability check, the permission
  set (exercise, heart rate, resting heart rate, HRV, sleep, steps, VO2 max, weight, body fat,
  active and total energy, history and background read), the permissions rationale activity and
  manifest entries Google Play requires.
- Incremental reads with changes tokens (including deletions and token expiry), mapped to the core
  model with an explicit exercise-type table. Origin app is kept so the server can attribute data.
- The sync engine writes to the outbox and uploads batches of at most 500 with an idempotency key;
  WorkManager runs it periodically with network constraints and backoff; a foreground sync runs
  on app start.

Done when: mapping is unit-tested from invented Health Connect records for every type, the sync
engine is tested for retry, partial failure and token expiry with fakes, and `./gradlew check`
passes.

### A04 · Android onboarding flow
After: A01, A02
Scope: `android/app/.../feature/onboarding`

The onboarding flow from the screen specifications, with a ViewModel per step, input validation,
resumable progress, the Health Connect permission step (calling the reader's interface; it works
with a fake until A03 lands), and the AI consent step saving to `/v1/me/consent`.

Done when: ViewModel tests cover each step's states, Roborazzi screenshots cover each screen in
light and dark, and `./gradlew check` passes.

### A05 · Android Today and Train
After: A01, A02
Scope: `android/app/.../feature/today`, `android/app/.../feature/train`

The Today and Train screens from the screen specifications, including the plan generation flow
(job progress, proposal review, accept or reject) and charts drawn with Compose `Canvas` through
the design system's `TrendChart` and `ZoneBar` (each with a text summary for TalkBack).

Done when: ViewModel tests cover every state, screenshots cover each screen and state, and
`./gradlew check` passes.

### A06 · Android Fuel screens
After: A01, A02
Scope: `android/app/.../feature/fuel`

The Fuel screens from the screen specifications: targets, meals, recipe detail with serving
scaling, swap, week generation with proposal review, and adding the week to a grocery list.

Done when: ViewModel tests cover every state, screenshots cover each screen and state, and
`./gradlew check` passes.

### A07 · Android Shop screens
After: A01, A02
Scope: `android/app/.../feature/shop`

The Shop screens from the screen specifications: the list with offline tick-off through the
outbox, estimates with basis and age, retailer deep links opened in the browser, share and copy,
pantry, manual prices, and receipt scanning with the system camera or photo picker and a review
step.

Done when: ViewModel tests cover every state including offline edits and merge, screenshots cover
each screen and state, and `./gradlew check` passes.

### A08 · Android Coach chat
After: A01, A02
Scope: `android/app/.../feature/coach`

The Coach screen from the screen specifications: streaming over SSE with reconnect, tool activity
chips, inline proposal cards, the AI-off states, message history, and input that stays above the
keyboard and the glass navigation bar.

Done when: ViewModel tests cover streaming, errors mid-stream, proposals and gating; screenshots
cover each state; and `./gradlew check` passes.

### A09 · Android Settings screens
After: A01, A02, A03
Scope: `android/app/.../feature/settings`

The Settings screens from the screen specifications, including provider connect through Custom
Tabs with the `fuelstride://connections/callback` deep link, file import with the system picker,
export, account deletion, personal access tokens, and appearance settings applied live.

Done when: ViewModel tests cover every state, the deep link is tested, screenshots cover each
screen, and `./gradlew check` passes.

### A10 · Android release readiness
After: A03, A04, A05, A06, A07, A08, A09
Scope: `android/` build and resources, `docs/store/android`

- Remove every scaffold empty state that a feature replaced; walk each flow in Robolectric tests.
- Release build: R8 with tested keep rules, signing from environment variables, version from git
  tags, an adaptive app icon and themed icon, splash screen, predictive back, per-app language
  ready, no cleartext traffic in release.
- Accessibility pass (TalkBack labels, touch targets, 200% text) with fixes; large-screen layout
  check.
- The workflow also builds a release bundle on `main` with a throwaway key and uploads it.
- `docs/store/android`: listing text, the Health Connect declaration answers, the data safety form
  answers, and screenshots generated from Roborazzi.

Done when: `./gradlew check bundleRelease` passes in CI and the store folder is complete.

### I01 · iOS design system
After: T03, T06
Scope: `ios/Fuelstride/Design`, `ios/FuelstrideKit/Sources/FuelstrideDesign`

Build `docs/DESIGN_LANGUAGE.md` in SwiftUI: a `Scheme` environment value fed by the generated
tokens with the user's seed and appearance choice, `GlassSurface` (`glassEffect` inside a
`GlassEffectContainer` on iOS 26+, `.ultraThinMaterial` on iOS 17–18, opaque when Reduce
Transparency is on), every component in §8 of the design language using the system's controls
themed by role, shape, spacing, type (Dynamic Type) and motion tokens, sensory feedback helpers,
and the symbol mapping. A gallery view with previews shows every component.

Done when: token and scheme logic is unit-tested in the Kit, each component has accessibility
labels and a preview in light, dark and the largest text size, and the iOS workflow is green.

### I02 · iOS data layer
After: T03, T05
Scope: `ios/FuelstrideKit/Sources/FuelstrideKit`, stores in `ios/Fuelstride/Data`

- `Codable` models for every payload in `contracts/fixtures`, and a test that decodes and
  re-encodes every fixture listed in `contracts/fixtures/index.json` (the fixtures are added to
  the test target as resources).
- An API client on `URLSession` (with `FoundationNetworking` on Linux) covering every route, with
  typed results (`success`, the API's error codes, `offline`), bearer auth with single-flight
  refresh in an actor, and SSE for the coach as an `AsyncThrowingStream`.
- Protocols in the Kit for `TokenStore`, `CacheStore`, `OutboxStore` and `CursorStore`, with
  in-memory implementations for tests; Keychain and SwiftData implementations in the app target.
- Repositories per area returning cached data first and then fresh data, and formatters for
  `en-NZ` (dates `dd/mm/yyyy`, durations, distance, kJ or kcal, money).

Done when: `swift test` passes in Docker here with a stubbed `URLProtocol` or injected transport
covering success, error, offline and refresh paths, and the iOS workflow is green.

### I03 · iOS HealthKit sync
After: I02
Scope: `ios/Fuelstride/Health`, `ios/FuelstrideKit/Sources/FuelstrideKit/Sync`

- A `HealthSource` protocol and plain-Swift record types in the Kit, plus the mapping from those
  records to the core model (workout activity types table, units, HRV as SDNN) so it is tested on
  Linux.
- The HealthKit implementation in the app: authorisation for the read types (workouts, heart
  rate, resting heart rate, HRV, sleep analysis, steps, VO2 max, body mass, body fat, active and
  basal energy), anchored object queries with persisted anchors (including deletions), background
  delivery and a `BGAppRefreshTask`. Source app and device are kept for attribution.
- The sync engine in the Kit writes to the outbox and uploads batches of at most 500 with an
  idempotency key, with retry and backoff.

Done when: mapping and the sync engine are unit-tested in the Kit (retry, partial failure,
deletions), the app target builds with the HealthKit entitlement, and the iOS workflow is green.

### I04 · iOS onboarding flow
After: I01, I02
Scope: `ios/Fuelstride/Features/Onboarding`

The onboarding flow from the screen specifications, with an `@Observable` view model per step
(logic in the Kit where it has no UI dependency), validation, resumable progress, the HealthKit
permission step through the `HealthSource` protocol, and the AI consent step.

Done when: view-model tests cover each step's states, every screen has previews in light and
dark, and the iOS workflow is green.

### I05 · iOS Today and Train
After: I01, I02
Scope: `ios/Fuelstride/Features/Today`, `ios/Fuelstride/Features/Train`

The Today and Train screens from the screen specifications, including the plan generation flow
and charts with Swift Charts through the design system's `TrendChart` and `ZoneBar` (each with an
accessibility summary).

Done when: view-model tests cover every state, each screen has previews for each state, and the
iOS workflow is green.

### I06 · iOS Fuel screens
After: I01, I02
Scope: `ios/Fuelstride/Features/Fuel`

The Fuel screens from the screen specifications: targets, meals, recipe detail with serving
scaling, swap, week generation with proposal review, and adding the week to a grocery list.

Done when: view-model tests cover every state, each screen has previews for each state, and the
iOS workflow is green.

### I07 · iOS Shop screens
After: I01, I02
Scope: `ios/Fuelstride/Features/Shop`

The Shop screens from the screen specifications: the list with offline tick-off through the
outbox, estimates with basis and age, retailer deep links, the share sheet, pantry, manual prices,
and receipt scanning with the camera or photo picker and a review step.

Done when: view-model tests cover every state including offline edits and merge, each screen has
previews, and the iOS workflow is green.

### I08 · iOS Coach chat
After: I01, I02
Scope: `ios/Fuelstride/Features/Coach`

The Coach screen from the screen specifications: streaming with reconnect, tool activity chips,
inline proposal cards, the AI-off states, message history, and an input bar on glass above the
keyboard.

Done when: view-model tests cover streaming, errors mid-stream, proposals and gating; previews
cover each state; and the iOS workflow is green.

### I09 · iOS Settings screens
After: I01, I02, I03
Scope: `ios/Fuelstride/Features/Settings`

The Settings screens from the screen specifications, including provider connect through
`ASWebAuthenticationSession` with the `fuelstride://connections/callback` URL, file import with
the document picker, export through the share sheet, account deletion, personal access tokens, and
appearance settings applied live.

Done when: view-model tests cover every state, the callback URL handling is tested, each screen
has previews, and the iOS workflow is green.

### I10 · iOS release readiness
After: I03, I04, I05, I06, I07, I08, I09
Scope: `ios/` project and resources, `docs/store/ios`

- Remove every scaffold empty state that a feature replaced; UI tests walk each main flow against
  a stubbed API.
- A privacy manifest (`PrivacyInfo.xcprivacy`), accurate usage strings, the app icon (including
  the iOS 26 layered icon), launch screen, App Transport Security with no exceptions in release,
  version from git tags, and an unsigned archive build in the workflow on `main`.
- Accessibility pass (VoiceOver labels, Dynamic Type at the largest size, Reduce Motion, Reduce
  Transparency) with fixes; iPad layout check.
- `docs/store/ios`: listing text, App Privacy answers, HealthKit review notes, and screenshots
  captured in the workflow's UI tests.

Done when: the workflow builds the archive and runs the UI tests green, and the store folder is
complete.

### I11 · iOS Apple Health export import
After: I03, I04, I09
Scope: `ios/`, the sleep rule in `packages/core/src/training/summaries.ts`, `docs/`

- Read `export.zip` on the phone (D-44) and send it through `/v1/ingest/batch`; offer it in
  onboarding, Settings › Connections and the file import, and when HealthKit refuses the app.
- Count steps and energy from two devices once, on both the import and the HealthKit paths.

Done when: the Kit tests cover the reader and importer, a 500 MB export reads in flat memory, the
design review is approved and the full iOS job is green.

### R01 · Docs and privacy pack
After: T25, T26
Scope: `README.md`, `docs/`, `CONTRIBUTING.md`

- `README.md`: what Fuelstride is, screenshots when they exist, how to run each part, and the
  honest status of each integration.
- `docs/PRIVACY.md`: a privacy policy draft for NZ (Privacy Act 2020, Health Information Privacy
  Code) covering what is collected, the AI consent model, each source's policy, retention, export
  and deletion. `docs/TERMS.md`: terms draft with the health disclaimer.
- `docs/OWNER_CHECKLIST.md`: everything only the owner can do, in order, with links: Apple
  Developer and Play Console accounts, the health declarations, the Anthropic key, registering
  each provider app, the Garmin programme application, Google's restricted-scope review, an email
  provider, hosting, the privacy policy URL, and the required attributions.
- `CONTRIBUTING.md` and `docs/ATTRIBUTIONS.md` (FOODfiles, Stats NZ, provider brand rules).

Done when: a new contributor can run the server and the Android app from the README alone, and
every claim in the docs matches the code.

### R02 · Release 0.1.0
After: T27, A10, I10, R01
Scope: whole repo, release only

Run every check on `main` (`npm run verify`, the Android build and checks, and the iOS workflow),
fix what is red in a small pull request, tick every merged task in this file, write
`CHANGELOG.md`, tag `v0.1.0` and create the GitHub release with the Android debug APK and the
notes, including a plain list of what still needs the owner (from `docs/OWNER_CHECKLIST.md`).

Done when: `main` is green on all three workflows at the tagged commit and the release is
published.

### I11 · Garmin key screen on iPhone
After: T19, I10
Scope: `ios/`

Where the server offers Garmin with a personal key (`connectMethod: "api_key"`), Connect in
onboarding and Settings › Connections opens a key screen instead of the browser sign-in: steps and a
link to Garmin's key page, a masked field with paste, and the states for checking, a key not
accepted, Garmin unreachable, offline, connected (first sync, then last synced), an expired key,
replacing and disconnecting. The key goes only to the server and is never stored on the phone.

Done when: the view model is tested in the Kit, the key flow has a UI test, and every state is
rendered in dark, light and largest text.
