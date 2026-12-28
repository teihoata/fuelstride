# Decisions

Short records of the choices that shape Fuelstride. Add a new entry when a task makes a choice the
next person would otherwise have to rediscover. Dates are dd/mm/yyyy.

## D-01 Two native apps, not a cross-platform framework (21/12/2026)

The brief asks for native styling that crosses Material You with Apple's Liquid Glass. Both are
first-class only in their own toolkits: `glassEffect` in SwiftUI on iOS 26, and dynamic colour with
Material 3 in Jetpack Compose. HealthKit and Health Connect are also first-party there, with no
bridge library to lag behind (the React Native Health Connect library was a major version behind
Expo at the time). Expo SDK 58 was evaluated first and dropped after the owner's experience of it
being slow. Kotlin Multiplatform was considered for shared logic and rejected: it needs a Mac to
link the iOS framework, and its build is harder for parallel contributors to keep green.

Cost: client logic exists twice. It is kept thin (D-06, and "no business rules in the apps") and
held together by the generated contract and shared design tokens.

## D-02 TypeScript server in npm workspaces (21/12/2026)

Matches the owner's other projects, runs and tests on any machine with Node, and shares Zod schemas
between the API, the connectors and the AI layer.

## D-03 The phone's health store is the primary data path (21/12/2026)

Apple Health and Health Connect already hold what Garmin Connect, Strava, Oura, WHOOP, Polar,
Withings, Suunto and COROS write. Reading there needs no partner approval. Cloud connectors add
only what the stores lack. See `docs/research/fitness-provider-apis.md`.

## D-04 Source policies are enforced in code (21/12/2026)

Strava's API Policy (effective 01/06/2026) forbids using Strava API data in any AI application,
forbids serving it through an MCP server, and caps caching at 7 days. Garmin's programme forbids
sharing with services Garmin has not approved. So each source carries a policy, and every AI or
external-agent read goes through a policy filter with tests. Strava data fetched through Strava's
API is display only. The same activity read from the phone's health store is governed by the
platform's terms and the user's consent instead.

## D-05 No supermarket scraping (21/12/2026)

No NZ supermarket offers product or price data, their sites are behind Akamai and Cloudflare bot
protection, their terms forbid copying content, and Woolworths NZ online was offline from
08/12/2026 after a security incident. Fuelstride uses the user's own price book (scanned receipts
and entered prices), Stats NZ national averages as labelled estimates, and a `PriceFeed` interface
for a licensed feed. Hand-off is a search deep link per item. See
`docs/research/nz-grocery-data.md`.

## D-06 Contract by generated OpenAPI and golden fixtures (21/12/2026)

The apps hand-write their models and prove them against `contracts/fixtures/*.json`, generated
from the server's Zod schemas. Generated client code was rejected: it reads poorly in Kotlin and
Swift and hides the model from the people maintaining each app.

## D-07 Claude through the Messages API, loop hosted by Fuelstride (21/12/2026)

The coach and generators call the Claude API directly with `@anthropic-ai/sdk` (tool runner and
structured outputs) rather than Claude Managed Agents. Managed Agents keeps session history on
Anthropic's side until deleted; health data is sensitive, so Fuelstride keeps conversation state in
its own database and sends only what each request needs. The default model is `claude-opus-5-5`
(`packages/ai/src/model.ts`); the server does not read an override environment variable in the
current build.

## D-08 Agents propose, people accept (21/12/2026)

No agent, internal or external, changes an active plan, meal plan or list. They create a
`Proposal`; the user accepts or rejects it. Generated plans pass deterministic validators first.

## D-09 Passwordless email sign-in (21/12/2026)

One-time codes by email, short-lived JWT access tokens and rotating refresh tokens. No passwords
to store or leak. Sign in with Apple and Google can be added later without a schema change.

## D-10 Postgres only (21/12/2026)

Jobs run from a Postgres table with `FOR UPDATE SKIP LOCKED`. No Redis or queue service, so a
self-hosted deployment is two containers.

## D-11 New Zealand defaults (21/12/2026)

Metric units, kilojoules, `dd/mm/yyyy`, `Pacific/Auckland`, `en-NZ`, NZ dollars including GST.
Nutrition targets follow the Nutrient Reference Values for Australia and New Zealand; food
composition comes from the New Zealand FOODfiles data, used unaltered and attributed.

## D-12 Name and licence (21/12/2026)

Fuelstride: fuel (meals) and stride (training). MIT licence.

## D-13 Heart rate samples are a metric type (21/12/2026)

Oura's heart rate endpoint returns time-series beats-per-minute samples that are not a workout or a
resting value. `MetricType` gains `heart_rate_bpm` so provider adapters can map them without
misreporting them as `resting_hr`.

## D-14 Design tokens come from one TypeScript source (21/12/2026)

`design/src/tokens.ts` holds the six seeds, shape, spacing, type scale, motion springs and semantic
data colours; `npm run tokens` emits `GeneratedTokens.kt` and `GeneratedTokens.swift` so neither app
computes palettes at run time. Schemes use Material's Tonal Spot variant at standard contrast with
`@material/material-color-utilities` 0.3.0: 0.4.0 is the latest release, but its published ESM has
extensionless internal imports and fails under Node 22. Data colours are fixed across seeds and
carry a light and a dark tone, tested for 3:1 contrast on every surface role in every scheme.

## D-15 Body composition mass metrics (21/12/2026)

Withings scales report fat mass, muscle mass and bone mass in kilograms alongside weight and body
fat percentage. `MetricType` gains `body_fat_mass_kg`, `muscle_mass_kg` and `bone_mass_kg` so the
Withings adapter can map them as their own samples rather than misreporting them as weight. Oura,
Google Health and the phone health stores do not emit these types yet.

## D-16 WHOOP absolute skin temperature is not stored as a delta (21/12/2026)

WHOOP's recovery endpoint reports `skin_temp_celsius` as an absolute skin temperature (for example
33.7 °C), while the core metric type is `skin_temp_delta_c`, a deviation from a personal baseline
that WHOOP does not provide in the same payload. The WHOOP adapter parses and validates the field
but deliberately does not emit a sample into `skin_temp_delta_c`, so an absolute temperature is
never misreported as a delta. When core gains an absolute skin-temperature metric (and the mobile
models and fixtures are updated with it), the recovery mapping can emit that value directly.

## D-17 Android glass uses Haze 1.7.2 on compile SDK 36 (21/12/2026)

