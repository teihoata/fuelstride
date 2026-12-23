# HealthKit notes for App Review

## Entitlement and capability

- Entitlement: `com.apple.developer.healthkit` with
  `com.apple.developer.healthkit.access = []` (no clinical health records).
- The app bundles `PrivacyInfo.xcprivacy` with Health and Fitness data declared as linked,
  non-tracking and used for App Functionality.
- Usage string in both Info.plist files (Debug and Release):

  > Fuelstride reads your workouts, heart rate, sleep, steps, VO2 max and body measurements from
  > Apple Health to build your training plan and show your recovery.

- There is **no** `NSHealthUpdateUsageDescription`: the app calls
  `HKHealthStore.requestAuthorization(toShare: [], read:)` with no share types and never writes
  to Apple Health.

## Read types requested

Workouts; heart rate; resting heart rate; heart rate variability (SDNN); sleep analysis; step
count; VO2 max; body mass; body fat percentage; active energy burned; basal energy burned.

The app requests only these types in onboarding and in Settings › Connections. It reads nothing
else from HealthKit. Anchored queries track changes, additions and deletions, and the phone's
HealthKit store is the primary data source, as described in `docs/ARCHITECTURE.md` §5.

## How the data is used

1. Shown in Today, Train and Fuel (readiness, training load, history, nutrition targets).
2. Synced to the person's Fuelstride account (over HTTPS in Release) so the same account has a
   consistent history across sessions.
3. Sent to the configured AI provider (Anthropic's Claude API or Google's Gemini API, or a
   personal key the person adds) **only** if the person turns on AI processing in onboarding or
   Settings › Privacy and data, and only for the Apple Health source they explicitly allow. The
   consent step has a clear **Not now** option and can be changed at any time.
4. HealthKit data is never used for advertising or marketing, never sold, and never shared with
   data brokers or third-party advertisers. Apple Health data is not used to make medical
   diagnoses or treatment decisions, and the app gives general guidance only, not medical advice.

## App Review notes

Copy this into the App Review Notes field when submitting:

> Fuelstride is a training and meal-planning app. Sign in with Google (Continue with
> Google). The server only accepts accounts on its allowed list, so use the review account given in
> the sign-in fields. Where the server has email codes on, a six-digit code can be emailed instead.
> After sign-in, onboarding explains each step:
> Apple Health permission (read-only), optional cloud sources (only available providers are
> listed), AI consent with a **Not now** option, a first sync check, and an offer to generate a
> first training plan.
>
> Apple Health is used to read workouts, heart rate, resting heart rate, HRV, sleep, steps, VO2
> max, body mass, body fat, active energy and basal energy. The app never writes to Apple Health.
> The Health permission screen appears after a plain-language rationale in onboarding. Settings ›
> Connections shows Apple Health status and last sync, and Settings › Privacy and data controls
> AI consent, export and deletion.
>
> Onboarding, Settings › Connections and file import also offer to read the export.zip made by
> Apple's Health app. It is read on the phone and the file is never uploaded.
>
> No account or sample data is preloaded. To review without Apple Health data, skip Connect your
> data or leave Health access off; the app still walks through onboarding and reaches the main
> tabs. The Meal plan, grocery list and receipt scanner can be tried with invented data. AI
> features stay off unless enabled in AI consent.
>
> The app does not use HealthKit data for advertising, marketing or tracking.

## Items only the owner can complete

See `docs/OWNER_CHECKLIST.md` (R01) for the Apple Developer account, HealthKit capability
registration, App Store Connect HealthKit submission answers, the privacy policy URL, and a Google
review account added to the server's allowed list (`AUTH_ALLOWED_EMAILS`).
