# Fuelstride

Training and food, planned together. Fuelstride gathers your workout and recovery data from the
sources you already use (Apple Health, Health Connect, and cloud services such as Oura, WHOOP,
Polar, Withings, Garmin and Strava), and gives it to AI agents that build a training plan, a meal
plan and a grocery list for the goal you set. Groceries are modelled for New Zealand supermarkets.

- **Native apps**: SwiftUI on iOS and Jetpack Compose on Android, in a design language that
  crosses Material You with Liquid Glass (`docs/DESIGN_LANGUAGE.md`).
- **Server**: TypeScript (Hono, Postgres), with the Claude or Gemini API for the coach and plan
  generators (the operator chooses one and people can add their own key), and an MCP endpoint so
  your own agents can read your data with a token you control.
- **Your data, your rules**: health data reaches a model only with your consent, each source's
  terms are enforced in code, and you can export your data and delete your account. The draft
  privacy policy is `docs/PRIVACY.md` and the terms are `docs/TERMS.md`; the server publishes them
  at `/privacy` and `/terms`.

## Screenshots

These are the Android reference renders from the screenshot tests in
`android/app/src/test/screenshots` in dark mode (ink), one per tab (run
`./gradlew recordRoborazziDebug` to refresh them). Both apps ship design language version 2 across
onboarding, the five tabs and Settings. The store submission packs for both platforms are in
`docs/store/android` and `docs/store/ios`, with the iOS rendered screens and UI test captures
refreshed from the iOS workflow artifacts.

| Today                                                                                                           | Train                                                                                                           | Fuel                                                                                                          | Shop                                                                                                          | Coach                                                                                                           |
| --------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------- |
| <img src="android/app/src/test/screenshots/today-first-screen-dark.png" width="180" alt="Android Today screen"> | <img src="android/app/src/test/screenshots/train-content-done-dark.png" width="180" alt="Android Train screen"> | <img src="android/app/src/test/screenshots/fuel-fuel-content-dark.png" width="180" alt="Android Fuel screen"> | <img src="android/app/src/test/screenshots/shop-list-content-dark.png" width="180" alt="Android Shop screen"> | <img src="android/app/src/test/screenshots/coach-conversation-dark.png" width="180" alt="Android Coach screen"> |

The design brief's reference mock-ups (not app screenshots) are in `docs/design/reference/`.

## What is in the repository

| Path                   | What it is                                                                                                                    |
| ---------------------- | ----------------------------------------------------------------------------------------------------------------------------- |
| `apps/api/`            | Hono 5 API on Node 22, Drizzle + Postgres. Routes under `/v1`, `/mcp`, and `/healthz`, `/readyz`.                             |
| `packages/core/`       | Zod schemas and API contracts, pure domain logic (training analytics, nutrition, grocery estimates), source policies. No I/O. |
| `packages/connectors/` | Cloud provider adapters (Oura, WHOOP, Polar, Withings, Google Health, Garmin, Strava) and FIT/GPX/TCX file import.            |
| `packages/ai/`         | Claude and Gemini integration: coach, training and meal plan generators, receipt reader (tested with fakes).                  |
| `contracts/`           | Generated OpenAPI document and golden JSON fixtures (`npm run contracts`).                                                    |
| `design/`              | Token source and generator for the Kotlin and Swift design tokens (`npm run tokens`).                                         |
| `android/`             | Kotlin, Jetpack Compose, Material 3 app (`nz.fuelstride.app`).                                                                |
| `ios/`                 | Swift 6, SwiftUI app plus the pure-Swift `FuelstrideKit` package.                                                             |
| `docs/`                | Architecture, decisions, plan, design language, runbook, privacy, terms, owner checklist, attributions and research.          |
| `.github/workflows/`   | CI for the server, Android, iOS and the server image.                                                                         |

See `docs/ARCHITECTURE.md` for how the pieces fit together and `docs/DECISIONS.md` for the choices
behind them. `AGENTS.md` has extra notes for AI agents working in this repository.

## How to run it

### Prerequisites

- **Server:** Node 22 (`.nvmrc`), npm 10+, and Docker with Compose if you want the containers or a
  local Postgres.
- **Android:** JDK 21 and Android SDK platform 36 with build-tools 36.0.0. There is no emulator
  required for the checks; use Android Studio or an emulator to run the app by hand.