Haze 2.x and 1.7.3 publish Android artifacts that require compile SDK 37; the plan pins compile SDK
36, so `:design` uses Haze 1.7.2, the latest release that builds against 36. `GlassSurface` enables
blur on Android 12+ (API 31+) where Haze 1.x leaves it off by default, and falls back to opaque
`surfaceContainerHigh` below Android 12, without a backdrop, or when
`WindowManager.isCrossWindowBlurEnabled` is false (Android 16's Reduce blur effects and
manufacturer equivalents).

## D-18 Android icons are Material Symbols vector paths (21/12/2026)

`material-icons-extended` is frozen at 1.7.8 and carries Material Icons rather than Material
Symbols. `FuelstrideSymbols` maps the icons the app uses from Material Symbols Rounded 24dp SVG
paths (Apache 2.0), keeping the mapping in one file without shipping a variable font.

## D-19 Sign-in secrets hashed at rest and Resend for sign-in email (21/12/2026)

Email one-time codes are six digits, expire after 10 minutes and allow 5 attempts. Only an
HMAC-SHA256 hash keyed by `JWT_SECRET` and bound to the email is stored, so a database dump cannot
be brute-forced offline. Refresh tokens are 256-bit opaque random values stored as SHA-256 hashes,
rotated on every use; a just-rotated token may be retried within a 30-second grace window so a
concurrent mobile retry does not end the session, and presenting it after that revokes the whole
family. Outbound email goes
through an `EmailSender` port: `EMAIL_PROVIDER=log` writes a masked message for local development,
and `EMAIL_PROVIDER=resend` sends through Resend's HTTP API with `RESEND_API_KEY` and `EMAIL_FROM`.
In production email stays off with one startup warning and `503 feature_unavailable` on its routes
until configured, like other optional features.

## D-20 iOS fitness and fatigue trend from server daily load until insights carries it (21/12/2026)

_Replaced by D-54._

`GET /v1/insights/training` carries weekly load and planned load only (`TrainingInsightsResponse`),
while the Train screen specification asks for a load, fitness and fatigue trend. Until the server
contract adds acute (7-day) and chronic (42-day) series, the iOS app derives them for display from
the server-computed `DailySummary.load` using the documented Banister EWMA formula, in the pure,
unit-tested `TrainingLoadTrend` helper in `FuelstrideKit`. Nothing else reads it: no plan,
readiness score or recommendation uses it, and it is replaced by the server series when the
contract adds them.

## D-21 Health Connect total calories are not uploaded (21/12/2026)

Health Connect exposes `TotalCaloriesBurnedRecord` alongside `ActiveCaloriesBurnedRecord`.
Fuelstride's core metric model has `active_energy_kj` and `resting_energy_kj`, but no total-energy
metric type, and total calories include both active and resting energy, so mapping them to
`resting_energy_kj` would misreport them. The Android app requests the total-calories permission
and reads the record type, but the mapper deliberately does not emit a sample for it until core has
a total-energy metric type (the same approach as D-16 for absolute skin temperature).

## D-22 Health Connect deletions use the ingest deletions array (21/12/2026)

A Health Connect changes page can contain `DeletionChange` entries that carry only a record ID,
not its data type. The sync engine removes deleted records from any ingest batch still waiting in
the outbox and remembers each mapped record's ingest kind and synthetic sample IDs in a small
JSON index in `SyncCursorStore`. Once a record has been uploaded, a later deletion is sent in
`IngestBatchBody.deletions` as `{ kind: workout|sample|sleep, sourceRecordId }`, using the
deletions field and `Idempotency-Key` header added by the ingest contract change. Heart-rate
records map to multiple samples, so their parent record ID expands to each synthetic sample ID.

## D-23 Grocery list creation carries the meal plan snapshot until nutrition storage lands (21/12/2026)

The grocery API can be built in parallel with the nutrition API, so `POST /v1/grocery-lists`
accepts the meal plan and its recipes in the request body alongside the optional `mealPlanId` (both
optional; a title-only list is still allowed). The server runs the core grocery engine over that
snapshot, minus the pantry, and keeps `mealPlanId` on the list. When the nutrition API owns stored
meal plans, it can resolve the id server-side and the snapshot fields can be retired. Grocery items
carry a `version` that increments on every update; a stale `PATCH` returns `409 conflict` so
offline tick-offs merge cleanly. The estimate route returns per-retailer totals, basis and age in
days, retailers expose their search link templates, receipt images are staged only until the
reading job finishes and deleted then, and national averages come from the operator-run Stats NZ
CSV import script (`apps/api/scripts/README.md`).

## D-24 Design language version 2, "Two energies" (22/12/2026)

The owner asked for the design to be bold and exciting after seeing the first screens, which were
correct but timid. `docs/DESIGN_LANGUAGE.md` is rewritten as version 2. What changes from the
earlier decisions:

- Brand colour is the default on every platform. Android wallpaper colour ("Material You") becomes
  a switch in Appearance, off by default, and drives only the `primary` family. Version 1 followed
  the wallpaper by default, which made the app look like every other app on the phone.
- Schemes are generated with the Fidelity variant from three seeds (Stride, Dusk, Fuel) instead of
  Tonal Spot from one, with ink (near-black) dark surfaces and warm paper light surfaces.
- Android bundles one font, Roboto Flex (Open Font Licence), for its width axis. Version 1 used
  system fonts only. iOS still bundles none: San Francisco's expanded width does the same job.
- The five tab glyphs and the app mark are custom, drawn once in `design/` and generated for both
  platforms. Every other icon still comes from the platform's set.
- iOS tests render every screen to PNG and the workflow uploads them, so both platforms can be
  reviewed by eye. They are not compared in CI.
- Design tasks have a review step before ready (`docs/DESIGN_LANGUAGE.md` §11).

Unchanged: content is Material and chrome is glass, colour only through roles, native controls,
and every accessibility rule, which outranks the look.

## D-25 Connection callbacks redirect browsers and return JSON to API clients (21/12/2026)

`GET /v1/connections/:provider/callback` answers a browser request (`Accept: text/html`) with a
302 to `fuelstride://connections/callback?provider=…&status=…`, as the connect flow requires.
Other callers receive the 200 `Connection` body the route contract and both apps' clients already
use. Provider tokens are stored per connection as one AES-256-GCM encrypted JSON blob with the
derived key id beside it, so keys can be rotated later; OAuth state is stored hashed and the PKCE
verifier encrypted server-side. Webhooks verify the adapter signature, resolve the connection by
provider user id, and enqueue a `provider_sync` job that refreshes tokens under a per-connection
lock, upserts through ingest, and marks the connection `needs_reauth` on `auth_expired`.

