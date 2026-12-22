# Notes for agents working in this repo

Fuelstride is a native iOS app, a native Android app and a TypeScript server. Read
`docs/ARCHITECTURE.md` before you write anything, `docs/DESIGN_LANGUAGE.md` before any UI, and your
task's section of `docs/PLAN.md`. They are the contract. If you must depart from them, change the
document in the same pull request and add an entry to `docs/DECISIONS.md`.

## Rules for every task

- Stay inside your task's scope (the paths listed in `docs/PLAN.md`). Other tasks run in parallel
  in other folders. If you need something from another task's area, build against the contract in
  the docs and note it in your summary; do not write it for them.
- Do not invent API routes, fields or enum values. They come from `packages/core` and
  `contracts/`. If one is missing or wrong, fix it in core, regenerate the contracts, and say so.
- A contract change is one unit. The Android and iOS checks run whenever `contracts/` changes,
  because both apps test that they decode every fixture and cover every route. If your change to
  `contracts/` makes those tests fail, update the hand-written models and API client in both apps
  in the same pull request (this is the one case where you work outside your task's folders; keep
  it to the models and client for what you changed). Never merge a contract change that leaves an
  app's contract tests red.
- Library versions here are newer than your training data. Look up the current stable version and
  its documentation (npm, Google Maven, Maven Central, Apple and Android developer docs) before
  using an API. Never guess a version or a signature. Do not use alpha or beta releases unless the
  plan names one.
- Add a dependency only when it earns its place, and say why in the pull request.
- Write tests with the code. Run the checks for the part you touched (below) before you say you are
  finished, and fix every warning: warnings are errors here.
- No placeholder screens, fake data in shipped code paths, commented-out code, or `TODO` without a
  reason. If something cannot be finished, stop and say exactly what is missing.
- Never commit secrets, tokens, real personal data or real health data. Fixtures are invented.
- Commit in small steps with clear messages in the imperative ("Add training load calculation").
- Units and formats: metric, kilojoules, dates `dd/mm/yyyy`, time zone `Pacific/Auckland`,
  `en-NZ` spelling, NZ dollars as integer cents including GST.
- User-facing text is plain and specific. No medical claims.

## Server (`apps/api`, `packages/*`, `contracts/`, `design/`)

- Node 22. From the repo root: `npm ci`, then `npm run verify` (format check, lint, type check,
  tests, build, and generated files up to date). For one workspace:
  `npm run test --workspace=packages/core`.
- After changing a schema in `packages/core`, run `npm run contracts` and commit the result.
- After changing `design/`, run `npm run tokens` and commit the generated Kotlin and Swift files.
- API tests use PGlite (in-process Postgres). No database or Docker is needed to run them.
- After `npm run db:generate` (drizzle-kit), run `npx prettier --write apps/api/drizzle/meta`:
  drizzle-kit writes its journal and snapshots unformatted, and `npm run verify` fails on them at
  its first step, before any test runs. Other tasks add migrations too: after a rebase, renumber
  yours to follow the ones on `main` and regenerate the snapshot.
- Claude API code follows `docs/ARCHITECTURE.md` §6. Tests never call the real API: inject the
  client and use the fakes in `packages/ai/src/testing`.

## Android (`android/`)

- On this machine: `export JAVA_HOME=$HOME/opt/jdk-21 ANDROID_HOME=$HOME/android-sdk`. Temurin JDK 21
  is installed at `~/opt/jdk-21.0.13.1+2` (linked as `~/opt/jdk-21`): Robolectric 4.18 needs Java 21
  to run against SDK 36.
  Create `android/local.properties` with `sdk.dir=/home/<you>/android-sdk` (it is git-ignored, so
  every new worktree needs it).
- From `android/`: `./gradlew check assembleDebug` (lint, detekt, ktlint, unit tests, screenshot
  tests, debug build). Screenshot tests use Roborazzi: `./gradlew recordRoborazziDebug` writes new
  reference images; look at them before committing.
- There is no emulator here. Verify UI with Roborazzi screenshots and Robolectric tests.
- Builds are heavy and other tasks share this 4-core machine. Run one Gradle build at a time, keep
  the Gradle daemon (do not pass `--no-daemon`), and do not raise the JVM heap above 3 GB.
- Do not run `./gradlew` directly on this machine: several Gradle builds at once run it out of
  memory. From `android/`, run `/home/marcus/.local/bin/fs-gradle <tasks and flags>` in its place
  (for example `fs-gradle check assembleDebug`). It builds on the owner's Mac, which is much
  faster, and copies back formatted sources, recorded screenshots and the reports under
  `*/build/reports` and `*/build/test-results`. It takes the same arguments and gives the same
  exit code. Screenshots recorded there match the ones verified on GitHub. Run one command at a
  time and do not edit files under `android/` while it runs. If it says the Mac cannot be
  reached, it builds here under a lock, one build at a time, which can mean a long wait.

## iOS (`ios/`)