- **iOS:** macOS with Xcode 26.6 or 27.2, XcodeGen and SwiftLint. This Linux environment cannot
  build the iOS app target.

### Server and database

#### Option A: both containers with Docker Compose (quickest)

From the repository root:

```sh
{
  printf 'POSTGRES_PASSWORD=%s\n' "$(openssl rand -hex 16)"
  printf 'JWT_SECRET=%s\n' "$(openssl rand -base64 48)"
  printf 'TOKEN_ENCRYPTION_KEY=%s\n' "$(openssl rand -hex 32)"
  # Local sign-in: the logging sender writes the 6-digit code to the API log.
  # Do not use EMAIL_PROVIDER=log on a public server.
  printf 'EMAIL_PROVIDER=log\n'
} > .env
chmod 600 .env
docker compose up -d --build
curl -fsS http://localhost:8787/healthz
curl -fsS http://localhost:8787/readyz
```

Both should print `{"status":"ok"}`. Migrations and the seed recipe library are applied when the
API starts. Read a local sign-in code with `docker compose logs api | grep 'email'` (the email
address is masked; the code is in the message text). To enable AI features add
`ANTHROPIC_API_KEY=...` to `.env` and run `docker compose up -d --force-recreate api`.

For a public deployment, provider credentials, webhooks, backups and key rotation, follow
`docs/RUNBOOK.md`.

On an iPhone that supports Apple Intelligence (iOS 26 or later), the Coach tab also works without
any AI key at all: when no personal key or server key is configured and AI processing consent is
on, it falls back to Apple's Foundation Models framework on the phone. The conversation and the
data summary stay on the phone, are never sent to the server, and are deleted on sign-out or
account deletion. Android does not build this fallback yet (ML Kit's GenAI Prompt API reached
version 1.0.0, generally available, on 08/12/2026).

#### Option B: hot-reload development server

Start Postgres on localhost and run the API with `tsx watch`:

```sh
npm ci
docker run --rm -d --name fuelstride-postgres \
  -e POSTGRES_DB=fuelstride -e POSTGRES_USER=fuelstride -e POSTGRES_PASSWORD=fuelstride \
  -p 5432:5432 postgres:18-alpine

DATABASE_URL=postgres://fuelstride:fuelstride@localhost:5432/fuelstride \
JWT_SECRET=local-development-only-jwt-secret-change-me-now \
TOKEN_ENCRYPTION_KEY=0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef \
EMAIL_PROVIDER=log \
npm run dev --workspace=@fuelstride/api
```

The API listens on `http://localhost:8787`. In development `EMAIL_PROVIDER` defaults to `log`; add
`ANTHROPIC_API_KEY` to the command to try the coach and generators. Stop the database with
`docker rm -f fuelstride-postgres`.

#### Server checks and scripts

```sh
npm run verify                                  # format, lint, types, tests, build, contracts/tokens
npm run test --workspace=packages/core          # tests for one workspace
npm run contracts                               # regenerate contracts/ from packages/core
npm run tokens                                  # regenerate Kotlin/Swift design tokens from design/
npm run db:generate --workspace=@fuelstride/api # generate a Drizzle migration after schema edits
npm run prices:import --workspace=@fuelstride/api -- /path/to/stats-nz-prices.csv
npm run prices:report --workspace=@fuelstride/api -- /path/to/stats-nz-prices.csv
```

In a deployed container, run the compiled importer with no dev tools needed:

```sh
docker compose exec -T api node apps/api/dist/cli/import-stats-nz-prices.js - < /path/to/figure-nz-weighted-average-prices.csv
```

API tests use PGlite in-process, so they need no database or Docker. The Stats NZ import command,
CSV shapes, dry run and skip report are described in `apps/api/scripts/README.md`.

### Android app

From `android/`:

```sh
echo "sdk.dir=$HOME/android-sdk" > local.properties   # use your SDK path; git-ignored
export JAVA_HOME=$HOME/opt/jdk-21                    # JDK 21
./gradlew check assembleDebug                        # lint, detekt, ktlint, tests, screenshots, build
./gradlew installDebug                               # install on a connected emulator or device
```

