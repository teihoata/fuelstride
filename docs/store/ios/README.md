# App Store submission pack — iOS

Everything App Store Connect asks for when submitting Fuelstride 0.1.0 for iOS and iPadOS.
Each answer matches the code and `ios/Fuelstride/Resources/PrivacyInfo.xcprivacy`; if a
future change alters what the app collects or asks the system for, update both.

| File | What it is |
| --- | --- |
| [listing.md](listing.md) | App name, subtitle, promotional text, description, keywords, URLs and category |
| [app-privacy.md](app-privacy.md) | App Privacy questionnaire answers and the privacy manifest reason codes |
| [healthkit-review-notes.md](healthkit-review-notes.md) | HealthKit capability notes and App Review notes |
| [screenshots.md](screenshots.md) | Index of the screenshots captured by the iOS workflow UI tests |
| `screenshots/` | PNG screenshots exported from the workflow's UI tests |
| [../../OWNER_CHECKLIST.md](../../OWNER_CHECKLIST.md) | Accounts, URLs and declarations only the owner can complete (R01) |

## Refreshing the screenshots

The iOS workflow captures the screenshots in `FuelstrideUITests` on every push. On a run:

1. Open the run's **ios-ui-screenshots** artifact (or run
   `gh run download <run-id> -n ios-ui-screenshots -D docs/store/ios/screenshots`).
2. Replace the PNGs in `docs/store/ios/screenshots/` with the exported files and commit them.
3. The export keeps only attachments named like `10-today`; automatic failure screenshots are
   not copied.

The iPhone screenshots come from the first available iPhone simulator on the runner and the
iPad screenshots from the first available iPad simulator. Before submitting, check the run log
for the simulator names and, if App Store Connect requires a 6.9-inch iPhone size that the runner
does not provide, capture that size from the same UI tests on a 6.9-inch simulator with
`xcodebuild test -only-testing:FuelstrideUITests`.
