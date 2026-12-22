# App Store submission pack — iOS

Everything App Store Connect asks for when submitting Fuelstride 0.1.0 for iOS and iPadOS.
Each answer matches the code and `ios/Fuelstride/Resources/PrivacyInfo.xcprivacy`; if a
future change alters what the app collects or asks the system for, update both.

| File | What it is |
| --- | --- |
| [listing.md](listing.md) | App name, subtitle, promotional text, description, keywords, URLs and category |
| [app-privacy.md](app-privacy.md) | App Privacy questionnaire answers and the privacy manifest reason codes |
| [healthkit-review-notes.md](healthkit-review-notes.md) | HealthKit capability notes and App Review notes |
| [screenshots.md](screenshots.md) | Index of the screenshots: dark rendered phone screens and UI test captures |
| `screenshots/` | Dark rendered phone screenshots (leading with one per tab) plus largest-type and iPad UI captures |
| `screenshots/ui-6.9/` | Full-size 6.9-inch light UI captures from the workflow UI tests |
| [../../OWNER_CHECKLIST.md](../../OWNER_CHECKLIST.md) | Accounts, URLs and declarations only the owner can complete (R01) |

## Refreshing the screenshots

The iOS workflow's `full` job runs the UI tests and exports `ios-ui-screenshots` on pushes to
`main`, tags, and manual dispatch (`gh workflow run ios.yml --ref <branch> -f full=true`). Every
push's `build-and-test` job renders the light, dark and largest-text screens into `ios-screens`.
On a run:

1. Copy the dark rendered screens from the **ios-screens** artifact into `screenshots/` for the
   phone set (01–16, 19–25, plus `06b` and `21b`), keeping one dark screen per tab at the front.
   See [screenshots.md](screenshots.md) for the source file of each name.
2. Copy the largest-type (30–36), iPad (40–47) and full-size 6.9-inch light captures from the
   **ios-ui-screenshots** artifact into `screenshots/` and `screenshots/ui-6.9/`.
3. The export keeps only attachments named like `10-today`; automatic failure screenshots are
   not copied. Commit the changed PNGs with the code.

The iPhone UI captures come from the 6.9-inch iPhone simulator on the runner (iPhone 18 Pro Max)
and the iPad screenshots from the 13-inch iPad Pro simulator. Check the run log's "Testing on
simulator" lines if the runner's simulator list changes, and capture from the same UI tests with
`xcodebuild test -only-testing:FuelstrideUITests` if App Store Connect asks for another size. The
dark rendered phone screens lead the pack at 780 × 1688 pixels (390 pt at 2×; see
[screenshots.md](screenshots.md) for the few full-height renders), so use the 6.9-inch captures in
`screenshots/ui-6.9/` when App Store Connect asks for 1320 × 2868 uploads, or re-capture the same
UI tests in dark appearance.
