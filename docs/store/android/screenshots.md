# Store screenshots

The Android screenshots are rendered by Roborazzi in the app and design test suites against
invented data and a stubbed API, then copied here by
`android/scripts/export-store-screenshots.sh`. The copies committed in `screenshots/` come from that
script; see [README.md](README.md) for refreshing them.

The phone screenshots are 1233 × 2673 pixels (411 × 891 dp at xxhdpi) and lead with dark mode
(ink), one per tab, taken from the rendered reference images. The `30`–`35` set is at 200% font
scale; the `40`–`45` set is a 1024 × 768 dp landscape tablet (2048 × 1536 pixels) and shows the
floating tab bar as a leading rail.

| File prefix | Screen | Source Roborazzi test (under `android/app/src/test`) |
| --- | --- | --- |
| `01-onboarding-welcome` | Welcome | `OnboardingScreenshotTest` |
| `02-onboarding-sign-in` | Sign in with a one-time code | `OnboardingScreenshotTest` |
| `03-onboarding-about-you` | About you | `OnboardingScreenshotTest` |
| `04-onboarding-goal` | Your goal | `OnboardingScreenshotTest` |
| `05-onboarding-connect` | Connect your data (Health Connect, services, file import) | `OnboardingScreenshotTest` |
| `06-onboarding-ai-consent` | AI consent with per-source switches and Not now | `OnboardingScreenshotTest` |
| `07-onboarding-ai-key` | Optional personal AI key | `OnboardingScreenshotTest` |
| `08-onboarding-first-sync` | First sync complete | `OnboardingScreenshotTest` |
| `09-onboarding-first-plan` | First plan offer | `OnboardingScreenshotTest` |
| `10-today` | Today: readiness hero, tiles, drivers, proposal | `StoreScreenshotTest` |
| `11-train` | Train: week skyline, planned session, trends, history | `StoreScreenshotTest` |
| `12-fuel` | Fuel: week strip, target plate, meals | `StoreScreenshotTest` |
| `12b-recipe` | Recipe detail with servings, ingredients and steps | `FuelScreenshotTest` |
| `13-shop` | Shop: estimate, retailer, receipt list | `StoreScreenshotTest` |
| `13b-pantry` | Pantry | `ShopScreenshotTest` |
| `13c-price-book` | Price book and manual price | `ShopScreenshotTest` |
| `13d-receipt` | Receipt review | `ShopScreenshotTest` |
| `14-coach` | Coach empty thread | `StoreScreenshotTest` |
| `15-coach-conversation` | Coach conversation | `CoachScreenshotTest` |
| `16-settings` | Settings root | `StoreScreenshotTest` |
| `17-settings-account` | Account | `SettingsScreenshotTest` |
| `18-settings-connections` | Connections and Health Connect status | `SettingsScreenshotTest` |
| `19-settings-ai` | AI key screen | `SettingsScreenshotTest` |
| `20-settings-privacy` | Privacy and data (AI consent, export, delete) | `SettingsScreenshotTest` |
| `21-settings-agents` | Agents, MCP endpoint and personal tokens | `SettingsScreenshotTest` |
| `22-settings-appearance` | Appearance, colour and energy units | `SettingsScreenshotTest` |
| `23-settings-about` | About, licences, attributions and disclaimer | `SettingsScreenshotTest` |
| `24-planned-workout` | Planned workout detail (purpose, intensity, steps) | `TrainScreenshotTest` |
| `25-workout-detail` | Workout detail (distance, zones, metrics) | `TrainScreenshotTest` |
| `30`–`35-*-large-text` | Main tabs and Settings at 200% font scale | feature screenshot tests |
| `40`–`45-tablet-*` | Main tabs and Settings on a landscape tablet | `LargeScreenLayoutTest` |
| `50-launcher-icon` | Adaptive launcher icon | `LauncherArtTest` |
| `51-themed-icon` | Android 13+ themed icon (monochrome layer) | `LauncherArtTest` |
| `52-splash` | Splash below Android 12 (the Android 12+ splash uses the launcher icon on `dawn_deep`) | `LauncherArtTest` |

## Play Store upload sizes

Google Play accepts phone screenshots between 320 and 3840 pixels on each side with a 16:9 or 9:16
aspect ratio; the 1233 × 2673 phone set and the 2048 × 1536 tablet set meet this. Keep the
screenshots free of real personal or health data: every screen uses invented fixture data.
