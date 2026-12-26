# Fuelstride architecture

Fuelstride is an iOS and Android app that gathers a person's training and health data from the
sources they already use, and gives it to AI agents that build and adjust a training plan, a meal
plan and a grocery list for a stated goal. Groceries are modelled for New Zealand supermarkets.

This document is the contract every task builds against. If code and this document disagree, fix
one of them in the same pull request. Research behind the decisions is in `docs/research/`, and the
decisions themselves are in `docs/DECISIONS.md`.

## 1. System overview

```
 Apple Health ──▶ ios/      (Swift, SwiftUI)  ─┐                  ┌─ Claude or Gemini (coach, plans, receipts)
                                               │  HTTPS /v1       │
 Health Connect ▶ android/  (Kotlin, Compose) ─┼───────────▶ ┌────┴─────────────┐  OAuth + webhooks
                                               │ ◀─────────  │     apps/api     │ ◀──────────────── Oura, WHOOP, Polar,
 FIT / GPX / TCX files ────────────────────────┘ SSE (coach) │ Hono + Postgres  │                   Withings, Google Health,
                                                             └────┬─────────────┘                   Garmin, Strava
                                                                  │ /mcp (per-user token)
                                                                  ▼
                                                         the user's own AI agents
```

- **The phone's health store is the primary source.** Apple Health and Health Connect already
  receive data from Garmin Connect, Strava, Oura, WHOOP, Polar, Withings, Suunto and COROS. Reading
  there needs no partner approval and is governed by the platform's terms, not each vendor's API
  terms.
- **Cloud connectors are optional enrichment** for data the health stores do not carry (HRV status,
  readiness, strain, Body Battery, full sleep staging). Each one is gated by a source policy (§5).
- **File import** (FIT, GPX, TCX) covers everything else, including bulk Garmin exports.
- **The API owns secrets and AI calls.** Provider client secrets and the operator AI keys never
  reach the phone. A personal AI key is typed in the phone once, stored encrypted by the API, and
  used only server-side.

## 2. Repository layout

Two fully native apps and a TypeScript server (decision D-01). The apps share no code with each
other or the server; they share a **contract** (`contracts/`) and **design tokens** (`design/`).

