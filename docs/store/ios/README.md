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

The iOS workflow's `full` job captures the screenshots in `FuelstrideUITests` on pushes to
`main`, tags, and manual dispatch (`gh workflow run ios.yml --ref <branch> -f full=true`). On a
run:

1. Open the run's **ios-ui-screenshots** artifact (or run
   `gh run download <run-id> -n ios-ui-screenshots -D docs/store/ios/screenshots`).
2. Replace the PNGs in `docs/store/ios/screenshots/` with the exported files and commit them.
3. The export keeps only attachments named like `10-today`; automatic failure screenshots are
   not copied.

The iPhone screenshots come from the 6.9-inch iPhone simulator on the runner (iPhone 18 Pro Max)
and the iPad screenshots from the 13-inch iPad Pro simulator. Check the run log's "Testing on
simulator" lines if the runner's simulator list changes, and capture from the same UI tests with
`xcodebuild test -only-testing:FuelstrideUITests` if App Store Connect asks for another size.
