# Play Store submission pack — Android

Everything Google Play Console asks for when submitting Fuelstride 0.3.0 for Android. Each answer
matches the code, the manifest and the privacy policy draft; if a future change alters what the app
collects or asks Android for, update this folder too.

| File | What it is |
| --- | --- |
| [listing.md](listing.md) | App name, short and full description, category, URLs and release notes |
| [health-connect-declaration.md](health-connect-declaration.md) | Health apps declaration and Health Connect data type declaration answers |
| [data-safety.md](data-safety.md) | Play Console Data safety form answers |
| [screenshots.md](screenshots.md) | Index of the Roborazzi screenshots and the tablet and 200% text sets |
| `screenshots/` | PNG screenshots copied from Roborazzi by `android/scripts/export-store-screenshots.sh` |
| [../../OWNER_CHECKLIST.md](../../OWNER_CHECKLIST.md) | Accounts, URLs, declarations and the live privacy policy only the owner can complete |

## Release build and signing

The release build shrinks with R8 and the rules in `android/app/proguard-rules.pro`. It reads the
version name from `vMAJOR.MINOR.PATCH` git tags and the version code from the commit count
(`android/scripts/version.sh`); before the first tag it is `0.3.0`.

Production signing comes from four environment variables and is never committed:

- `FUELSTRIDE_KEYSTORE_FILE` — path to the release keystore
- `FUELSTRIDE_KEYSTORE_PASSWORD`
- `FUELSTRIDE_KEY_ALIAS`
- `FUELSTRIDE_KEY_PASSWORD`

When they are absent the release build is unsigned. The Android workflow builds a release bundle
with a throwaway CI-only key, runs `./gradlew check assembleDebug bundleRelease`, and uploads the
debug APK as the `debug-apk` artifact and, on `main`, the `.aab` as the `release-bundle` artifact.
Release uses `https://fuelstride.marcusball.nz` and has cleartext traffic disabled; Debug alone
allows HTTP to the emulator host for local development.

## Refreshing the screenshots

From the repository root, after changing a screen:

1. `cd android && /home/marcus/.local/bin/fs-gradle recordRoborazziDebug`
2. `android/scripts/export-store-screenshots.sh`
3. Look at the changed PNGs in `docs/store/android/screenshots/` and commit them with the code.

The phone screenshots are 1233 × 2673 pixels (411 × 891 dp at xxhdpi, the same Roborazzi device
as the app screenshot tests) and lead with dark mode (ink) from the rendered reference images, one
per tab. The `40`–`45` set is 2048 × 1536 pixels (1024 × 768 dp at xhdpi, a landscape tablet) and
shows the floating tab bar as a leading rail. The `30`–`35` set is at 200% font scale.