```
android/           Kotlin, Jetpack Compose, Material 3. Gradle (Kotlin DSL, version catalog).
  app/             Application, navigation, DI container, feature packages.
  core/            Models, API client, auth, local store, sync engine, Health Connect reader.
  design/          Theme and components (docs/DESIGN_LANGUAGE.md).
ios/               Swift 6, SwiftUI. XcodeGen (`project.yml`); no checked-in .xcodeproj.
  FuelstrideKit/   Swift package: models, API client, auth, sync engine, formatting, design tokens.
                   Pure Swift and Foundation, so it builds and tests on Linux as well as macOS.
  Fuelstride/      App target: SwiftUI screens, HealthKit reader, Keychain, SwiftData stores.
apps/api/          Hono 5 on Node 22. Drizzle 0.45 + Postgres. Vitest 5, PGlite in tests.
packages/
  core/            @fuelstride/core. Zod schemas, API contracts, pure domain logic. No I/O.
  connectors/      @fuelstride/connectors. Cloud provider adapters and file import. Server only.
  ai/              @fuelstride/ai. Claude and Gemini integration: coach, plan generators, receipt reader.
contracts/         Generated from core: `openapi.json` and `fixtures/*.json` (golden payloads).
design/            Token source and the generator that emits Kotlin and Swift.
docs/              Architecture, decisions, design language, plan, research, runbook, privacy.
.github/workflows/ server.yml, android.yml, ios.yml
```

Server dependency direction, enforced by ESLint `no-restricted-imports`:
`core` ← `connectors`, `ai` ← `api`. `core` imports only `zod`.

**The contract.** `npm run contracts` writes `contracts/openapi.json` (OpenAPI 3.1, from the Zod
schemas) and one golden JSON file per API payload into `contracts/fixtures/`. The server tests
validate every fixture against its schema. The Android and iOS test suites decode every fixture
into their own hand-written models and fail on an unknown or missing field. CI fails if the
generated files are stale. A change to an API shape therefore lands in core, the fixtures, and both
apps' models, or it does not pass.

Stack:

| Area | Choice |
| --- | --- |
| Android | Kotlin 2.x, Jetpack Compose with Material 3 (current stable BOM), Navigation Compose, ViewModel + StateFlow, Ktor client + kotlinx.serialization, Room, DataStore, WorkManager, Health Connect (`androidx.health.connect:connect-client`), Haze for backdrop blur. minSdk 28, target and compile SDK 36. Tests: JUnit, Turbine, Ktor MockEngine, Robolectric, Roborazzi screenshots. |
| iOS | Swift 6 (strict concurrency), SwiftUI, Observation, HealthKit, SwiftData, URLSession, BackgroundTasks. iOS 17 minimum; Liquid Glass on iOS 26+. Swift Testing. No third-party dependencies unless a task justifies one in `docs/DECISIONS.md`. |
| API | hono 5, @hono/node-server 2, drizzle-orm 0.45.4, drizzle-kit 0.31, pg 8, @electric-sql/pglite (tests), zod 4, pino |
| AI | @anthropic-ai/sdk 1.x, @google/genai 3.x, @modelcontextprotocol/sdk 1.x |
| Server tooling | Node 22, npm workspaces, typescript ~6.0, eslint 10 flat config with typescript-eslint, prettier, vitest 5 |

Library versions newer than a model's training data are normal here. Look the current stable
version up (Google Maven, Maven Central, npm, Apple documentation) instead of guessing.

## 3. Domain model

All schemas live in `packages/core/src/schemas/` as Zod schemas with inferred types. Conventions:

- IDs are UUID v7 strings. Timestamps are ISO 8601 UTC strings (`…Z`). A calendar day is a
  `LocalDate` string `YYYY-MM-DD` in the user's time zone.
- Stored units are SI and metric: metres, seconds, kilograms, kilojoules, watts, beats per minute,
  milliseconds (HRV), grams, millilitres. Money is integer NZ cents, GST inclusive.
- Display defaults: metric, kJ (kcal as an option), `dd/mm/yyyy`, time zone `Pacific/Auckland`,
  locale `en-NZ`.

### 3.1 Identity and intent

- `User { id, email, createdAt }`
- `Profile { userId, displayName?, birthYear?, sex?: 'female'|'male'|'unspecified', heightCm?, weightKg?, timeZone, locale, energyUnit: 'kJ'|'kcal', dietary: DietaryPrefs, householdSize, weeklyGroceryBudgetCents? }`
- `DietaryPrefs { pattern: 'omnivore'|'vegetarian'|'vegan'|'pescatarian', allergens: Allergen[], dislikes: string[], cookingSkill: 'basic'|'confident'|'advanced', maxWeeknightMinutes }`
- `Goal { id, userId, kind: 'event'|'weight'|'performance'|'general_fitness'|'strength', title, sport?, targetDate?, targetValue?, availability: { daysPerWeek, minutesPerDay: number[7] }, constraints: string[], status: 'active'|'achieved'|'archived' }`
- `Consent { userId, aiProcessing: boolean, aiSources: SourceId[], grantedAt }`. No health or
  training data reaches a model unless `aiProcessing` is true, and only from sources listed in
  `aiSources`. (A receipt photo you upload for reading is sent to the receipt generator without
  the health-data consent toggle; see `docs/PRIVACY.md`.)

### 3.2 Health and training data

- `SourceId`: `apple_health | health_connect | strava | garmin | oura | whoop | polar | withings | google_health | file_import | manual`
- `Sport`: `run | trail_run | ride | virtual_ride | swim | open_water_swim | walk | hike | row | strength | yoga | pilates | hiit | ski | paddle | team_sport | other`
- `Workout { id, userId, source, sourceRecordId, originApp?, originDevice?, sport, startTime, endTime, durationS, movingS?, distanceM?, elevationGainM?, energyKJ?, avgHr?, maxHr?, avgPowerW?, normPowerW?, avgCadence?, hrZoneSeconds?: number[5], rpe?: 1..10, load?, notes? }`
- `MetricType`: `steps | active_energy_kj | resting_energy_kj | resting_hr | heart_rate_bpm | hrv_rmssd_ms | hrv_sdnn_ms | vo2max | weight_kg | body_fat_pct | body_fat_mass_kg | muscle_mass_kg | bone_mass_kg | respiratory_rate | spo2_pct | readiness_score | recovery_score | strain_score | body_battery | sleep_score | skin_temp_delta_c`
- `MetricSample { id, userId, source, sourceRecordId, type: MetricType, value, startTime, endTime }`
- `SleepSession { id, userId, source, sourceRecordId, startTime, endTime, stagesS: { awake, light, deep, rem }?, efficiencyPct? }`
- `DailySummary { date, sleepS?, restingHr?, hrvMs?, steps?, activeEnergyKJ?, weightKg?, load, readiness?: Readiness }` is **derived**, never stored by clients.

Dedupe rule: `(userId, source, sourceRecordId)` is unique. The same workout from two sources is
merged for display and analytics by `packages/core/src/training/dedupe.ts`: same sport family, start
times within 120 s and durations within 10%. Priority when fields conflict: device-native cloud
source, then file import, then health store, then Strava. Daily summaries also count sleep sessions
that overlap in time once. The iPhone sends Apple Health steps and energy as hourly totals with one
source's count for any moment, so two devices are not added together; it can read them from
HealthKit or from a Health app export (D-44).

The same day or night can also arrive from two sources (Garmin Connect writes to Apple Health, for
one), so daily values are never added across sources: steps and active energy for a day are the
largest single source's total, and overlapping sleep sessions come from one source, chosen by the
same priority, with overlaps within that source counted once. Naps that do not overlap are kept.

### 3.3 Plans

- `TrainingPlan { id, userId, goalId, status: 'proposed'|'active'|'archived', startDate, weeks: PlanWeek[], rationale, generatedBy: { model, at } }`
- `PlanWeek { index, focus, plannedLoad, days: PlannedWorkout[] }`
- `PlannedWorkout { id, date, sport, title, purpose, durationMin, intensity: 'recovery'|'easy'|'steady'|'tempo'|'threshold'|'vo2'|'strength', steps: WorkoutStep[], status: 'planned'|'done'|'skipped'|'moved', completedWorkoutId? }`
- `NutritionTargets { date, dayType: 'rest'|'easy'|'hard'|'long', energyKJ, proteinG, carbsG, fatG, fibreG, fluidMl }`
- `RefuelGuidance { workoutId, sport, durationMin, effort: 'easy'|'moderate'|'hard', finishedAt, eatBy, amounts?: { carbsG, proteinG, fluidMl }, weightKnown, anotherSessionToday, nextMeal?: { slot, recipeId, title, servings, carbsG, proteinG }, nextMealCovers }`
- `WeeklyReview { weekStart, weekEnd, previousWeekStart?, nextWeekStart?, quiet, findings: ReviewFinding[1..4], suggestion?: { action: 'plan_meals'|'ask_coach', title, detail, weekStart, message? }, training, fitness?, readiness?, weight?, meals, groceries?, loadWeeks[≤6], readinessDays[≤7] }`, with `ReviewFinding { rule, area: 'training'|'recovery'|'food', title, detail, figure?: { value, unit, outOf? } }`. The first finding is the headline. `rule` is an open string, so a new rule never breaks an installed app
  is **derived** when read, never stored (D-52). No `amounts` means the next meal covers it. A
  meal's amounts count its servings.
- `Recipe { id, title, servings, timeMin, ingredients: Ingredient[], steps: string[], perServing: Nutrition, tags: string[], origin: 'ai'|'library'|'user' }`
- `Ingredient { name, quantity, unit: 'g'|'ml'|'each'|'tsp'|'tbsp'|'cup', grams, category: Aisle, foodId? }`
- `MealPlan { id, userId, weekStart, status: 'proposed'|'active'|'archived', days: { date, meals: { slot: 'breakfast'|'lunch'|'dinner'|'snack', recipeId, servings }[] }[] }`
- **Servings.** `Recipe.servings` is the number of portions the recipe as written makes, and
  `perServing` is one of them. A meal's `servings` is the number of portions **one person** eats,
  never the number of people fed: energy and protein are `perServing × meal.servings`. Only the
  grocery list, and a recipe opened from a planned meal, multiply by `Profile.householdSize`.
- `Proposal { id, userId, kind: 'training_plan'|'meal_plan'|'grocery_list'|'plan_adjustment', payload, summary, status: 'pending'|'accepted'|'rejected', createdBy: 'coach'|'generator' }`.
  **Agents never change a user's active plan directly.** They create proposals; the user accepts.
  Coach payloads (`PlanAdjustmentPayload`, `MealSwapPayload`, `GroceryChangePayload` in
  `packages/core/src/schemas/proposals.ts`) name the target and the change, and are the same strict
  schemas the coach tools validate against. Accepting applies the proposal in one transaction and
  returns `409 conflict` when its target is gone or has changed. Meals are checked against the
  person's allergies, dislikes and dietary pattern when proposed by the coach and again when
  accepted.

### 3.4 Groceries (New Zealand)

- `Retailer`: `woolworths_nz | new_world | paknsave | four_square | freshchoice | supervalue | the_warehouse | costco_nz | other`
- `Aisle`: `produce | bakery | meat_seafood | dairy_eggs | chilled | frozen | pantry | drinks | health | household | other`
- `GroceryList { id, userId, mealPlanId?, title, retailer?, items: GroceryItem[] }`
- `GroceryItem { id, name, quantity, unit, grams?, aisle, checked, fromRecipeIds: string[], estimate?: PriceEstimate }`
- `PantryItem { id, userId, name, quantity, unit, expiresOn? }`
- `PriceObservation { id, userId?, name, brand?, barcode?, retailer, storeName?, packSize, packUnit, priceCents, unitPriceCents, unitPriceBasis: 'kg'|'100g'|'l'|'100ml'|'each', memberPriceCents?, multiBuy?: { quantity, totalCents }, isSpecial, validFrom?, validTo?, observedAt, origin: 'receipt'|'manual'|'stats_nz'|'feed' }`
- `PriceEstimate { cents, basis: 'own_price'|'national_average'|'feed'|'none', observedAt?, retailer? }`

**Amounts.** A list built from a meal plan feeds the household:
`ingredient × meal.servings × householdSize ÷ recipe.servings`, less the pantry, rounded up to what
a person can measure (whole items; grams; 5 ml; half teaspoons or tablespoons for under 60 ml of
something a recipe spoons). A volume joins a weight of the same ingredient when its grams are known.
The list is not sized by packs: an estimate buys whole packs, or at least 50 g, 100 ml or one item
at a national average. Amounts are fixed when the list is made, so a later change of household size
leaves it, its ticks and its edits alone.

There is **no scraping**. NZ supermarkets offer no data access and sit behind bot protection
(`docs/research/nz-grocery-data.md`). Prices come from, in priority order: the user's own price book
(receipts they scan and prices they enter), a licensed feed if the operator configures one
(`PriceFeed` interface, off by default), then Stats NZ national average prices as a labelled
estimate. Hand-off to a retailer is a search deep link per item, plus share and copy. Every estimate
shows its basis and age. National averages match ingredient names only by the same normalised name
or a small explicit alias table, never by a loose partial overlap, so a wrong product's price is
never used.

## 4. API (`apps/api`)

REST over JSON under `/v1`. Request and response schemas for every route are exported from
`packages/core/src/api/`. The server validates with them; the apps follow them through
`contracts/` (§2).
Errors use one shape: `{ error: { code, message, details? } }` with codes from `ErrorCode` in core.

| Area | Routes |
| --- | --- |
| Auth | `GET /v1/auth/methods`, `POST /v1/auth/google/start`, `POST /v1/auth/google/complete`, `POST /v1/auth/otp/request`, `POST /v1/auth/otp/verify`, `POST /v1/auth/refresh`, `POST /v1/auth/logout`, and `GET /v1/auth/google/callback` (below) |
| Account | `GET/PATCH /v1/me`, `GET/PUT /v1/me/consent`, `GET /v1/me/export`, `DELETE /v1/me` |
| Goals | `GET/POST /v1/goals`, `GET /v1/goals/current`, `PATCH/DELETE /v1/goals/:id` |
| Ingest | `POST /v1/ingest/batch` (workouts, samples, sleep; idempotent upsert), `POST /v1/imports/file` |
| Data | `GET /v1/workouts`, `GET /v1/workouts/:id`, `GET /v1/daily?from&to`, `GET /v1/insights/training`, `GET /v1/insights/fitness?from&to`, `GET /v1/insights/weekly-review?weekStart` |
| Connections | `GET /v1/connections`, `POST /v1/connections/:provider/start`, `GET /v1/connections/:provider/callback`, `PUT /v1/connections/:provider/key`, `DELETE /v1/connections/:provider`, `POST /v1/webhooks/:provider` |
| Training | `POST /v1/plans/generate`, `GET /v1/plans/active`, `GET /v1/plans/:id`, `POST /v1/plans/:id/stop`, `GET /v1/plans/:id/workouts/:workoutId/move-options`, `PATCH /v1/plans/:id/workouts/:workoutId` |
| Nutrition | `GET /v1/nutrition/targets?from&to`, `GET /v1/nutrition/refuel`, `POST /v1/meal-plans/generate`, `GET /v1/meal-plans/current`, `GET /v1/meal-plans/next`, `PATCH /v1/meal-plans/:id/meals`, `GET /v1/recipes/:id`, `GET /v1/recipes` |
| Grocery | `GET/POST /v1/grocery-lists`, `GET/PATCH /v1/grocery-lists/:id`, `PATCH /v1/grocery-lists/:id/items/:itemId`, `GET /v1/grocery-lists/:id/estimate`, `GET/POST /v1/pantry`, `PATCH/DELETE /v1/pantry/:id`, `POST /v1/prices`, `POST /v1/receipts`, `GET /v1/retailers` |
| Coach | `GET/POST /v1/coach/threads`, `GET /v1/coach/threads/:id`, `POST /v1/coach/threads/:id/messages` (SSE), `GET /v1/proposals`, `POST /v1/proposals/:id/accept`, `POST /v1/proposals/:id/reject` |
| Agents | `GET/POST /v1/access-tokens`, `DELETE /v1/access-tokens/:id`, `POST /mcp` |
| AI settings | `GET/PUT/DELETE /v1/settings/ai` |
| System | `GET /healthz`, `GET /readyz`, `GET /v1/openapi.json`, `GET /v1/jobs/:id` |

- **Workout list**: `GET /v1/workouts` is newest start time first (equal start times by id,
  descending) and `nextCursor` continues with older workouts. A workout with no measured distance
  has no `distanceM`; a distance of 0 is never served.
- **The goal in use** is the active goal changed most recently. Targets, meal plans, the coach and
  MCP work from it, `GET /v1/goals/current` returns it and the apps show and edit it; an account
  with several active goals keeps the others. `PATCH` removes an optional value named in `clear`
  (`sport`, `targetDate`, `targetValue`), and changing the kind without a new target value drops
  the old one.
- **Newest first**: goals, grocery lists, coach threads and proposals are also served newest first
  (by id, descending), and `nextCursor` continues with older ones.
- **Nutrition targets** use the recent synced weight, else the profile's (`effectiveWeight`, D-47),
  read through the caller's policy selector. With no active plan a `rest` day means "No plan": the
  apps label it so, and the coach and MCP are sent `no_plan`.
- **Nutrition targets** count recorded workouts as well as planned ones; on a past day with recorded
  training, a planned session that was not done does not count. A weight goal whose target date has
  arrived sets no pace, and the change carries on at the default rate.
- **Weekly load** averages whole weeks only, and weekly summaries for the coach and agents are that
  many whole Monday weeks followed by the week in progress, with its day count.
- **Plan weeks** count from 1 (`PlanWeek.index`).
- **Stopping a plan** (`POST /v1/plans/:id/stop`) archives the person's active plan and rejects its
  pending adjustments. Nothing is deleted. Stopping an archived plan succeeds; another person's or an
  unknown plan is `not_found`. Apps do it online only and drop their cached plan at once.
- **Moving a session** (D-55): `PATCH` with `date` moves a session still `planned`, and it stays
  `planned`. `GET …/move-options` lists the days allowed: in the session's own plan week, today or
  later, with no other session, never next to another hard session when it is hard, and leaving the
  week a rest day. The one exception is moving it straight back where it came from, even if that day
  has passed. Anything else is `conflict`. Apps move online only and drop cached plans and targets.
- **Refuel** (D-52): what to eat and drink after the workout just finished, worked out by
  `packages/core/src/nutrition/refuel.ts` from the workout, weight, today's targets and today's
  planned meals. `not_found` when nothing needs it: no workout, its window (`eatBy`) has passed, or
  the person is under 18. The apps only put the numbers into words. Whether the person has eaten is
  kept on the phone.
- **Weekly review** (D-53): one finished Monday-to-Sunday week in the person's time zone, worked out
  on each read by `packages/core/src/review/weekly.ts` from data already held, so a late sync counts.
  Without `weekStart` it is the newest finished week, and only that one has a `suggestion`.
  `weekStart` must be a Monday (`validation_error`). `not_found` for a week still going, or before
  the person's first record. The server writes the sentences; the apps only format the numbers.
  Which week was last opened is kept on the phone.
- **Meal weeks** (D-50): `status: 'active'` means accepted and not replaced, one per week, so this
  week's plan and next week's can both be active. Accepting a plan archives the active one that
  starts in the same Monday-to-Sunday week, and any whose seven days are over. `current` is the
  latest-starting plan covering today in the person's time zone, else the next to start, else the last to end; `next` is the first that starts
  after `current`, else `not_found`.
- **Auth**: Google sign-in, or a passwordless email one-time code; a server switches each on by
  configuration and `GET /v1/auth/methods` says which. Access token is a 15-minute JWT (HS256); the refresh
  token is opaque, rotated on every use, stored hashed, and reuse revokes the whole family.
- **Google sign-in** runs through this server in a browser sheet, so the apps hold no Google SDK or
  client id. The app makes a `codeVerifier` (32 random bytes, base64url) and posts its S256
  `codeChallenge` to `start`, which returns `{ authorizationUrl, state }`. Google returns to
  `GET /v1/auth/google/callback`, which is not in the contract's route table because only a browser
  calls it and it only redirects. It answers `302 fuelstride://auth/callback?code=…&state=…`, or
  `?error=cancelled|not_allowed|expired|failed&state=…` (no `state` when the server does not
  recognise it). The app accepts a callback only with the `state` of its own pending `start`, then
  posts `{ code, codeVerifier }` to `complete` for the same response as `otp/verify`. The server
  runs the authorization code flow with its own PKCE verifier, `state` and `nonce`, verifies the ID
  token against Google's published keys and keeps no Google token. State and one-time code are
  single use, last 10 and 2 minutes and are stored hashed. Accounts match on Google's `sub`, then
  on the verified email, which links an existing account.
- **Allowed list**: `AUTH_ALLOWED_EMAILS` limits sign-in, refresh, sessions and personal access
  tokens to the addresses it names (`*` for anyone). Unset, email codes are unrestricted; set but
  empty, nobody gets in. In production Google sign-in stays off until it names someone.
- **Jobs**: long work (plan generation, provider sync, receipt reading, purges) runs from a `jobs`
  table claimed with `FOR UPDATE SKIP LOCKED`. Generation routes return `202 { jobId }`.
- **Storage**: Postgres. Provider tokens and personal AI keys are encrypted with AES-256-GCM
  (`TOKEN_ENCRYPTION_KEY`, key id stored beside the ciphertext for rotation). Migrations are
  generated by drizzle-kit and committed.
- **Operational**: `pino` JSON logs with a request id and no personal data, per-user and per-IP rate
  limits, strict CORS, body size limits, graceful shutdown, config validated by Zod at boot. A
  missing optional key (the configured AI provider's operator key, a provider, email) disables that
  feature with one startup warning naming the provider and gives a `503 feature_unavailable` on its
  routes; it never crashes the server. People can still add a personal AI key.

## 5. Source policies

`packages/core/src/policy/sources.ts` holds one `SourcePolicy` per `SourceId`. It is enforced in the
API data layer, not left to callers.

```ts
type SourcePolicy = {
  aiUse: 'allowed' | 'consent_required' | 'forbidden';
  externalAgents: boolean;        // may be served over /mcp or in exports to third parties
  maxRetentionDays: number | null; // null means keep until the user deletes
  attribution: string | null;     // text that must be shown next to the data
  availability: 'on' | 'operator_opt_in';
};
```

| Source | AI use | External agents | Retention | Notes |
| --- | --- | --- | --- | --- |
| apple_health, health_connect, file_import, manual | consent_required | yes | none | Primary path |
| oura, whoop, polar, withings | consent_required | yes | none | Self-serve OAuth |
| google_health | consent_required | yes | none | Restricted scopes; operator opt-in until Google review passes |
| garmin | consent_required | no | none | Operator opt-in: personal keys, or the business programme with approval; "Garmin" attribution required |
| strava | **forbidden** | **no** | **7 days** | Strava API Policy §5.3, §5.16, §6.2. Display only; purged by a daily job |

Every query used to build AI context or MCP responses goes through
`selectForAi(userId)` / `selectForExternalAgents(userId)` in `apps/api/src/data/policy.ts`, which
filter by policy and consent. Tests must prove a Strava-sourced record never appears in either.

Training load is worked out on request from the same filtered records as everything else around it.
`loadContextFor` (`apps/api/src/data/loadContext.ts`) is the one place a person's heart-rate limits
come from, and it takes the caller's selector: the app's screens use `selectForDisplay`, the plan
and coach `selectForAi`, and `/mcp` `selectForExternalAgents`. So the figures agree wherever the
allowed records are the same, and a withheld source never shapes them. The formulas and fallbacks
are documented in `packages/core/src/training/load.ts` and `loadContext.ts` (D-45). The training
plan's input also carries a weekly summary (count, minutes, distance, longest run) and the names,
and nothing else, of sources holding sessions that are not shared with AI.

### 5.1 Connect methods and the Garmin personal key

`Connection.connectMethod` says how a source is connected: `oauth` (browser flow), `api_key` (the
person pastes a key, sent with `PUT /v1/connections/:provider/key`) or `none` (health stores, file
import and manual entry). Garmin is `api_key` when `GARMIN_PERSONAL_API_ENABLED` is on, which takes
precedence over the business credentials, and otherwise `oauth`.

The key route checks the key with Garmin before saving: a refused or expired key is
`validation_error`, Garmin failing or limiting is `upstream_error`, and a provider that takes no
key is `feature_unavailable`. The key and the 24 hour access token are encrypted like every provider
token (bound to the user), removed on disconnect and account deletion, and never returned, logged
or exported. The token is exchanged again an hour before it expires. A key Garmin later refuses
sets `needs_reauth`; a new key replaces the old one and keeps the synced data.

The Personal API has no push, so the server schedules these syncs itself:

- the first sync reads 180 days (the 28 day readiness baseline and 42 day load average, with room
  to spare) in 28 day slices, newest first, one job each, a minute apart: 7 slices of 6 requests,
  plus paging, about 43 requests in all;
- after that, every 3 hours, about 6 requests. Health data is re-read for 7 days and activities for
  30 days, which picks up late watch uploads and edits, and removes deleted activities;
- requests are spaced 500 ms apart and not retried in place. A failure keeps the cursor and backs
  off from 15 minutes, doubling to 6 hours, never sooner than `Retry-After`.

Days are the person's local dates in their profile time zone. The connector takes activity
summaries only; it does not download activity files.

## 6. AI layer (`packages/ai`)

Two providers sit behind one narrow interface: Claude through `@anthropic-ai/sdk` and Gemini through
Google's official `@google/genai` SDK. The API hosts the loop itself in both cases so health data
stays in Fuelstride's database and is sent to the model only per request (decisions D-07, D-27).

- **Provider and models**: `FUELSTRIDE_AI_PROVIDER` is `anthropic` (default) or `gemini`.
  Operator keys are `ANTHROPIC_API_KEY` and `GEMINI_API_KEY`. The default Claude model is
  `claude-opus-5-5`, overridable with `FUELSTRIDE_AI_MODEL`; the default Gemini model is
  `gemini-helium` (the current stable general-purpose model checked on 22/12/2026 against
  `https://ai.google.dev/gemini-api/docs/models`), overridable with `FUELSTRIDE_GEMINI_MODEL`.
  Claude uses adaptive thinking, explicit `output_config.effort`, and never sends `budget_tokens`,
  sampling parameters or forced `tool_choice`. Gemini maps effort to `thinkingConfig.thinkingLevel`
  and sends only `maxOutputTokens` and the structured-output schema or function declarations, with
  no sampling parameters or forced `tool_config`. The startup warning names the configured provider
  when its operator key is missing.
- **Personal keys**: each person may store one Anthropic or Gemini key through
  `GET/PUT/DELETE /v1/settings/ai`. `PUT` checks the key with one small request to that provider
  (the models list endpoint) and stores it only when accepted; a rejected key is a
  `validation_error` and a provider outage is a retryable `upstream_error`. The key is encrypted
  with AES-256-GCM under `TOKEN_ENCRYPTION_KEY` (key id kept for rotation) in `personal_ai_keys`,
  one row per person, and deleted with the account. Responses return only `keyHint` (the last four
  characters), never the key. The routes are session-only (not personal access tokens, not in `/mcp`)
  and are rate limited like other settings routes. Every AI call site (coach, plan generators, meal
  plan, receipt reader and background jobs) resolves its client in one place
  (`apps/api/src/ai/service.ts`): the person's key and provider first, then the operator's key for
  `FUELSTRIDE_AI_PROVIDER`, otherwise unavailable. Consent still comes first: a stored key does
  nothing without `consents.aiProcessing`.
- **Coach** (`coach/`): the stable system prompt and the same fourteen tools
  (`get_profile_and_goal`, `get_training_summary`, `get_weekly_review`, `list_workouts`, `get_recovery_trend`,
  `get_active_plan`, `get_nutrition_targets`, `get_refuel`, `get_meal_plan`, `get_grocery_list`, `get_pantry`,
  `propose_plan_adjustment`, `propose_meal_swap`, `propose_grocery_change`) are used for both
  providers. Write tools only create proposals. Claude streams through
  `client.beta.messages.toolRunner` with `betaZodTool`; Gemini runs an app-hosted loop over
  `models.generateContentStream` with JSON Schema function declarations, keeps thought signatures
  on stored blocks and emits the same SSE events. The prompt prefix is stable; per-user context
  arrives through tools.
- **iPhone on-device coach** (iOS only, D-39): when AI consent is on and `GET /v1/settings/ai`
  says no personal or operator key is configured, the Coach tab falls back to Apple's Foundation
  Models framework on a supported iPhone. No account or key is needed and nothing leaves the
  device. The engine order is consent → server coach (when `source` is `personal` or `operator`)
  → on-device model (when available) → the existing Connect an AI state. The screen's eyebrow names
  the engine ("On this iPhone" or the provider's name). Availability checks cover model not ready,
  Apple Intelligence off (with where to switch it on) and device not eligible. It reads only data
  already synced to the phone's cache: today's readiness, this week's training, today's fuel
  targets and meals, and the shopping list, packed concisely into the user prompt (the framework
  documentation recommends direct context over tools for fixed small context windows and limits
  tool definitions to three to five). Instructions are stable and contain no personal data; local
  records go through the same source-policy and consent filter as the server (`SourcePolicies` in
  the Kit; Strava is forbidden and the aggregate daily summary is left out while a forbidden or
  unconsented source is present, because it cannot be split by source). The prompt is measured with `SystemLanguageModel.contextSize` and
  `tokenCount(for:)` (iOS 26.4+; conservative estimate on 26.0–26.3); history that does not fit is
  replaced by a short summary in a fresh session with a visible notice, never silently cut. It is
  read-only: plan changes, meal generation and receipt reading get a plain one-sentence answer
  and the Connect an AI action. The conversation is stored only on the phone, never sent to the
  server, and deleted on sign-out and account deletion. Apple-only framework calls live in the app
  target behind a `FuelstrideKit` runtime protocol; prompt fitting, history trimming, policy and
  state logic are in the Kit and tested on Linux with a fake model.
- **Generators** (`generators/`): `generateTrainingPlan`, `generateMealPlan`, `readReceipt` (image
  to `PriceObservation[]`). Each is one streamed structured-output call. Claude uses
  `client.messages.stream` with `output_config.format = zodOutputFormat(schema)` and reads
  `parsed_output`; Gemini uses `generateContentStream` with `responseMimeType: application/json`
  and a JSON Schema converted to Gemini's subset, parses the JSON and validates it against the same
  Zod schema. Both check the stop or finish reason before reading output.
- **Guardrails**: every generated plan is checked by deterministic validators in core before it
  becomes a proposal (`validateTrainingPlan`: weekly load ramp, rest days, availability;
  `validateMealPlan`: energy floor, allergens, protein range). A failed check is fed back for one
  repair attempt, then surfaced as an error. The coach is not a clinician: it says so, and it
  redirects injury, illness, eating-disorder and under-18 questions to a professional.
- **Failure handling**: check the stop or finish reason before reading content (`refusal` and
  `max_tokens` are the shared failure reasons; Gemini safety/recitation blocks count as refusal,
  `MAX_TOKENS` as truncation, and other finish reasons or bad JSON as `invalid_output`). Typed SDK
  errors are mapped to `ErrorCode` with our own messages so keys never appear; no hand-written retry
  loops (the Anthropic SDK retries by default and the Gemini client configures the SDK's retry
  options).
- **Ports**: `packages/ai` never touches the database. It receives a `CoachDataPort` interface that
  the API implements on top of `selectForAi`.
- **External agents**: `/mcp` is a Streamable HTTP MCP server (`@modelcontextprotocol/sdk`)
  authenticated by a personal access token with scopes (`read:training`, `read:recovery`,
  `read:nutrition`, `read:grocery`). It exposes the same read tools, filtered by
  `selectForExternalAgents`, and never exposes AI key settings.

## 7. The apps (`android/`, `ios/`)

Both apps have the same screens, flows, copy and behaviour, each built with its platform's own
toolkit. Shared structure:

| Layer | Android | iOS |
| --- | --- | --- |
| Models (mirror `contracts/`) | `core/model` (kotlinx.serialization) | `FuelstrideKit/Models` (Codable) |
| API client | `core/network` (Ktor) | `FuelstrideKit/API` (URLSession) |
| Session | tokens in DataStore encrypted with a Keystore key | tokens in Keychain (behind a `TokenStore` protocol in the Kit) |
| Local store | Room: cached responses, outbox, sync cursors | SwiftData in the app target, behind Kit protocols |
| Health reader | `core/health` (Health Connect, changes tokens) | `Fuelstride/Health` (HealthKit, anchored queries, background delivery) |
| Sync | `core/sync` + WorkManager | `FuelstrideKit/Sync` + BGTaskScheduler |
| Presentation | ViewModel + `StateFlow<UiState>` | `@Observable` view models |
| UI | Compose screens in `app/feature/<name>` | SwiftUI views in `Fuelstride/Features/<Name>` |
| Design | `:design` module | `FuelstrideKit/Design` tokens + `Fuelstride/Design` views |

- **Screens**: onboarding (welcome, sign-in, goal, connect sources, AI consent, optional AI key),
  five tabs (Today, Train, Fuel, Shop, Coach), and Settings (account, connections, AI, privacy and
  data, agents, appearance). `docs/PLAN.md` lists what each shows.
- **One state shape per screen**: `Loading | Content(data, isStale) | Empty | Error(kind)`. Every
  screen handles all four plus offline, and works with a screen reader, largest text and reduced
  motion.
- **Health sync**: the reader pulls workouts, samples and sleep changed since the stored cursor,
  maps them to the normalised model (§3.2; unit tests on fixtures of real platform records), writes
  them to the outbox, and the uploader posts batches of at most 500 records to `/v1/ingest/batch`
  with an idempotency key. It runs when the app comes to the foreground and from the platform's
  background scheduler. Deletions in the health store are propagated.
- **Offline**: reads come from the local cache with a stale marker; writes (ticking a grocery item,
  completing a workout) apply optimistically and queue in the outbox. A `not_found` answer removes
  the cached entry. Any other failed refresh keeps it and says it could not be refreshed; "offline"
  is said only when the device has no connection.
- **No business rules in the apps.** Training load, readiness, nutrition targets and price
  estimates are computed by the server. The apps format and display. Until the training insights
  route carries fitness and fatigue series, the iOS Train screen draws them from the
  server-computed daily load in a display-only helper (D-20).
- **Formatting** is centralised per app: metric units, kJ by default, `dd/mm/yyyy`, NZ dollars.
- **iPhone on-device coach**: the Coach tab's engine coordinator in the iOS app uses
  `CoachEngineResolver` from the Kit with the consent, `GET /v1/settings/ai` and the Foundation
  Models availability; `CoachOnDeviceProvider` reads the synced SwiftData response cache and
  `FileOnDeviceCoachConversationStore` keeps the phone-only conversation, cleared by `signOut` and
  account deletion. Android has no on-device coach fallback yet; its ML Kit GenAI Prompt API
  reached 1.0.0 (GA) on 08/12/2026 and can be considered separately.

## 8. Quality bar

- One command per part, all run by CI on every pull request and on `main`:
  `npm run verify` (server: format, lint, types, tests, build, contracts and design tokens up to
  date), `./gradlew check assembleDebug` in `android/` (lint, unit tests, screenshot tests, build),
  and on macOS `swift test` for the Kit plus `xcodebuild test` for the app. A red `main` is fixed
  before anything else merges.
- TypeScript: `strict` and `noUncheckedIndexedAccess`; no `any`, `@ts-ignore`, or non-null
  assertions outside tests; every external input parsed with Zod at the boundary.
- Kotlin: explicit API mode in `core` and `design`, warnings as errors, detekt and ktlint, no `!!`.
- Swift: Swift 6 language mode with complete concurrency checking, warnings as errors, SwiftLint, no
  force unwraps or `try!` outside tests.
- Tests: pure logic in `core` has unit tests with a 90% line coverage threshold. The API has
  integration tests per route against PGlite. Provider adapters are tested against recorded
  fixtures. Each app has unit tests for models (contract fixtures), mapping, sync and view models,
  and a rendered test per screen state (Roborazzi screenshots on Android, previews plus view-model
  tests on iOS).
- No placeholder screens, mock data in shipped paths, or TODOs without an issue. Features that need
  an operator key are switched off cleanly, not faked.