## D-26 Android glass shell chrome uses TopBar and TabBar with labels always visible (22/12/2026)

F03 builds the Android app shell's top bar and tab bar on `GlassSurface` in `:design`, so they
share the Android 12+ Haze blur, opaque `surfaceContainerHigh` fallback below Android 12, reduced
transparency, battery saver and screenshot-test fallback. The top bar has a large title that
collapses as tab content scrolls under it. The tab bar is a floating full-pill glass bar with the
Material 3 `secondaryContainer` selected indicator, a 16 dp edge inset (8 dp at large font scale)
and labels always visible on every tab, as the F03 brief requires (version 2's `FloatingTabBar`
pill with unselected glyphs only and custom glyphs is P02 and P04's bold shell work). Tab screens
use `Screen` with shell-provided `LocalChromeInsets` so their content scrolls behind both bars and
clears them; pushed and modal routes outside the tab shell keep their own safe-drawing insets.

## D-27 Coach proposal payloads carry targets and expected item versions (22/12/2026)

Coach proposals store the change, not a copy of the plan or list. A meal swap payload is
`{ mealPlanId, date, slot, recipeId, servings? }`; a grocery change payload is
`{ listId, changes }` where each removal or update carries the item `version` the coach saw. The
strict schemas in `packages/core/src/schemas/proposals.ts` validate both the coach tool output and
the accept route, so anything the coach can propose can be accepted. Accepting a swap updates only
that day and slot of the active meal plan; accepting a grocery change applies additions, updates
and removals in one transaction and increments each changed item's `version` like the item PATCH
route, so offline tick-offs still merge. A missing, inactive or changed target (including a stale
item version) returns `409 conflict` and changes nothing. Pending proposals do not expire; that
behaviour is unchanged.

## D-28 Gemini as a second provider and personal AI keys (22/12/2026)

The owner mostly uses Gemini, and one Anthropic key on the server is hard for ordinary people to
set up. Neither Google nor Anthropic offers a way for an app to use a person's Gemini or Claude
subscription by signing in, so each person can give Fuelstride their own free Gemini key (created
in Google AI Studio) or Anthropic key. This supersedes the "Claude only" part of D-07; the loop
still runs inside Fuelstride and conversation state stays in its own database.

`packages/ai` now offers Gemini implementations of `AiClient` and the coach model through Google's
official `@google/genai` SDK (3.12.0 at the time of writing), behind the same `completeStructured`
and `CoachModelClient` interfaces and with the same tools, Zod schemas, validators, SSE events and
proposal-only write rule. The default Gemini model is `gemini-helium`, the current stable
general-purpose model checked on 22/12/2026 against Google's Gemini API documentation and
overridable with `FUELSTRIDE_GEMINI_MODEL`. Structured output uses `responseJsonSchema` validated
against the same Zod schema; the coach uses an app-hosted tool loop over `generateContentStream`
and keeps Gemini thought signatures on stored blocks so function calling works across turns.
`FUELSTRIDE_AI_PROVIDER` picks `anthropic` (default) or `gemini`, and the startup warning names the
configured provider when its operator key is missing. Gemini has no sampling parameters and maps
effort to `thinkingConfig.thinkingLevel`; finish reasons are checked before reading output
(`MAX_TOKENS` to `max_tokens`, safety/recitation blocks to `refusal`).

Personal keys are stored in `personal_ai_keys`, one row per person, encrypted with the same
AES-256-GCM scheme and `TOKEN_ENCRYPTION_KEY` as provider connections, with the key id kept for
rotation. `PUT /v1/settings/ai` checks the key with one small models-list request and stores it only
if accepted; `GET` returns only the last four characters as `keyHint` and says whose key is in use
(`source`), and `DELETE` falls back to the operator's key. Every AI call site resolves its client
per person in one place: personal key and provider first, operator key next, otherwise unavailable.
Stored keys change nothing without AI consent, are never available to personal access tokens or
`/mcp`, and are deleted with the account. With no operator key and no personal key, AI routes keep
answering `503 feature_unavailable`.

## D-29 iOS release configuration and UI test stub (21/12/2026)

The iOS app icon is a layered Icon Composer bundle (`AppIcon.icon`) with a teal background, two
white stride strokes and an ember fuel dot; Xcode 26 generates the flat iOS 17–18 icon from it,
so no separate `AppIcon.appiconset` is committed. The Debug and Release builds have separate
Info.plist files: Debug alone allows HTTP to `localhost` for the local API, while Release uses
`https://api.fuelstride.nz` and carries no `NSAppTransportSecurity` key, so Release has the
default ATS policy with no exceptions. The Apple Health usage string describes read-only access
and the write usage string is omitted because the app requests `toShare: []`.
`scripts/version.sh` reads `vMAJOR.MINOR.PATCH` tags (starting at 0.1.0 before the first tag) and
the commit count as the build number; the workflow passes both to every `xcodebuild` call.
`PrivacyInfo.xcprivacy` declares Health, Fitness, Email, Name, User ID, Other User Content and
Photos as linked, non-tracking App Functionality data, and UserDefaults (`CA92.1`) as the only
required-reason API. UI tests stub the whole API in Debug builds only, behind
`FUELSTRIDE_UI_TEST=1`, using contract fixtures generated by
`ios/scripts/generate-ui-test-fixtures.py` with dates moved to the test day; Release builds never
compile the stub. The workflow's per-push `build-and-test` job runs the cheap checks, SwiftLint,
Kit tests and app unit tests on one existing simulator. Its `full` job runs on pushes to `main`,
tags and manual dispatch with `full=true`: UI tests on fresh 6.9-inch iPhone and 13-inch iPad
simulators, screenshot export, and the unsigned Release archive with its checks.

## D-30 The Shop total's estimate line is a sentence, not an eyebrow (22/12/2026)

The design review of the Android Shop screens found that the estimate's basis and date set as an
`eyebrow` ran to two or three lines of capitals. `TillTotal` now shows it in sentence case in a
small body style, on every platform.

## D-31 Android bold Today and shell (22/12/2026)

Choices made where the design language was silent. The Train tile keeps Skip as a quiet second
action beside Done, because Today could already skip a workout. Today draws its own top bar. A
tab screen that opens with a full-width hero says so through one hook (`HeroUnderTopBar`, with
`heroTopInset` for the hero's padding); the shell's bar is then clear over it, with Settings in a
glass circle, and turns to glass with the title on scroll. Train and Fuel use it. Tempo and
strength sessions count as hard days, as they do for fuel targets, and a session titled as a race
is hard. A day only reads as rest inside an active plan. The HRV side stat is the change against
the mean of the previous 28 days, and the reading itself when there are none. A finished
workout's tile shows sport and distance; its source is on the workout's screen. "Next meal" is
the first of today's meals whose usual time has not passed (breakfast 10:00, lunch 14:00, snack
17:00, dinner 21:00). The Shop tile never holds back Today and is read again when Today resumes.
Android 12+ draws its own splash, which allows one background colour: the launcher icon (the mark
over `field.dawn`) on the dawn deep green. Older versions show the whole field.

## D-32 Onboarding steps after sign in take their energy's field (22/12/2026)

Blending `field.dawn` part of the way toward a step's energy gave yellow, blue or brown headers on
Android. Welcome and sign in stay on `field.dawn` (on Android, the Stride field with a Fuel glow in
the top trailing corner); every later step uses its energy's own field.

## D-33 iOS app mark, launch screen and Today (22/12/2026)

`AppIcon.icon` is now the white double chevron over `field.dawn`, with dark and tinted
backgrounds, replacing D-29's teal icon. The launch screen is `LaunchScreen.storyboard` instead of
the `UILaunchScreen` dictionary, which cannot stretch a field to fill every screen size. The art is
drawn from the generated tokens by `ios/scripts/generate-app-art.py`. A long day counts as a hard
day for Today's statement and field. The day type comes from the
active plan's session with the same rules as `packages/core`, and from the nutrition target when
there is no session. From the design review: the hero shows sleep
and HRV beside the gauge when there are readings, and the Train tile of a finished workout shows
only sport and distance, without the source and device. To match D-31 on Android, the HRV side stat
is the change against the mean of the previous 28 days, a day only reads as rest inside an active
plan, a session titled as a race is hard, and dinner stops being the next meal at 21:00.

## D-34 Android release build, signing, version and onboarding launch (22/12/2026)

`android/scripts/version.sh` mirrors `ios/scripts/version.sh`: `vMAJOR.MINOR.PATCH` tags give the
version name (0.1.0 before the first tag) and the commit count gives the version code. Release
enables R8 and resource shrinking with keep rules in `app/proguard-rules.pro` (checked by
`ReleaseConfigurationTest`) and reads signing credentials from `FUELSTRIDE_KEYSTORE_FILE`,
`FUELSTRIDE_KEYSTORE_PASSWORD`, `FUELSTRIDE_KEY_ALIAS` and `FUELSTRIDE_KEY_PASSWORD`; without them
the bundle is unsigned. The release build uses `https://api.fuelstride.nz` and `usesCleartextTraffic`
is false in the main manifest; only the debug source set adds a network security config for
`10.0.2.2`, `localhost` and `127.0.0.1`. The workflow builds `check assembleDebug bundleRelease`
with a throwaway CI key and uploads the `.aab` on `main` as `release-bundle`. Like iOS's
`AppEnvironment.hasCompletedOnboarding`, Android persists whether onboarding finished in
`OnboardingProgress.completed`: a fresh install starts on Welcome, finishing opens the tabs, and
signing out or deleting the account clears it and returns to Welcome. Predictive back
(`enableOnBackInvokedCallback`), a locale config for `en-NZ` and `en`, and an explicit splash icon
are declared in the manifest and resources.

## D-35 Android durations and estimate captions use one format (22/12/2026)

Workout, recipe and plan durations show the compact form from `:core` (`40m`, `1h 5m`) everywhere,
including Today's Train tile and the Train hero, with `formatDurationSpoken` (`40 minutes`) on the
semantics node so TalkBack never reads `m` as metres. Grocery estimate labels and captions are
sentences that start with a capital (`From your prices, 12/12/2026`, `Mixed estimate: your prices
and national average, 12/12/2026`). Fluid uses litres with one decimal from 1 L up (`3.0 L`) via
`formatFluid`.

## D-36 The server address is `fuelstride.marcusball.nz` (22/12/2026)

Release builds of both apps talk to `https://fuelstride.marcusball.nz`, the owner's Synology NAS
behind the existing Cloudflare Tunnel, so no new domain needs to be bought and hosting stays where
the owner runs it. This supersedes the `https://api.fuelstride.nz` address named in D-29 and D-34
(their text is kept as history). Debug builds keep talking to the local server
(`http://localhost:8787` on iOS, `http://10.0.2.2:8787` on Android). On Android the Gradle
property `fuelstride.apiUrl` still overrides both build types, and `fuelstride.releaseApiUrl`
overrides the release address alone. The `https://fuelstride.nz/...` marketing, support and
privacy URLs are a separate decision the owner has not made yet.

## D-37 iOS AI key screen links and onboarding placement (22/12/2026)

The AI key screen is a Settings detail (`Settings › AI`) and an optional, skippable onboarding step
after AI consent (before the first sync). It shows the state line from `GET /v1/settings/ai` and
sends keys only with `PUT /v1/settings/ai`, clearing the secure field after each request. The key
page buttons open Google AI Studio (`https://aistudio.google.com/apikey`) and the Claude Console
(`https://platform.claude.com/keys/api-keys`), checked against each provider's documentation on
22/12/2026. Until the owner publishes the hosted policy, the privacy link on the screen points to
the repository's `docs/PRIVACY.md`. The Coach, plan generation, meal generation and receipt scan
unavailable states each gain one primary action, "Connect an AI", which opens the same screen in a
sheet.

## D-38 Google sign-in through the server, limited to an allowed list (22/12/2026)

The live server has no email sender, so nobody could sign in. The owner chose Google sign-in over
opening an email provider account. The server runs the whole flow in a browser sheet (adding
`/v1/auth/google/*` and `GET /v1/auth/methods`), so the apps need no Google SDK or client id and do
not depend on how they are signed. The server uses the authorization code flow with PKCE (S256, as
Google's discovery document lists), `state` and `nonce`, scopes `openid email`, and keeps no Google
token. The callback returns to the apps on the `fuelstride://` scheme with a one-time code that only
the app holding the `codeVerifier` can use.

Accounts match on Google's `sub`, then on the verified email, which links an existing account.
Google is authoritative for `gmail.com` and Workspace addresses; for other domains the verified flag
reflects a check made when the Google account was created. The allowed list keeps that risk with the
people the operator names, so think before using `*`.

`AUTH_ALLOWED_EMAILS` fails closed: in production Google sign-in is off until it names someone, and
a line that is present but empty lets nobody in, so removing the last address cannot open the
server. With the line absent, email codes behave as before. The callback is not in the contract's
route table because no app calls it.

## D-39 iPhone on-device coach with Apple Foundation Models (22/12/2026)

An iPhone with Apple Intelligence can run the coach without any server or personal AI key. The
coach picks its engine in this order: AI processing consent must be on; then the server coach when
`GET /v1/settings/ai` says `source` is `personal` or `operator`; then the on-device model when
`SystemLanguageModel.default.availability` is `.available`; otherwise the Connect an AI state with
the reason (device not eligible, model not ready/downloading, or Apple Intelligence switched off,
with Settings › Apple Intelligence & Siri named). The Coach screen's eyebrow names the engine: the
provider's name for the server or "On this iPhone" for the local model.

The app target wraps Foundation Models behind `OnDeviceCoachRuntime` and `OnDeviceCoachSession`
in `FuelstrideKit`; the Kit owns the stable instructions (no personal data), the local data block,
the cannot-do answers, prompt fitting and the conversation state. The framework documentation
(`managing-the-context-window`) recommends including fixed information directly in the prompt
rather than tool calling and limiting tools to three to five per request, so the four read-only
areas (today's readiness and drivers, this week's training, today's fuel targets and meals, and
the shopping list) are packed into a compact data block in the user prompt instead of tools.
`SystemLanguageModel.contextSize` (iOS 26+) and `tokenCount(for:)` (iOS 26.4+) measure the context
window and text; iOS 26.0–26.3 uses a conservative four-characters-per-token estimate. A 400-token
reply reserve (at most a quarter of the context) is kept. When history does not fit or the active
session overflows, the Kit creates a fresh session with a short deterministic summary of the
dropped older turns, keeps the full visible and stored conversation, and adds a visible
"conversation restarted" notice; a `contextSizeExceeded` error triggers the same restart once.
No assistant text is ever cut mid-answer.

Read-only requests (changing a plan or list, generating meals, scanning/reading a receipt) are
recognised deterministically in the Kit, answered in one plain sentence saying it needs a
connected AI, and given a Connect an AI action; the model is not called. The disclaimer line is
the same as the server coach and the instructions repeat the no-medical-advice guardrail.

Data comes only from the phone's synced cache (SwiftData response cache); no network request is
made to answer. The Kit mirrors the server source policy (`SourcePolicies`), requires consent and
drops unconsented sources; Strava is forbidden and never included. Because the cached daily
summary has no source tag and cannot be split by source, it is left out while a forbidden or
unconsented source (such as a Strava connection or workout) is present. The conversation is stored in a JSON file in the app's Application
Support directory only; it is never sent to the server and is deleted synchronously on sign-out
and account deletion, and is not part of the server export. Apple's framework changed its error
types in iOS 27 (`LanguageModelError` / `SystemLanguageModel.Error`) and `tokenCount(for:)`
requires iOS 26.4; the adapter uses compiler-version and availability checks so it builds on
Xcode 26.6 and 27.2 while the app's minimum stays iOS 17. Android is intentionally left out:
ML Kit's GenAI Prompt API graduated to 1.0.0 (GA) on 08/12/2026, after this task was scoped, so a
follow-up task can consider it.

## D-40 iOS Google sign-in button and browser flow (22/12/2026)

The button follows Google's sign-in branding guidelines: "Continue with Google", the "G" cut
unaltered from Google's own button images, their colours and iOS spacing, and Google Sans Medium.
The app bundles that one weight, cut down to basic Latin (21 kB, SIL Open Font Licence), which is
the one exception to the design language's "no bundled fonts" on iOS. It is Google's dark button on
paper and their light button on ink. After an account is refused, the next tap on the button opens a private
browser session, so the refused account is not chosen again. The Kit uses CryptoKit for the PKCE challenge, and
swift-crypto on Linux only, where CryptoKit does not exist.

## D-41 Privacy and terms pages from the repository documents (23/12/2026)

The API server publishes `/privacy` and `/terms` as server-rendered pages with no script, cookies
or outside requests. `docs/PRIVACY.md` and `docs/TERMS.md` are the only copy of the text: the
server reads them at start and the Docker image carries them, so there is no generated copy to go
stale. `server.yml` and `server-image.yml` run when either changes. `marked` (no dependencies of
its own) renders the Markdown, because the documents use tables and nested lists that are not worth
parsing by hand. The API now depends on `@fuelstride/design` for the pages' colours. Notes for the
owner live in `docs/OWNER_CHECKLIST.md`, not in the published text. The apps still link to their
old privacy addresses; pointing them here is a later task.

## D-42 Garmin with the person's own key (23/12/2026)

Garmin's Personal API lets a person read their own data with a key and no approval, so it sits
beside the business adapter behind `GARMIN_PERSONAL_API_ENABLED`, off by default because Garmin
allows it only for personal, non-commercial use. It was built from Garmin's published OpenAPI
document and Apache-2.0 Python client; no real account has been used.

- The key and access token are stored as a connection's refresh and access tokens, so encryption,
  disconnect and deletion are the existing ones.
- The server has to pull: 180 days at first, then every 3 hours (ARCHITECTURE §5.1). Garmin
  publishes no rate limits, so requests are few and spaced.
- Overnight HRV is stored as `hrv_rmssd_ms`. Garmin's schema does not name the measure; third-party
  descriptions say RMSSD.
- Weight, bone and muscle mass above 500 are read as grams, because the schema does not state
  every unit.
- Stress and heart rate series are not synced (no type, or not used). Sleep and weight entries
  deleted in Garmin are not removed here. A new key from a different Garmin account cannot be
  detected.
- Two sources are never added together for steps, active energy or sleep (ARCHITECTURE §3).

## D-43 The iPhone Garmin key screen (23/12/2026)

Garmin's key page opens in the in-app Safari sheet, as the AI key pages do, so the key screen stays
underneath while the person signs in and copies the key. The screen is a sheet over Connections or
onboarding and is the one place to connect, replace and disconnect a Garmin key, so disconnecting
can first say that the data synced from Garmin is deleted. The typed or pasted key is cleared
before the request is sent: after a failure the person pastes it again.

## D-44 Apple Health export import (23/12/2026)

In LiveContainer an app can never get HealthKit permission, so iPhone can also read the
`export.zip` from Apple's Health app. Android is not affected.

- **On the phone, through the ingest route.** The Kit reads the zip and `export.xml` as streams and
  sends ordinary records through `/v1/ingest/batch` as `apple_health`. No route or source was added.
- **Own readers.** The system's zlib inflates (no third-party package; zlib licence; a
  `systemLibrary` target that builds on Linux and in the app) with a small zip directory reader,
  which Foundation lacks. The XML reader is our own too: some iOS releases wrote a `DOCTYPE` that is
  not valid XML, which Foundation's `XMLParser` rejects, so the `DOCTYPE` is skipped unread. The
  data file is found by its root element, because its name is translated.
- **Amount.** The person chooses 90 days, 12 months (the default) or everything. Steps, active and
  resting energy and heart rate go as one figure an hour; the server reads no raw heart rate. A
  test year of 700 heart rate samples a day comes to 38,000 records in 78 requests, sent under 90 a
  minute (the server allows 120).
- **No duplicates.** An export has no UUIDs, so ids come from a record's kind, times and source, and
  an hourly figure's id from its metric and hour. Importing again replaces rows.
- **One count of a walk.** For each ten minutes the source with the most steps or energy wins. The
  HealthKit sync had the same fault (it sent every device's raw samples and the server adds them), so
  it now sends Health's merged hourly totals, and hourly heart rate averages, under the same ids, so
  an import and a later HealthKit sync replace each other's hours. Raw samples already synced stay
  stored; the daily summaries leave them out of any hour that has an hourly total. Hours never sent
  again keep the old, possibly doubled, raw figures.
- **Sleep.** Both paths build a night per source and day with the same id. A night comes from one
  source (ARCHITECTURE §3), and the server also counts overlapping sessions within that source once.
- **What can still be counted twice:** nothing that is summed. A resting heart rate, HRV, VO2 max,
  weight or body fat reading imported and later synced by HealthKit is stored twice; daily figures
  average it or take the latest. A workout is stored by each path and merged for display by the
  existing rule (same sport, start within 120 s, duration within 10%). With Garmin also connected
  (D-42), steps, active energy and a night's sleep come from one source, so what Garmin wrote into
  Apple Health is not added again.
- **Not sent:** heart rate is not used to fill in a workout's average where the export's workout has
  none, matching the HealthKit sync.

## D-45 Training load from heart rate, on one scale (23/12/2026)

No caller passed heart-rate limits to the load calculation and no connector sets a load, so every
session without an RPE counted as 0. A plan then told a regular runner they had no training history.

- **One context.** Resting heart rate is the 90 day median (default 60). Maximum is the higher of
  208 - 0.7 x age (Tanaka 2001; age 40 without a birth year) and the recorded workout maxima of the
  last year, spikes left out. No FTP is stored yet.
- **One scale (Banister TRIMP).** Session-RPE is multiplied by 0.4. Zone seconds, then an estimate
  from sport and duration, stand in when heart rate cannot. A source's 0 is ignored, and so is
  WHOOP's `load`, which is Day Strain (0 to 21).
- **Ratio of a new history.** Acute and chronic averages both start at 0 and fill at different
  speeds, so the acute:chronic ratio now corrects each for how full it is. Without this, six weeks of
  steady training read as ramping too fast and lowered readiness.
- **Ramp baseline.** A plan's first week builds on the last seven days, or the four-week weekly
  average when that is higher.
- **Withheld sources.** The plan is told a source's name when it holds sessions not shared with AI
  (including Strava, which never can be), so it does not claim there was no training.

## D-46 Servings are one person's; the grocery list feeds the household (23/12/2026)

A list bought for one person whatever `householdSize` said, and rounded every amount up to 50 g or
100 ml, so a teaspoon of paprika read as "100 ml".

- **A meal's `servings` is one person's portions.** The energy checks already multiply
  `perServing` by it against one person's targets, so it cannot also count people. Plans, targets and
  swaps are unchanged, and the meal-plan prompt now says so. Existing plans keep their meaning.
- **Multiplied once.** The server multiplies by `householdSize` when it builds a list. A recipe
  opened from a planned meal starts at the portions to cook; the meal card and its kilojoules stay
  one person's. Household members are assumed to eat the same portions.
- **Amounts, not packs.** A list shows what the recipes need in `tsp`, `tbsp`, `g`, `ml` or `each`.
  All were already in the contract, so installed apps decode it unchanged.
- **Estimates** still buy whole packs. An item with no price in its own unit is priced by weight, so
  a spoonful of paprika finds its jar.
- **Lists are a snapshot.** Changing household size rewrites nothing; make a new list. Lists that
  already exist are not migrated.
- **Not done:** a pantry amount is matched against each new list in full, as before, and a list made
  from a week already part cooked does not know what has been used.

## D-47 Targets use the synced weight; no plan is not rest (24/12/2026)

The owner chose both after testing with a realistic person.

- **Which weight.** The median of the last 7 days that have a believable synced reading, none older
  than 30 days; otherwise the profile's. The profile is never overwritten. One function decides it
  (`effectiveWeight` in core, `loadWeightedProfile` in the API) for targets, meal plans, training
  plans, the coach and MCP.
- **Believable.** 30 to 300 kg, not in the future, and within 25% of the profile weight, which
  stops pounds, grams and most other people on the scale. With fewer than 3 days of readings the
  limit is 10%. Two readings on one day give the one nearer the profile. The median drops a single
  odd reading and moves little with normal daily change. A real change of more than 25% since the
  profile was typed needs the profile updated. Without a profile weight only the 30 to 300 kg
  bounds apply.
- **Withheld sources.** Each caller reads weights through its own policy selector, so AI and MCP
  figures never come from a source not shared with them. They can therefore differ from the app's.
  The on-device coach reads the app's targets, so it leaves their amounts out when a weight could
  have come from a source not shared with AI. It judges that from Apple Health, the connections
  not disconnected and the sources of cached workouts; the phone is not told where a weight came
  from, so weight from a source that left no other trace (Health Connect on another phone with no
  workouts) is not noticed there. The server coach and MCP have no such gap.
- **Weight goal near its target.** The pace is now also limited to closing what is left over 4
  weeks. Without this a normal change either side of the goal swung the target between the full
  deficit and the full surplus. The limits on fast loss are unchanged.
- **No plan.** With no active training plan, a day with no training is "No plan", never rest: in the
  coach's and MCP's data (`no_plan`, with a note), the meal-plan prompt and both apps. The app
  contract is unchanged (`dayType` stays `rest`, which the installed apps decode), and the apps
  derive the label from whether there is an active plan. Its targets are the rest-day basis:
  resting energy plus daily activity and any weight goal change, with no training added. A recorded
  workout gives the day its own type.
- **Which weight is shown.** The apps are not told which weight was used, so the Fuel screen states
  the rule rather than the number.

## D-48 Stopping a training plan (24/12/2026)

- A plan is stopped by archiving it, the same state as a plan replaced by a new one, so no response
  gains a field or value that installed apps could not decode. Completed and skipped sessions and
  recorded training stay.
- Pending adjustments to the stopped plan are rejected in the same transaction. Left pending, they
  would sit on screen and fail when accepted. A card an app still shows answers "That proposal has
  already been decided."
- Pending new training plans, meal plans and grocery changes are left alone. Accepting a new training
  plan is how someone starts again.
- The accepted-proposal fallback for plans older than the plan tables applies only to people with no
  stored plan, so it cannot bring a stopped one back.
- Stopping needs a connection and is never queued. There is no undo.

## D-49 Changing the goal later (24/12/2026)

- **Which goal.** The goal in use is the active goal changed most recently, which targets, meal
  plans, the coach and MCP already worked from. The list route is newest-made first, so
  `GET /v1/goals/current` says which one it is. Extra active goals are kept and left alone.
- **Removing values.** `PATCH /v1/goals/:id` takes an optional `clear` list (`sport`,
  `targetDate`, `targetValue`): the apps' models leave a missing value out, so `null` could not say
  it. A change of kind without a new target value drops the old one, for installed apps too.
- **One form.** Both apps fill onboarding's form from the saved goal and send only what changed, so
  day lengths the form cannot show stay as they were until the days or minutes change.
- **Target weight.** Neither app asks for one. A weight goal that has one (made through the API)
  shows it and can drop it. The safe pace limits in `targets.ts` are unchanged.
- **Offline.** The saved goal is shown and cannot be changed; a goal change is never queued.

## D-50 This week's meals and next week's (25/12/2026)

- **One accepted plan per week.** Accepting next week's plan archived this week's. The unique index
  is now on `(user_id, week_start)` for active rows. `active` means accepted and not replaced, so
  no status value is added for the installed apps to fail on.
- **What accepting replaces.** The active plan starting in the same Monday-to-Sunday week, and any
  whose seven days are over. Not merely one sharing a day: a stored plan can start mid-week, and
  next Monday's must not take the rest of this week from it. Where their days overlap, the later
  start wins from its first day, and the apps end the earlier week's day strip there.
- **Which plan is current** is decided on reading, from the date in the person's time zone, so
  Monday needs no job. Covering today, else the next to start, else the last to end. The last case
  keeps the old behaviour: an old week stays on screen until there is a newer one.
- **A new route, `GET /v1/meal-plans/next`,** rather than a field, because the installed iPhone app
  rejects unknown fields. That app keeps showing this week after accepting next week's.
- **Migration.** Every user had at most one active plan, so the new index holds for existing rows
  and no data changes.

## D-51 Load real grocery prices (25/12/2026)

- **Figure.NZ format.** The importer reads the `Month, Item, Quantity, Measure, Value` CSV directly
  (as well as the older Infoshare and normalised shapes). For each item it takes the newest month
  that has a value; blank newer values fall back to the last month with a value. Quantities turn
  into prices per kg, per litre or each (`1 dozen` = 12 each, `6 pack` = 6 each, a pack of six
  150 g pottles = 900 g, `250ml, 6 pack` = 1500 ml). Takeaway and restaurant rows, quantity ranges,
  sizeless multipacks, chicken size numbers and duplicate pack sizes (the larger pack is used) are
  skipped and reported. Running the import again upserts by `(name, unit_price_basis)` so it is
  idempotent, and `--dry-run` parses and reports without connecting to the database.
- **Strict matching.** National averages match an ingredient only by the same normalised tokens or
  a small explicit alias table (`packages/core/src/grocery/matching.ts`). Loose Jaccard matches are
  refused for national averages: a wrong product's price is worse than no estimate (Tomato never
  takes tomato sauce, Apple never apple juice, Water never soft drink, Butter never peanut butter,
  Cream cheese never cream). Aliases cover clear name differences such as Butter → Salted butter,
  Milk → Standard homogenised milk, Spaghetti → Dried pasta, Wholegrain bread → Sliced
  wholegrain bread, Honey → Clover creamed honey, Peanuts → Salted blanched peanuts, Salad greens
  → Packaged leaf salad and Green-lipped mussels → Live mussels. Doubtful matches (brown rice to
  white rice, Edam cheese to mild cheddar, smoked salmon to canned salmon) are left without an
  estimate. Counted items sold by weight use their `grams`.
- **One production command.** The importer lives in `apps/api/src/statsNzPrices.ts` and
  `apps/api/src/cli/import-stats-nz-prices.ts`, so `npm run build` emits it into `apps/api/dist`
  and the production image runs it with node and no TypeScript tools:
  `docker compose exec -T api node apps/api/dist/cli/import-stats-nz-prices.js - < file.csv`
  (documented in `apps/api/scripts/README.md`). No response shape or enum changes; month is stored
  as `observedAt`, labelled `national_average` with the Stats NZ attribution in
  `docs/ATTRIBUTIONS.md`. The real CSV is never committed.

## D-52 Refuelling after a workout (25/12/2026)

- **What it says.** For two hours after a workout: carbohydrate, protein, fluid and a time to eat
  by. One hour when another demanding session is planned the same day. The engine is pure and in
  `packages/core/src/nutrition/refuel.ts`, so the apps, the coach and MCP give the same numbers.
- **From the sources.** Joint position of the Academy of Nutrition and Dietetics, Dietitians of
  Canada and ACSM (2016): with under 8 hours between sessions, 1 to 1.2 g/kg of carbohydrate an
  hour; 0.25 to 0.3 g/kg of protein in the first two hours, with no gain shown above 40 g; fluid at
  0.4 to 0.8 L an hour of exercise. ISSN position stand on nutrient timing (2017): 20 to 40 g of
  protein a serving.
- **Our own choices, inside those ranges.** Carbohydrate of 0.5, 0.75 or 1 g/kg for an easy,
  moderate or hard session, 0.5 for lifting, 0.2 more from 90 minutes, and 1.2 with a second
  session. Protein 0.3 g/kg. Fluid 400, 500 or 700 ml an hour. Floors of 25 g, 20 g and 250 ml, caps
  of 120 g, 40 g and 1 L, and never above a third of the day's target. With a day to recover the
  sources put the day's total first, so these are a good start to it and not a rule.
- **Light sessions** (easy under 60 minutes, moderate under 45, hard under 20) need nothing special:
  "your next meal covers it", with no amounts.
- **Effort** comes from load an hour, so heart rate or a rating decides. With neither, the sport
  does, and an unmeasured run counts as moderate.
- **Weight not known.** The amounts use 65 kg and the card says so. Under 18 there is no guidance, as
  for targets. Nothing in it is medical advice, and it gives no amount for sweat lost.
- **The next meal** is judged by its usual time of day, since a plan has no clock times. It covers
  the refuel at 90% of the carbohydrate and protein. A meal that falls short, or none in time, offers
  the coach.
- **A new route, `GET /v1/nutrition/refuel`,** rather than fields on an existing answer, because the
  installed iPhone app rejects unknown fields.
- **"I've eaten" stays on the phone.** Neither the server nor the apps record meals eaten, and one
  tap is no reason to start. It is a time, not a workout id, so it holds when two records of a
  workout are merged. A second phone still shows the card until the window passes.
- **MCP** needs both `read:nutrition` and `read:training`, because the answer names the workout. The
  coach and MCP read workouts through their own source policies, so neither hears about a Strava one.
- **Done means done.** Any finished workout counts on Today, planned or not, unless a session is
  still to come. "Done. Refuel." is now said only while there is something to refuel with.
- **Not covered.** A session marked done with no recorded workout has no finish time, so it gets no
  card. The on-device iPhone coach does not read the refuel numbers.

## D-53 The weekly review (25/12/2026)

- **What it is.** One finished Monday-to-Sunday week in three or four plain findings, each with its
  number, and one suggestion for the week ahead. Rules in `packages/core/src/review/weekly.ts` choose
  and word them; no AI is involved. The apps, the coach and MCP therefore say the same.
- **When.** It appears at the start of Monday in the person's time zone. It is worked out on each
  read and never stored, so a workout that syncs late still counts. There is none for a week still
  going, or before the person's first record. Past weeks stay reachable.
- **How findings are ranked.** A quiet week, then a jump in training load, a first week, low
  readiness, every session done, the rest of the training, then weight, meals and groceries. Weight
  ranks higher for someone with a weight goal. The jump uses the ramp limit the app already had (a
  load ratio above 1.3). Within 10% of the last four weeks is steady. Readiness is good from 70 and
  low under 50, and needs three scored days. Fitness needs 28 days of history. A week with no
  sessions and under three days of recovery data is quiet, and is not told what it missed.
- **No blame.** A figure is left out where it would read as blame, sessions not done are not counted
  aloud, and there are no streaks.
- **Which numbers count.** Sessions count against the plan in force that week, and those moved to
  another day are not counted as planned. Recordings under 10 minutes are ignored. Groceries are the
  prices on receipts saved that week, else the estimate for that week's list: neither is a bank
  record. Strava data is kept for seven days, so an earlier week can lose it.
- **The suggestion** is only on the newest review and always leads to something the app already does:
  planning the week's meals, or the coach with a question ready in its message box. The person sends
  it, and any plan change still comes back as a proposal.
- **A new route, `GET /v1/insights/weekly-review`,** rather than fields on an existing answer, because
  the installed iPhone app rejects unknown fields. `rule` is an open string for the same reason.
- **Where it lives.** On Today under the readiness tiles until it is opened, so readiness stays the
  obvious thing. After that in Train, above the trends, since most of it is about training and Train
  already looks back. "Opened" is kept on the phone, like "I've eaten"; a second phone shows it again.
- **MCP** needs all four read scopes, because the answer covers training, recovery, nutrition and
  groceries. The coach and MCP each read through their own source policy, so their review can differ
  from the app's when some data may not be shared with them.

## D-54 Fitness, fatigue and form come from the server; health trends (26/12/2026)

Replaces D-20. `GET /v1/insights/fitness?from&to` returns the server's daily fitness (42-day
load), fatigue (7-day load) and form (fitness minus fatigue). It is a route of its own because
installed apps decode strictly: a new field on `/v1/insights/training` would break their Train
screen. The iPhone's own derivation is gone and both apps draw the server's numbers for the last
six weeks.

