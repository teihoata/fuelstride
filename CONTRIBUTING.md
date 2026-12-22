# Contributing to Fuelstride

Fuelstride is a native iOS app, a native Android app and a TypeScript server. The contract is in
`AGENTS.md`, `docs/ARCHITECTURE.md`, `docs/DESIGN_LANGUAGE.md` and `docs/PLAN.md`. Read
`docs/ARCHITECTURE.md` before changing code, `docs/DESIGN_LANGUAGE.md` before changing UI, and
`docs/DECISIONS.md` to see why things are the way they are. If you must depart from the contract,
change the document in the same pull request and add a decision entry.

## Get set up

Requirements:

- **Server:** Node 22 (`.nvmrc`), npm, and Docker if you want Postgres in a container.
- **Android:** JDK 21, Android SDK platform 36 and build-tools 36.0.0. Create
  `android/local.properties` with `sdk.dir=/absolute/path/to/android-sdk` (it is git-ignored).
- **iOS:** macOS with Xcode 26.6 or 27.2, XcodeGen and SwiftLint (`brew install xcodegen swiftlint`).
  The generated `Fuelstride.xcodeproj` is never committed.

From the repository root:

```sh
npm ci
npm run verify
```

`npm run verify` runs format check, lint, type check, tests, build, contract freshness and design
tokens. To run one workspace's tests: `npm run test --workspace=packages/core`.

To run the server, app and database locally, follow the README's
[How to run it](README.md#how-to-run-it). API tests use PGlite in-process, so they need no
database or Docker.

## Make a change

### Server (`apps/api`, `packages/*`, `contracts/`, `design/`)

- Keep the dependency direction `core` ← `connectors`, `ai` ← `api`. `core` imports only `zod`.
- Do not invent API routes, fields or enum values. They come from `packages/core` and `contracts/`.
- **Contract changes are one unit.** If you change a schema in `packages/core`, run
  `npm run contracts` and commit `contracts/`. If that breaks either app's contract tests, update
  the hand-written models and API client in both `android/` and `ios/` in the same pull request.
  Never merge a contract change that leaves an app's contract tests red.
- After changing `design/`, run `npm run tokens` and commit the generated Kotlin and Swift files.
- After changing `apps/api/src/db/schema.ts`, run `npm run db:generate --workspace=@fuelstride/api`
  and `npx prettier --write apps/api/drizzle/meta` (drizzle-kit writes its snapshots unformatted),
  then commit the migration and snapshot. Never edit an applied migration; add a new one.
- Claude API code follows `docs/ARCHITECTURE.md` §6. Tests never call the real API: inject the
  client and use the fakes in `packages/ai/src/testing`.
- TypeScript is strict with `noUncheckedIndexedAccess`; no `any`, `@ts-ignore` or non-null
  assertions outside tests. Parse external input with Zod at the boundary. Warnings are errors.
- Never log or return another user's data; every query for a user-owned resource is scoped to the
  session user, and health reads for AI or external agents go through the policy filters in
  `apps/api/src/data/policy.ts`.

### Android (`android/`)

- From `android/`, run `./gradlew check assembleDebug` (lint, detekt, ktlint, unit tests, screenshot
  tests and the debug build). Use `./gradlew recordRoborazziDebug` to update reference images and
  look at them before committing.
- Kotlin has explicit API mode in `:core` and `:design`, warnings as errors, detekt and ktlint, and
  no `!!`.
- There is no emulator in CI; verify UI with Robolectric and Roborazzi screenshots.
- Run one Gradle build at a time. Agents on the owner's machine should use `fs-gradle` instead of
  `./gradlew` (see `AGENTS.md`).

### iOS (`ios/`)

- Never commit an `.xcodeproj`; it is generated from `ios/project.yml` by XcodeGen.
- Keep platform-only code (HealthKit, Keychain, SwiftData, SwiftUI) in the app target behind a
  protocol defined in `FuelstrideKit`, and put pure logic and its tests in the Kit where possible.
- Lint and test the Kit locally:

  ```sh
  docker run --rm -v "$PWD/ios":/work -w /work ghcr.io/realm/swiftlint:latest lint --strict --quiet --config .swiftlint.yml
  docker run --rm -v "$PWD/ios/FuelstrideKit":/pkg -w /pkg swift:6.4.4 swift test
  ```

- The full app target builds on macOS (`xcodegen generate`, then `xcodebuild test` on an iPhone
  simulator) and in the push-only `ios.yml` workflow. Push your branch to let GitHub's macOS runner
  build and test the app target; code must build on Xcode 26.6 and 27.2. Fix SwiftLint and Kit test
  failures locally before pushing so a run is not wasted.
- Swift 6 strict concurrency, warnings as errors, SwiftLint strict, no force unwraps or `try!`
  outside tests.

## Rules for data, text and dependencies

- **Never commit secrets, tokens, real personal data or real health data.** Fixtures and tests use
  invented values. Sign-in codes, API keys and passwords are read from environment variables or a
  secret store, never committed. Report security problems privately as described in `SECURITY.md`.
- Use metric units and kilojoules (kcal is a display option), dates `dd/mm/yyyy` in UI and
  `YYYY-MM-DD` in storage, time zone `Pacific/Auckland`, `en-NZ` spelling, and NZ dollars as integer
  cents including GST.
- User-facing text is plain and specific. Make no medical claims; the coach and generated plans are
  coaching help, not medical advice. Do not invent placeholder screens, fake data in shipped paths
  or commented-out code. A `TODO` needs a reason.
- Add a dependency only when it earns its place, and say why in the pull request. Look up the
  current stable version and documentation before using an API; never guess a version or
  signature. Do not use alpha or beta releases unless `docs/PLAN.md` names one.
- When you add a dependency, dataset or third-party integration, update `docs/ATTRIBUTIONS.md`.

## Tests, docs and pull requests

- Write tests with the code. Run the checks for the part you touched before opening or updating a
  pull request, and fix every warning: warnings are errors here. Do not run the whole suite to check
  a small docs change; run the relevant workspace or build.
- If a change makes a statement in `README.md` or `docs/` untrue, update the doc in the same pull
  request. `docs/` is part of the product contract.
- Keep each pull request inside its task's scope in `docs/PLAN.md`. Other tasks run in parallel;
  if you need something from another area, build against the contract and note it instead of
  editing their files.
- Commit in small steps with clear imperative messages ("Add training load calculation"). One
  pull request per task.
- Before a release, check `docs/OWNER_CHECKLIST.md` for the accounts, keys, approvals and
  attributions only the owner can supply.

## Reporting a problem

- **Security:** follow `SECURITY.md` (private vulnerability reporting; never include real data).
- **Bugs and ideas:** open an issue with what you expected, what happened, the part affected and
  how to reproduce it with invented data. Do not post health data or secrets in an issue.
