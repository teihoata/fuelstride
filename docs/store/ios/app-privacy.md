# App Privacy answers

These are the answers for App Store Connect's App Privacy section. They match
`ios/Fuelstride/Resources/PrivacyInfo.xcprivacy` and the app's code paths.

## Tracking

- **Does the app track users?** No.
- **Tracking domains:** none.
- **Third-party advertising or analytics SDKs:** none. The app links only Apple system frameworks
  and its own Swift package.

## Data collected

All collected data is **linked to the person's account**, is **not used for tracking**, and is
used only for **App Functionality**. Nothing is used for analytics, advertising, developer
advertising or third-party advertising.

| App Privacy data type | Collected? | Linked | Tracking | Purposes | Why |
| --- | --- | --- | --- | --- | --- |
| Health | Yes | Yes | No | App Functionality | Body measurements and profile details (birth year, sex, height, weight) and health values synced from Apple Health, a Health app export the person chooses, or connected sources to build readiness, targets and plans |
| Fitness | Yes | Yes | No | App Functionality | Workouts, steps, active energy and training history synced from Apple Health, a Health app export the person chooses, or connected sources |
| Email Address | Yes | Yes | No | App Functionality | Sign-in (Google or a one-time code) and account identity |
| Name | Yes | Yes | No | App Functionality | Optional display name in the profile |
| User ID | Yes | Yes | No | App Functionality | Account identifier that ties records to the signed-in person, and the Google account identifier for Google sign-in |
| Other User Content | Yes | Yes | No | App Functionality | Coach messages, goals, pantry items, grocery lists, the person's own prices, and a personal AI provider key if one is stored (encrypted at rest; never available to personal access tokens or external agents) |
| Photos or Videos | Yes | Yes | No | App Functionality | A receipt photo the person chooses to upload is sent to the API, read for price lines, and deleted once the reading job finishes |
| Contacts, Location, Payment, Browsing, Search, Diagnostics, Purchases, Usage | No | — | — | — | Not collected; the app has no location, contacts, payment, analytics or crash-reporting SDK |

Receipt photos are never kept after the reading job finishes; the price lines the person
confirms are saved to their own price book. Strava data fetched through Strava's API is display
only, never sent to AI or external agents, and kept for 7 days. AI requests go to the configured
provider: Anthropic's Claude API or Google's Gemini API, or a personal key the person adds; with
no AI consent or key, AI routes are unavailable.

## Required reason APIs

`PrivacyInfo.xcprivacy` declares one required-reason API:

| API category | Reason | Why |
| --- | --- | --- |
| `NSPrivacyAccessedAPICategoryUserDefaults` | `CA92.1` | Read and write app-only settings: onboarding progress, appearance choice, seed colour and last Apple Health sync time. Nothing in UserDefaults is shared with other apps or used for tracking. |

No other required-reason APIs are called directly (no file timestamps, disk space, active
keyboard, system boot time or pasteboard queries).

## Data retained on device and on the API

- Keychain stores the session tokens (Keychain itself does not appear in the privacy manifest).
- SwiftData stores cached API responses, the offline outbox and sync cursors on the phone.
- Server-side retention, export and deletion are described in `docs/PRIVACY.md` (R01) and follow
  the per-source policies in `docs/ARCHITECTURE.md` §5.
- The person can export their data or delete their account and data from Settings › Privacy and
  data.