The numbers match what the iPhone showed for anyone whose training all falls inside those six
weeks (tested against the old formula). With older training they are higher: the iPhone started
both averages at zero 42 days ago, while the server runs them from the first recorded workout.
Fitness, the slower average, moves most.

Weight, sleep and HRV trends are drawn from `GET /v1/daily` over the last year, with a range of
4 weeks, 3 months or 1 year. Days without a reading are gaps. Sleep and HRV need seven recorded
days in the year before they are drawn, weight two.

iPhone's `TrendChart` now scales from the lowest to the highest value, as its labels say and as
Android does, and writes the first and last dates under the chart.

## D-55 Moving a planned session (26/12/2026)

`PATCH` on a planned session already accepted `date`, with no limits. It now has them, and a new
route, `GET /v1/plans/:id/workouts/:workoutId/move-options`, gives the apps the days allowed (a
route of its own because the installed iPhone app rejects unknown fields). That app never sends
`date`, so it is not affected.

- **Only a session still to come.** Done and skipped sessions stay where they are.
- **Within its own plan week** (seven days from the plan's start, which need not be Monday to
  Sunday). The week's planned load belongs to the whole week and sessions carry no load of their
  own, so a session leaving its week could not take load with it. This also keeps it inside the plan.
- **Today or later.** A session missed earlier in the week can still be caught up.
- **A free day only.** Refused rather than stacked or swapped: a stacked day can exceed the time the
  goal allows, and a swap moves a session the person did not ask about.