Or open the `android/` folder in Android Studio with JDK 21 and run the `app` configuration. The
debug APK is written to `android/app/build/outputs/apk/debug/app-debug.apk`. Screenshot reference
images live in `android/app/src/test/screenshots`; update them with `./gradlew recordRoborazziDebug`
and look at them before committing.

The debug build points at `http://10.0.2.2:8787` (the emulator's route to the host). Override it
with `-Pfuelstride.apiUrl=https://api.example.test` (for example
`./gradlew assembleDebug -Pfuelstride.apiUrl=https://api.example.test`).

Debug builds allow plain HTTP only to `10.0.2.2`, `localhost` and `127.0.0.1` through a debug-only
network security config, so the emulator can reach the local server. Release builds block cleartext
traffic and use `https://fuelstride.marcusball.nz`. With a hosted HTTPS API instead, set
`-Pfuelstride.apiUrl`.

### iOS app

Requires macOS. From `ios/`:

```sh
brew install xcodegen swiftlint
xcodegen generate
open Fuelstride.xcodeproj
```

Choose an iPhone simulator and run the `Fuelstride` scheme, or from the command line:

```sh
xcodebuild test -project Fuelstride.xcodeproj -scheme Fuelstride \
  -destination 'platform=iOS Simulator,name=iPhone 17'
```

Use any available iPhone simulator from `xcrun simctl list devices available`. The API base URL is
set in `ios/Config/Shared.xcconfig` (default `http://localhost:8787`, which the simulator can reach
on the host); change it for a device or hosted server. Never commit the generated `.xcodeproj`.

The pure-Swift Kit tests and SwiftLint also run here on Linux:

```sh
docker run --rm -v "$PWD/ios/FuelstrideKit":/pkg -w /pkg swift:6.4.4 swift test
docker run --rm -v "$PWD/ios":/work -w /work ghcr.io/realm/swiftlint:latest lint --strict --quiet --config .swiftlint.yml
```

The app target is built and tested by the push-only `.github/workflows/ios.yml` workflow on
GitHub's macOS runner (or the owner's Mac when the `IOS_RUNNER` variable is set). It must stay
push-only.

## Integration status

Everything below matches the code in this tree on 25/12/2026. Features that need an operator key or
approval are deliberately switched off, not faked: the server logs one warning per disabled feature
at startup and its routes answer `503 feature_unavailable`. `docs/OWNER_CHECKLIST.md` lists the
accounts and approvals the owner still has to provide.

