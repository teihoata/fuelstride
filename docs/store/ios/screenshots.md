# Store screenshots

The iOS workflow's UI tests capture these screenshots against a stubbed API and attach them to
the test result. The `ios-ui-screenshots` artifact holds the PNGs exported by
`ios/scripts/export-screenshots.py`; the copies committed in `screenshots/` come from that
artifact (see [README.md](README.md) for refreshing them).

The iPhone screenshots are 1320 × 2868 pixels from an iPhone 18 Pro Max simulator (6.9-inch) and
the `40-` to `47-` series is 2064 × 2752 pixels portrait or 2752 × 2064 pixels landscape from an
iPad Pro 13-inch (M5) simulator.

| File prefix | Screen | UI test |
| --- | --- | --- |
| `01-onboarding-welcome` | Welcome | `OnboardingFlowUITests.testOnboardingFlowReachesToday` |
| `02-onboarding-sign-in` | Sign in (email and one-time code) | `OnboardingFlowUITests.testOnboardingFlowReachesToday` |
| `03-onboarding-about-you` | About you | `OnboardingFlowUITests.testOnboardingFlowReachesToday` |
| `04-onboarding-goal` | Your goal | `OnboardingFlowUITests.testOnboardingFlowReachesToday` |
| `05-onboarding-connect` | Connect your data (Apple Health, services, file import) | `OnboardingFlowUITests.testOnboardingFlowReachesToday` |
| `06-onboarding-ai-consent` | AI consent with per-source switches and Not now | `OnboardingFlowUITests.testOnboardingFlowReachesToday` |
| `07-onboarding-first-sync` | First sync complete | `OnboardingFlowUITests.testOnboardingFlowReachesToday` |
| `08-onboarding-first-plan` | First plan offer | `OnboardingFlowUITests.testOnboardingFlowReachesToday` |
| `09-today` | Today after onboarding | `OnboardingFlowUITests.testOnboardingFlowReachesToday` |
| `10-today` | Today: readiness, workout, fuel, proposals | `MainFlowsUITests.testTodayAndSettingsFlow` |
| `11-train` | Train: week strip, plan calendar, trends, history | `MainFlowsUITests.testTrainFlow` |
| `11b-planned-workout` | Planned workout detail | `MainFlowsUITests.testTrainFlow` |
| `12-fuel` | Fuel: targets and meals | `MainFlowsUITests.testFuelFlow` |
| `12b-recipe` | Recipe detail with servings, ingredients, steps and nutrition | `MainFlowsUITests.testFuelFlow` |
| `13-shop` | Shop: estimate, retailer, aisle list | `MainFlowsUITests.testShopFlow` |
| `13b-shop-ticked` | Shop with an item ticked off | `MainFlowsUITests.testShopFlow` |
| `14-pantry` | Pantry sheet | `MainFlowsUITests.testShopFlow` |
| `15-price-book` | Price book with manual price and receipt scanner | `MainFlowsUITests.testShopFlow` |
| `16-coach` | Coach conversation | `MainFlowsUITests.testCoachFlow` |
| `16b-coach-reply` | Coach streamed reply | `MainFlowsUITests.testCoachFlow` |
| `19-settings` | Settings root | `MainFlowsUITests.testTodayAndSettingsFlow` |
| `20-settings-account` | Account | `MainFlowsUITests.testTodayAndSettingsFlow` |
| `21-settings-connections` | Connections and Apple Health status | `MainFlowsUITests.testTodayAndSettingsFlow` |
| `22-settings-privacy` | Privacy and data (AI consent, export, delete) | `MainFlowsUITests.testTodayAndSettingsFlow` |
| `23-settings-agents` | Agents, MCP endpoint and personal tokens | `MainFlowsUITests.testTodayAndSettingsFlow` |
| `24-settings-appearance` | Appearance, colour and energy units | `MainFlowsUITests.testTodayAndSettingsFlow` |
| `25-settings-about` | About, licences, attributions and disclaimer | `MainFlowsUITests.testTodayAndSettingsFlow` |
| `30`–`35-largest-text-*` | Main tabs and Settings at the largest Dynamic Type step with Reduce Motion and Reduce Transparency | `AccessibilityUITests.testLargestTextAndReducedEffectsAcrossTabs` |
| `40`–`47-ipad-*` | Main tabs and Settings on iPad in portrait and landscape | `iPadLayoutUITests.testMainScreensOnIPad` |

## App Store Connect upload sizes

The workflow picks the first available 6.9-inch iPhone simulator (iPhone 18 Pro Max) and the
13-inch iPad Pro simulator, so the committed set matches App Store Connect's 6.9-inch iPhone and
13-inch iPad sizes. If the simulator names on a future runner change, check the "Testing on
simulator" log line and re-export from the same UI tests. The `40-`–`45-` set is iPad portrait
and `46-`–`47-` shows the landscape layout.