- This machine cannot build an iOS app. Two feedback loops:
  1. `FuelstrideKit` is pure Swift and tests on Linux:
     `docker run --rm -v "$PWD/ios/FuelstrideKit":/pkg -w /pkg swift:<version in ios/.swift-version> swift test`.
     Put as much logic as possible in the Kit so it is covered here.
  2. The app target builds and tests on the owner's Mac (`.github/workflows/ios.yml`). On every
     push that touches `ios/**`, `contracts/**`, `docs/store/ios/**` or the workflow, the
     `build-and-test` job runs the cheap checks (release configuration, fixtures current,
     SwiftLint, Kit tests, the app's unit tests and build on a simulator of its own). The `full`
     job holds the UI tests on iPhone and iPad, exports the screenshots and builds and checks the
     unsigned Release archive; it runs only on pushes to `main`, tags, and manual dispatch. To run
     it on your own task branch:
     `gh workflow run ios.yml --ref <branch> -f full=true`. You may push your own task branch
     (`git push -u origin HEAD`), then read the result with
     `gh run list --workflow ios.yml --branch <your branch>` and `gh run view <id> --log-failed`.
     Do this before you say you are finished, and iterate until it is green. Push in batches, not
     after every small edit.
     The UI tests run only in the `full` job, so a green push does not cover them. If your task
     adds or changes a UI test, or changes a screen, label or accessibility value that a UI test
     reads (`ios/FuelstrideUITests`), run the `full` job on your branch once, when everything else
     is done, and say ready only when it is green. Otherwise `main` goes red after your merge.
     One green `full` run is enough: if `main` moves afterwards and your rebase has no conflicts
     under `ios/`, push, let the fast job pass and say ready without running `full` again (it runs
     on `main` after your merge). Run it again only if the rebase changed your own UI or UI tests.
- `.github/workflows/ios-sim.sh` gives each test step a freshly booted simulator
  (`Fuelstride-<label>-<run id>-<attempt>`), deletes it afterwards and sweeps those left by runs
  that are over. It runs `xcodebuild test` a second time only when the test runner failed to
  install or launch and no test had started; the log then says `RETRY`. A failing test is never
  retried.
- The Xcode project is generated by XcodeGen from `ios/project.yml`. Never commit an `.xcodeproj`.
- Lint before every push, here, in about 5 seconds:
  `docker run --rm -v "$PWD/ios":/work -w /work ghcr.io/realm/swiftlint:latest lint --strict --quiet --config .swiftlint.yml`
  (the same SwiftLint version as the workflow; no output and exit code 0 means clean). Run the Kit
  tests here too. Never push to find lint or Kit test failures: every failed run sends the owner a
  notification. Push only for what needs a Mac (the app target's build and tests).
- The iOS workflow runs on the owner's Mac (a self-hosted runner, currently Xcode 27.2) when the
  repository variable `IOS_RUNNER` is set, and on GitHub's hosted runner otherwise. Never upgrade
  tools on the runner: install XcodeGen or SwiftLint only when missing, and fail with a plain
  message when XcodeGen is older than 2.45.1. Keep `ios.yml` push-only: never add a
  `pull_request` trigger, or code from forks could run on that Mac. Rebase onto `main` before
  pushing so your branch has the current workflow. Code must build on both Xcode 26.6 and 27.2.
- Everything Apple-only (HealthKit, Keychain, SwiftData, SwiftUI) lives in the app target behind a
  protocol defined in the Kit.

## Design tasks (version 2 of the design language)

- Read all of `docs/DESIGN_LANGUAGE.md` first. It is bold on purpose: a screen that passes its
  checks but looks like version 1 (pale, flat, small type, stock icons) is not done.
- Look at every image you render before anyone else does, against the squint, thumbnail and ink
  tests at the top of that document, and fix what fails them.
- Design review comes before ready (§11). When your checks pass and your images are rendered,
  write in your chat one line starting `Design review:` with where the images are (Android: the
  paths under `src/test/screenshots`; iOS: the workflow run id whose `ios-screens` artifact holds
  them), set your status to say you are waiting for the design review, and end your turn. The
  answer comes as a message: either changes to make (make them, re-render, ask again) or
  `approved` (then say ready). Do not say ready before `approved`.
- Keep every accessibility rule in §10. They outrank the look.

## Pull requests and merging

- A task's pull request merges by itself once its checks pass. Do not merge, and do not start
  other agents (your own reviewer is fine).
- Starting your reviewer with `opencode mini`: the prompt must follow `--prompt` (for example
  `opencode mini --agent plan --model <model> --prompt "<prompt>"`). Passed as a bare argument it
  fails with "Unexpected positional argument".
- The OpenCode reviewer does not end its terminal when it has finished, and a reviewer whose
  screen is unchanged for 5 minutes is stopped as frozen and does not count as a round. Wait in
  short steps (`hc wait <name> --timeout 240`, then `hc read <name> --lines 400`); as soon as its
  findings are on screen, read them, end it with `hc kill <name>` and record the round.
- Codex is not signed in on this machine. Do not fall back to it for a review; retry the
  OpenCode reviewer instead.
- If `main` moved, rebase onto it and resolve conflicts in your own files. Never force-push `main`.
- If a check fails for a reason outside your scope, say so in your summary rather than patching
  another task's code.
