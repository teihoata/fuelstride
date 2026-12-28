# Health apps declaration and Health Connect data types

These are the answers for Play Console's **App content → Health apps** and **Health Connect data
type declaration** forms. They match `android/app/src/main/AndroidManifest.xml`,
`android/core/.../health/HealthConnectPermissions.kt` and the rationale screen in
`android/app/.../health/PermissionsRationaleActivity.kt`.

## Health apps declaration

| Question | Answer |
| --- | --- |
| Does the app include health features? | Yes |
| Health categories | **Activity and fitness** (training plans, workouts, steps, active energy); **Nutrition and weight management** (meal plans, macro and energy targets, weight, body fat); **Sleep management** (sleep sessions and duration) |
| Is the app a medical device or does it diagnose, treat or prevent disease? | No. It is a training and meal-planning tool; it gives general guidance only and says it is not medical advice. |
| Does the app use health data for advertising or marketing? | No |
| Does the app sell health data? | No |
| Does the app share health data with third parties for advertising or analytics? | No. There are no advertising, analytics or crash-reporting SDKs. |
| Does the app share health data with service providers? | Only to provide the user's requested features: Health Connect data is synced over HTTPS to the user's Fuelstride account, and when the user turns on AI processing for a source, the relevant summary is sent to the configured AI provider (Anthropic Claude or Google Gemini) for that user's request. The user controls this per source and can turn it off. |
| Does the app allow users to delete their health data? | Yes: disconnect a source in Settings › Connections, delete the account in Settings › Account, or export in Settings › Privacy and data. |
| Privacy policy link | `https://fuelstride.marcusball.nz/privacy` (shown in the Health Connect rationale screen and in the store listing; the live page is an owner item in `docs/OWNER_CHECKLIST.md`). |

## Health Connect permissions and why each is requested

All permissions are **read-only**. The app never writes to Health Connect. The rationale screen
(`PermissionsRationaleActivity`) explains this before the system permission prompt in onboarding
and in Settings › Connections.

| Permission | Data type | Why Fuelstride reads it |
| --- | --- | --- |
| `android.permission.health.READ_EXERCISE` | Exercise sessions | Completed workouts for training history, plan matching, load and readiness |
| `android.permission.health.READ_HEART_RATE` | Heart rate | Heart-rate summary and time-in-zone for workouts |
| `android.permission.health.READ_RESTING_HEART_RATE` | Resting heart rate | Readiness driver and recovery trend |
| `android.permission.health.READ_HEART_RATE_VARIABILITY` | Heart rate variability (RMSSD) | Readiness driver and recovery trend |
| `android.permission.health.READ_SLEEP` | Sleep sessions | Sleep duration and stages for readiness and the Today hero |
| `android.permission.health.READ_STEPS` | Steps | Daily activity summary on Today |
| `android.permission.health.READ_VO2_MAX` | VO2 max | Cardio fitness trend in training insights |
| `android.permission.health.READ_WEIGHT` | Weight | Profile context and weight trend; no medical claims |
| `android.permission.health.READ_BODY_FAT` | Body fat | Body composition trend |
| `android.permission.health.READ_ACTIVE_CALORIES_BURNED` | Active calories burned | Activity energy in daily summaries |
| `android.permission.health.READ_TOTAL_CALORIES_BURNED` | Total calories burned | Read and mapped only where the core model supports it; the manifest requests it (D-21) |
| `android.permission.health.READ_HEALTH_DATA_HISTORY` | History beyond 30 days | Initial sync of training history for trends, load and readiness |
| `android.permission.health.READ_HEALTH_DATA_IN_BACKGROUND` | Background read | Periodic WorkManager sync while the app is not on screen |

The background and history permissions are used only to keep the person's own training and
recovery data up to date; the data is never used for advertising, sold, or used to train a
third-party model. An origin app is kept for source attribution, and the Strava policy (display
only, no AI, 7-day retention) is enforced on the server.

## Health Connect declaration notes

- **Data access**: read-only; `HealthPermission.getReadPermission(...)` for each data type above.
- **Purpose**: training plans and history, recovery readiness, nutrition targets and daily
  summaries for the signed-in person.
- **Transfer**: HTTPS to the Fuelstride API; no cleartext traffic in release. The app stores a local
  Room cache and an offline outbox on the device, with Android auto-backup disabled.
- **Consent**: Health Connect data is used by AI features only when the person turns on AI
  processing and selects the Health Connect source in onboarding or Settings › Privacy and data.
- **Deletion**: the person can revoke Health Connect access in Android settings, disconnect a
  source, or delete the account in the app; the server deletes the account's data.
- **Strava and Garmin**: Strava API data is display-only and excluded from AI and external agents;
  Garmin data is AI-only with per-source consent and never served to external agents.

## Permissions rationale text

The in-app rationale screen shows the title **Health Connect permissions**, the paragraph from
`android/app/src/main/res/values/strings.xml` (`health_rationale_body`) and a **Read the privacy
policy** button linking to `https://fuelstride.marcusball.nz/privacy`.
