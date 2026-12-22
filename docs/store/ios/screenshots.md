# Store screenshots

The phone screenshots lead with dark mode (ink), one per tab, taken from the rendered screens in
the workflow's `ios-screens` artifact (the unit-test render pass: light, dark and largest text).
The copies committed in `screenshots/` are the dark renders with the largest-type and iPad UI
captures from `ios-ui-screenshots`; the full-size 6.9-inch light UI captures are kept in
`screenshots/ui-6.9/` for App Store Connect's upload size (see [README.md](README.md) for
refreshing them).

The dark phone screenshots are 780 × 1688 pixels (390 pt at 2×), except the single-scale or
full-height renders noted in the table. The `30`–`36` set is at the largest Dynamic Type step with
Reduce Motion and Reduce Transparency, and the `40`–`47` set is 2064 × 2752 pixels portrait or
2752 × 2064 pixels landscape from an iPad Pro 13-inch (M5) simulator.

| File prefix | Screen | Source render / UI test |
| --- | --- | --- |
| `01-onboarding-welcome` | Welcome | `screen-onboarding-welcome-dark` render |
| `02-onboarding-sign-in` | Sign in (email and one-time code) | `screen-onboarding-signIn-dark` render |
| `03-onboarding-about-you` | About you | `screen-onboarding-aboutYou-dark` render |
| `04-onboarding-goal` | Your goal | `screen-onboarding-goal-dark` render |
| `05-onboarding-connect` | Connect your data (Apple Health, services, file import) | `screen-onboarding-connectSources-dark` render |
| `06-onboarding-ai-consent` | AI consent with per-source switches and Not now | `screen-onboarding-aiConsent-dark` render |
| `06b-onboarding-ai-key` | Optional personal AI key | `screen-ai-onboarding-dark` render (390 × 2400) |
| `07-onboarding-first-sync` | First sync complete | `screen-onboarding-firstSync-dark` render |
| `08-onboarding-first-plan` | First plan offer | `screen-onboarding-firstPlan-dark` render |
| `09-today` | Today after onboarding | `screen-today-content-dark` render |
| `10-today` | Today: readiness, workout, fuel, proposals | `screen-today-content-dark` render |
| `11-train` | Train: week strip, plan calendar, trends, history | `screen-train-content-dark` render |
| `11b-planned-workout` | Planned workout detail | `screen-planned-content-dark` render (390 × 844) |
| `12-fuel` | Fuel: targets and meals | `screen-fuel-content-dark` render |
| `12b-recipe` | Recipe detail with servings, ingredients, steps and nutrition | `screen-fuel-recipe-content-dark` render |
| `13-shop` | Shop: estimate, retailer, aisle list | `shop-listContent-dark` render |
| `13b-shop-ticked` | Shop with an item ticked off | `shop-listTrolley-dark` render |
| `14-pantry` | Pantry | `shop-pantryContent-dark` render |
| `15-price-book` | Price book with manual price and receipt scanner | `shop-pricesContent-dark` render |
| `16-coach` | Coach conversation | `screen-coach-conversation-dark` render |
| `16b-coach-reply` | Coach reading data while replying | `screen-coach-streamingWithTool-dark` render |
| `19-settings` | Settings root | `screen-settings-root-content-dark` render |
| `20-settings-account` | Account | `screen-settings-account-content-dark` render |
| `21-settings-connections` | Connections and Apple Health status | `screen-settings-connections-content-dark` render |
| `21b-settings-ai` | AI key screen | `screen-ai-noKey-dark` render (390 × 1315) |
| `22-settings-privacy` | Privacy and data (AI consent, export, delete) | `screen-settings-privacy-content-dark` render |
| `23-settings-agents` | Agents, MCP endpoint and personal tokens | `screen-settings-agents-content-dark` render |
| `24-settings-appearance` | Appearance, colour and energy units | `screen-settings-appearance-content-dark` render |
| `25-settings-about` | About, licences, attributions and disclaimer | `screen-settings-about-content-dark` render |
| `30`–`36-largest-text-*` | Main tabs, Settings and the AI key screen at the largest Dynamic Type step with Reduce Motion and Reduce Transparency | `AccessibilityUITests.testLargestTextAndReducedEffectsAcrossTabs` |
| `40`–`47-ipad-*` | Main tabs and Settings on iPad in portrait and landscape | `iPadLayoutUITests.testMainScreensOnIPad` |

## App Store Connect upload sizes

The `screenshots/ui-6.9/` folder holds the full-size 6.9-inch light captures from the same workflow
run (1320 × 2868 pixels from the iPhone 18 Pro Max simulator), and the `40`–`47` set is the 13-inch
iPad Pro size. The rendered dark phone screens lead the pack for review and the README; App Store
Connect's 6.9-inch upload slots need the 6.9-inch size (use `ui-6.9/` or capture the same UI tests
with the simulator in dark appearance). If the simulator names on a future runner change, check
the "Testing on simulator" log line and re-export from the same UI tests.
