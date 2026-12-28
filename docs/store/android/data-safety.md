# Play Console Data safety answers

These are the answers for Play Console's **Data safety** form. They match the Android manifest,
`docs/PRIVACY.md` and the app's code paths. No data is used for advertising or analytics, and no
data is sold.

## Overview

| Question | Answer |
| --- | --- |
| Does the app collect or share any of the required user data types? | Yes |
| Is all collected data encrypted in transit? | Yes (HTTPS only in release; cleartext is disabled) |
| Does the app provide a way for users to request that their data be deleted? | Yes — delete the account in Settings › Account, disconnect a source, or contact the privacy officer |
| Does the app use data for advertising or marketing? | No |
| Does the app use data for analytics? | No |
| Does the app use data for fraud prevention, security or compliance? | No |
| Does the app use data for personalisation? | Yes — the person's own goals, profile, training and preferences shape their plans and targets |
| Is the app independently reviewed against a security standard (MASA)? | No |
| Does the app share data with third parties? | Not for advertising or analytics. Only with service providers to deliver user-requested features, as detailed below |

## Data types

All collected data is optional or needed for App Functionality, is linked to the person's account
(Google or email-code sign-in) and is **not** used for tracking. “Collected” means sent off the device to
Fuelstride's API (or an AI provider when AI is enabled).

| Play data type | Collected? | Shared? | Purpose | Why |
| --- | --- | --- | --- | --- |
| Health — fitness (workouts, exercise, steps, active/total energy) | Yes | Only with configured AI provider when AI is on and the source is allowed | App Functionality; Personalisation | Read from Health Connect, cloud providers or file import to build training history, load, readiness and plans |
| Health — health (heart rate, resting heart rate, HRV, sleep, VO2 max, weight, body fat) | Yes | Only with configured AI provider when AI is on and the source is allowed | App Functionality; Personalisation | Readiness drivers, recovery, nutrition targets and progress context |
| Personal info — email address | Yes | No | App Functionality | Sign-in (Google or a one-time code) and account identity |
| Personal info — user IDs | Yes | No | App Functionality | Fuelstride account identifier, and the Google account identifier for Google sign-in |
| Personal info — name | Yes (optional) | No | App Functionality | Optional display name in the profile |
| Personal info — other info (birth year, sex, height, weight, time zone, locale, energy unit) | Yes (optional) | Only with configured AI provider when AI is on | App Functionality; Personalisation | Energy and nutrition targets and plan context; the AI context omits name, email and exact birth date |
| Messages — other in-app messages (coach conversations) | Yes | Only with the configured AI provider when AI is on | App Functionality | Coach history stored in Fuelstride's database and sent per request to Claude or Gemini |
| Photos or videos — photos (receipt photo) | Yes | Only with the configured AI provider | App Functionality | A receipt photo the person chooses to upload is read for price lines and deleted once the reading job finishes |
| App activity — other user-generated content (goals, plans, meal plans, grocery lists, pantry items, price book, proposals) | Yes | No | App Functionality; Personalisation | The person's own planning and shopping data; proposals are suggestions until accepted |
| Device or other IDs | No | — | — | No advertising ID, device fingerprinting or analytics SDK |
| Location, Contacts, Financial info, Browsing history, Search history, Diagnostics, Purchases | No | — | — | Not requested or collected; crash reporting is not included |

Notes for the form:

- **AI processing is off by default**. If the person turns it on and selects sources, the relevant
  health/training context or coach message is sent to the configured AI provider (Anthropic Claude
  or Google Gemini, or a personal key the person adds) to answer that request. In the Data safety
  form, declare the AI provider as a service provider for the affected categories if your policy
  review treats provider calls as sharing; they are never used for advertising or model training
  by Fuelstride.
- **Strava API data** is used for display only, never sent to AI or external agents, and is hidden
  after 7 days and purged daily.
- **Cloud provider tokens and personal AI keys** are encrypted at rest on the server with
  AES-256-GCM; app session tokens use Android Keystore-backed encrypted storage. Secrets are never
  returned by API routes (personal AI keys return only the last four characters).
- **Local device data**: Room cache, outbox and sync cursors stay on the device; Android
  auto-backup and device transfer are disabled for this app.

## Data handling and retention

- Account deletion in Settings › Account erases the account and its stored data from the live
  database (profile, consent, goals, health records, plans, meal plans, proposals, coach threads,
  grocery lists, pantry, prices, uploads, connections, tokens, AI key, jobs and the account).
  Deleted data may remain in rotated backups until they expire; the owner records the backup
  retention in `docs/PRIVACY.md`.
- A person can withdraw AI consent at any time in Settings › Privacy and data; future AI requests
  stop immediately.
- Exports are downloaded as a JSON file through the system file picker in Settings › Privacy and
  data.
- Local data is kept in the Room cache and outbox; uninstalling the app clears it.

## Privacy policy

The privacy policy URL for the listing and the Health Connect rationale is
`https://fuelstride.marcusball.nz/privacy`; the draft lives in `docs/PRIVACY.md` and the owner completes the
placeholders and chooses the live domain in `docs/OWNER_CHECKLIST.md`.