- **No hard sessions back to back**, and the week keeps a rest day, as plan validation requires. The
  goal's usual training days are not enforced: a move is for when life differs from the usual.
- **The status stays `planned`.** `moved` means the session no longer counts on any day. A session
  moved onto today is marked done at once if today's recorded training matches it.
- **Undo** moves it straight back, even to a day that has passed. The server remembers the day it
  came from (`planned_workouts.moved_from`, never returned).
- **Online only.** A move is never queued, because it may be refused by the time it is sent.
- Fuel targets are worked out from the plan on each read, so both days follow at once. Meals already
  planned stay as they are.

## D-56 Catch-up fixes: ended sessions, clean-up, privacy page, readiness (28/12/2026)

- **Ended session (Android).** The session store records a sign-out the person asked for. No tokens
  without that record means the session ended, so the app goes back to sign in and says why, also
  after a restart. As on iPhone, onboarding carries on from sign in.
- **Retention purge.** One is queued 30 seconds after the server starts, unless one is waiting or
  was queued in the last hour, so restarts neither skip nor pile up clean-ups.
- **Privacy link.** Both apps and the store listings point at the page the server publishes (D-41).
- **Readiness is unchanged.** An average day with a full night's sleep scores 62, not 50: sleep is
  scored against need, so meeting it is good rather than middling. The comment was wrong. A measure
  with no reading still counts as average, and the apps now say so under the drivers (iPhone
  already wrote "No reading"). The API is unchanged.