| Integration                                                                | What works now                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  | Honest limits / what it needs                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| -------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Apple Health (HealthKit)**                                               | iOS sync reads workouts, heart rate, resting HR, HRV, sleep, steps, VO2 max, weight, body fat and energy; anchored incremental sync with deletions, background delivery and background refresh; onboarding permission and Settings connect/sync. Pure mapping and sync logic are tested in `FuelstrideKit`. iOS can also read the `export.zip` from Apple’s Health app (onboarding, Settings › Connections or file import), on the phone, where the permission cannot be asked, as in LiveContainer.                                                                                                                            | Needs Apple Developer signing and HealthKit capability on a real build; the app target is not built on this Linux machine. App Store listing and review notes are in `docs/store/ios`; the unsigned Release archive is built by the iOS workflow. The export import is tested with invented exports, not yet with a real one.                                                                                                                                                                                                                                                                                             |
| **Health Connect**                                                         | Android reader, incremental changes-token sync with deletion propagation, outbox batches, WorkManager periodic/foreground sync; Settings shows status, requests permission and syncs now.                                                                                                                                                                                                                                                                                                                                                                                                                                       | The onboarding "Connect sources" step is still wired to `UnavailableHealthConnectPermissionReader`, so permission is requested from **Settings › Connections**, not during onboarding, in this build. Needs Play Console health declarations and a real device/emulator with Health Connect.                                                                                                                                                                                                                                                                                                                              |
| **File import (FIT/GPX/TCX)**                                              | `POST /v1/imports/file` parses files server-side and queues upsert; both apps can pick and upload a file. Works without operator keys.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          | Large Garmin bulk exports are not tested end to end; each file is uploaded by the API's 1 MB default body limit unless `BODY_LIMIT_BYTES` is raised.                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| **Oura, WHOOP, Polar, Withings**                                           | Adapters (OAuth, PKCE where supported, incremental fetch, token refresh, webhooks, mapping), connection routes, encrypted token storage and sync jobs. Apps list a provider only when its server credentials are set.                                                                                                                                                                                                                                                                                                                                                                                                           | Off until the operator registers each app and sets `<PROVIDER>_CLIENT_ID`/`_CLIENT_SECRET`. Live provider calls are not verified against real accounts here; adapter tests use recorded/invented fixtures. Polar needs `POLAR_WEBHOOK_SECRET` for webhooks; Oura needs `OURA_WEBHOOK_VERIFICATION_TOKEN` to create its webhook subscription.                                                                                                                                                                                                                                                                              |
| **Google Health**                                                          | Adapter with the three restricted read scopes and mapping; connection flow.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     | Operator opt-in (`GOOGLE_HEALTH_*` unset by default) and restricted-scope verification plus a Google security assessment are required before real users. Needs the in-app disclosure Google requires.                                                                                                                                                                                                                                                                                                                                                                                                                     |
| **Garmin**                                                                 | Adapter with OAuth 2 PKCE, webhook verification, push mapping and ping/pull fetch, "Garmin" attribution on records and connection policy note; never served over `/mcp` or external agents. Separately, a person can connect with their own Garmin Connect Personal API key, pasted on iPhone; the server pulls their data.                                                                                                                                                                                                                                                                                                     | Operator opt-in: needs Garmin Connect Developer Program approval. The operator must confirm the pull endpoint paths in `packages/connectors/src/garmin/endpoints.ts` against the approved portal and confirm the agreement permits the AI consent toggle. Starter is push-only; history needs Enterprise. Brand guidelines require the Garmin logo/device model check before launch. The personal key is off until the operator sets `GARMIN_PERSONAL_API_ENABLED=true`, is for personal, non-commercial use only, has no Android screen. The owner has connected a real account from an iPhone; tests use invented data. |
| **Strava**                                                                 | OAuth adapter, incremental activity fetch, rate-limit header parsing, webhook challenge/events, mapping. Display only: policy forbids AI use and external agents, hides records after 7 days, and a daily purge job deletes them.                                                                                                                                                                                                                                                                                                                                                                                               | Operator opt-in; needs a Strava API app. A new app can connect only one athlete until upgraded/reviewed. AI consent never includes Strava data.                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| **Claude and Gemini AI (coach, training plan, meal plan, receipt reader)** | `packages/ai` and API jobs/routes with per-user AI consent and policy filters; Claude and Gemini sit behind the same interfaces; coach streams over SSE with tool calls and creates proposals; generators validate output; receipts are read then the staged image is deleted. Tests inject fakes.                                                                                                                                                                                                                                                                                                                              | Operator chooses `FUELSTRIDE_AI_PROVIDER` (`anthropic` default, or `gemini`) and sets `ANTHROPIC_API_KEY` or `GEMINI_API_KEY`; people can add their own encrypted key in Settings (`/v1/settings/ai`). Defaults are `claude-opus-5-5` (`FUELSTRIDE_AI_MODEL`) and `gemini-helium` (`FUELSTRIDE_GEMINI_MODEL`). Receipt reading needs an operator or personal AI key.                                                                                                                                                                                                                                                      |
| **Google sign-in**                                                         | Sign-in through the server in a browser sheet (authorization code flow with PKCE), limited to `AUTH_ALLOWED_EMAILS`. Both apps offer it when the server has it on.                                                                                                                                                                                                                                                                                                                                                                                                                                                              | Off until `GOOGLE_SIGNIN_CLIENT_ID`, `GOOGLE_SIGNIN_CLIENT_SECRET`, `PUBLIC_URL` and (in production) the list are set. Tests use a fake Google; the owner has signed in with Google on an iPhone.                                                                                                                                                                                                                                                                                                                                                                                                                         |
| **iPhone on-device coach (Apple Foundation Models)**                       | iPhone-only fallback for the Coach tab when no personal or server AI key is set: Apple Intelligence availability checks, streamed replies over the phone's synced local cache (readiness, this week's training, today's fuel and meals, shopping list), the same consent and source-policy filter (Strava excluded), measured context trimming with a fresh session and visible summary notice, read-only cannot-do answers with Connect an AI, and phone-only storage deleted on sign-out and account deletion. Logic is tested in `FuelstrideKit` on Linux with a fake model; a framework runtime sits behind a Kit protocol. | The Mac simulator runner does not have Apple Intelligence, so tests use a fake model and real on-device answers were not exercised here; try it on an eligible iPhone signed in with AI consent on. The on-device coach is read-only and cannot change plans, meals or lists. Android is intentionally not built yet; ML Kit GenAI Prompt API `1.0.0` reached GA on 08/12/2026.                                                                                                                                                                                                                                           |
| **Email sign-in**                                                          | Passwordless 6-digit email codes (10-minute expiry, 5 attempts, HMAC-hashed at rest), short-lived access JWT and rotating refresh tokens. `EMAIL_PROVIDER=log` is for development.                                                                                                                                                                                                                                                                                                                                                                                                                                              | In production email is off until `EMAIL_PROVIDER=resend`, `RESEND_API_KEY` and `EMAIL_FROM` are set (Resend HTTP API). Never use `log` in production.                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| **MCP server and personal access tokens**                                  | `POST /mcp` Streamable HTTP server with scoped bearer tokens (`read:training`, `read:recovery`, `read:nutrition`, `read:grocery`), seven read tools, tokens stored hashed and shown once, revocable; reads filtered by AI consent and never include Strava or Garmin.                                                                                                                                                                                                                                                                                                                                                           | Available without optional keys once signed in. Tool responses and token management are tested with the MCP SDK test client.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| **Grocery estimates and receipts**                                         | Own price book (manual prices and confirmed receipt lines), labelled Stats NZ national-average fallback via the operator import script, `PriceFeed` port (no feed configured), retailer search deep links; no supermarket scraping.                                                                                                                                                                                                                                                                                                                                                                                             | National averages are absent until the operator runs the Stats NZ CSV import. Receipt scanning needs an operator or personal AI key. Woolworths NZ online was unavailable when researched (08/12/2026); deep links open the retailer's site as it is.                                                                                                                                                                                                                                                                                                                                                                     |
| **Recipe library and nutrition**                                           | Nutrition targets from the Nutrient Reference Values; seed recipe library with deterministic allergen/diet checks; FOODfiles loader exists for operator-supplied data.                                                                                                                                                                                                                                                                                                                                                                                                                                                          | The committed seed recipes use Fuelstride's own rounded reference values, not FOODfiles data (`apps/api/src/jobs/meals/foods.ts`). The About screen credits FOODfiles; see `docs/ATTRIBUTIONS.md` for the pre-launch decision.                                                                                                                                                                                                                                                                                                                                                                                            |
| **Apps' release packaging**                                                | CI runs the server checks, Android `check assembleDebug bundleRelease` and the iOS unit, UI and archive jobs; design language v2 is on every screen of both apps. Store submission packs are in `docs/store/android` and `docs/store/ios`, and release 0.5.0 publishes an Android debug APK and unsigned iOS IPAs from the tagged commit.                                                                                                                                                                                                                                                                                       | Store submission still needs the accounts, signing and public URLs in `docs/OWNER_CHECKLIST.md`. The iOS IPA is unsigned, so it cannot be installed and Apple Health needs a signed build with the HealthKit entitlement. This Linux machine cannot build the iOS app target.                                                                                                                                                                                                                                                                                                                                             |

## Documentation

- [Architecture](docs/ARCHITECTURE.md) — system contract and API surface.
- [Decisions](docs/DECISIONS.md) — choices and why.
- [Plan](docs/PLAN.md) — tasks and progress.
- [Design language](docs/DESIGN_LANGUAGE.md) — version 2, "Two energies".
- [Runbook](docs/RUNBOOK.md) — deploying and operating the API.
- [Privacy policy](docs/PRIVACY.md) and [terms](docs/TERMS.md), published at `/privacy` and `/terms`.
- [Owner checklist](docs/OWNER_CHECKLIST.md) — accounts, keys, approvals and attributions.
- [Attributions](docs/ATTRIBUTIONS.md) — FOODfiles, Stats NZ, provider brand rules, open source.
- [Changelog](CHANGELOG.md) — releases and known limits.
- [Contributing](CONTRIBUTING.md) and [Security](SECURITY.md).

## Licence

MIT. See `LICENSE`.
