# Owner checklist: what only you can do

Everything here needs an account, payment, legal identity or approval that only the Fuelstride
owner can provide. Work through it in order; later steps link back to earlier ones (the privacy
policy URL is needed by both stores, and most provider apps need the hosted callback URL). Links
go to the current official pages (checked 22/12/2026). Where a step depends on a task that has not
landed yet, the task is named in `docs/PLAN.md`.

## 1. Company details, legal review and public URLs

- [ ] **No lawyer has reviewed the privacy policy or terms.** Have a New Zealand privacy lawyer
      review `docs/PRIVACY.md` and `docs/TERMS.md` (they are what the server publishes at
      `/privacy` and `/terms`), including the NZ$100 liability cap.
- [ ] Set `LEGAL_OPERATOR_NAME` and `LEGAL_CONTACT_EMAIL` in the server's `.env` so the pages say who
      to contact, and decide whether you need a legal entity, NZBN or named privacy officer.
- [x] API domain chosen: `https://fuelstride.marcusball.nz` (the owner's Synology NAS behind a
      Cloudflare Tunnel; see decision D-36).
- [x] The API server publishes `/privacy` and `/terms`
      (`https://fuelstride.marcusball.nz/privacy`). Both app stores require an active privacy policy
      URL.
- [ ] Point the apps and store listings at it. The apps still link to the GitHub copy or to
      `https://fuelstride.nz/privacy`.
- [ ] Code gaps found while writing the policy; close them or keep the policy's wording matching:
  - Sign-in code rows for addresses that never complete sign-up are not removed by a cleanup job.
  - Job rows can hold copies of submitted health data (for example an imported workout file) until
    account deletion.
  - The export does not include coach conversations, connections or personal access tokens.
  - Account deletion erases local tokens and data but does not call provider revocation endpoints;
    disconnecting a provider first does.
  - The daily clean-up job first runs 24 hours after the server starts, so frequent restarts
    delay the deletion of expired Strava records (they are still hidden).
  - The apps' About screens credit FOODfiles, but the recipe library uses Fuelstride's own values.
- [ ] Decide and record the facts the policy leaves out: backup schedule, location, encryption and
      retention; how you handle a privacy breach; what you do if an account belongs to a child;
      which AI provider and kind of key the server uses, its data terms and region; where
      Cloudflare, Google and Resend process data.

## 2. Apple Developer Program and App Store Connect

- [ ] Enrol in the [Apple Developer Program](https://developer.apple.com/programs/enroll/) (an
      organisation needs a D-U-N-S number; allow time for identity verification). Use the annual
      fee shown on the enrolment page.
- [ ] In [App Store Connect](https://appstoreconnect.apple.com/) create the app record with bundle
      ID `nz.fuelstride.app` (matching `ios/project.yml`), and in the developer portal create the
      App ID with the **HealthKit** capability enabled.
- [ ] Read Apple's HealthKit and review requirements:
      [App Store Review Guidelines §5.1.3 Health and Health Research](https://developer.apple.com/app-store/review/guidelines/#health-and-health-research)
      and [HealthKit documentation](https://developer.apple.com/documentation/healthkit).
- [ ] Fill **App Privacy** answers accurately from `docs/PRIVACY.md` and the HealthKit usage
      strings in `ios/Config/Info-Release.plist` (`NSHealthShareUsageDescription`; the app never
      writes to Apple Health, so there is no `NSHealthUpdateUsageDescription`). Health data must
      not be used for advertising or sold. The store answers are in `docs/store/ios/app-privacy.md`.
- [ ] Use the `docs/store/ios` listing text, HealthKit review notes and screenshots; upload the
      build (signing is owner-only). Check the privacy policy URL is live before submitting.

## 3. Google Play Console and health declarations

- [ ] Register a [Google Play Console](https://play.google.com/console/signup) account (one-time
      fee; verify your developer identity and organisation as prompted).
- [ ] Create the app for package `nz.fuelstride.app` (matching `android/app/build.gradle.kts`),
      target SDK 36, and complete the store listing and content rating.
- [ ] Complete the **Health apps declaration** in Play Console (App content → Health apps):
      declare Activity and fitness, Nutrition and weight management, Sleep management (and any
      other category the final build supports) and justify each Health Connect data type the
      manifest requests (exercise, heart rate, resting heart rate, HRV, sleep, steps, VO2 max,
      weight, body fat, active calories, total calories, history and background read). See
      [Provide information for the Health apps declaration form](https://support.google.com/googleplay/android-developer/answer/14738291?hl=en)
      and [Publish your health app on Google Play](https://developer.android.com/health-and-fitness/health-connect/publish).
- [ ] Complete the **Health Connect data type declaration** and **Data safety** form (collected
      health and fitness data, account email, correction, deletion, encrypted in transit, no
      sharing for advertising). See
      [Data safety](https://support.google.com/googleplay/android-developer/answer/10787469?hl=en)
      and [Health Connect permissions guidance](https://support.google.com/googleplay/android-developer/answer/12991134?hl=en).
- [ ] Put the live privacy policy link in the store listing. The Android Health Connect rationale
      screen already links to `https://fuelstride.nz/privacy`; make that page live before
      submission.
- [ ] Use the `docs/store/android` listing text, declarations and screenshots, and upload the
      signed bundle.

## 4. AI provider key

- [ ] Choose the operator's provider with `FUELSTRIDE_AI_PROVIDER=anthropic` (default) or
      `gemini`. People can still add their own Gemini or Anthropic key from the app's AI key screen.
- [ ] For Anthropic, create an API key in the
      [Anthropic Console](https://console.anthropic.com/settings/keys) and set spending limits/alerts
      appropriate to your traffic. Set it on the server as `ANTHROPIC_API_KEY` (never in the apps).
      The default model is `claude-opus-5-5`, overridable with `FUELSTRIDE_AI_MODEL`.
- [ ] For Google, create a Gemini API key in [Google AI Studio](https://aistudio.google.com/) and
      set it as `GEMINI_API_KEY`. The default model is `gemini-helium`, overridable with
      `FUELSTRIDE_GEMINI_MODEL` (checked 22/12/2026).
- [ ] Check the provider's current data-processing terms and region against `docs/PRIVACY.md`. A
      free Gemini API key lets Google use prompts and responses to improve its products; use a paid
      key if the operator will process people's health data with it.
- [ ] Without the operator key the server still starts and AI routes answer
      `503 feature_unavailable` unless a person has added a personal key; coach, plan generation,
      meal-plan generation and receipt reading stay off for people with no key.

## 5. Register each provider app

All OAuth callback URLs have the form
`https://<api-host>/v1/connections/<provider>/callback` (the provider id is the source id from
`packages/core/src/policy/sources.ts`). Every provider except Apple Health and Health Connect needs
credentials in the server `.env`; missing credentials switch that provider off with one startup
warning.

- [ ] **Oura:** register an app at <https://cloud.ouraring.com/oauth/applications> (developer
      docs: <https://developer.ouraring.com/>). Set `OURA_CLIENT_ID`, `OURA_CLIENT_SECRET`; if you
      create webhook subscriptions also set `OURA_WEBHOOK_VERIFICATION_TOKEN`. Callback:
      `https://<api-host>/v1/connections/oura/callback`.
- [ ] **WHOOP:** create an app in the WHOOP developer dashboard
      (<https://developer.whoop.com/>; read the
      [WHOOP API Terms of Use](https://developer.whoop.com/api-terms-of-use)). Set
      `WHOOP_CLIENT_ID`, `WHOOP_CLIENT_SECRET`. Callback:
      `https://<api-host>/v1/connections/whoop/callback`. WHOOP requires app approval to raise
      its user limit; apply when ready for real users.
- [ ] **Polar:** register a client at <https://admin.polaraccesslink.com/>. Set
      `POLAR_CLIENT_ID`, `POLAR_CLIENT_SECRET` and the webhook signing secret as
      `POLAR_WEBHOOK_SECRET`. Callback:
      `https://<api-host>/v1/connections/polar/callback`.
- [ ] **Withings:** create an app in the Withings developer dashboard
      (<https://developer.withings.com/dashboard/>). Set `WITHINGS_CLIENT_ID`,
      `WITHINGS_CLIENT_SECRET`. Callback:
      `https://<api-host>/v1/connections/withings/callback`.
- [ ] **Google Health API (restricted scopes):** in [Google Cloud Console](https://console.cloud.google.com/)
      enable the Google Health API, configure the OAuth consent screen and OAuth client (web),
      and add the scopes the adapter requests
      (`googlehealth.activity_and_fitness.readonly`, `googlehealth.sleep.readonly`,
      `googlehealth.health_metrics_and_measurements.readonly` — see `packages/connectors/src/googleHealth/adapter.ts`).
      Set `GOOGLE_HEALTH_CLIENT_ID`, `GOOGLE_HEALTH_CLIENT_SECRET`. Callback:
      `https://<api-host>/v1/connections/google_health/callback`. **Keep Google Health off**
      (`GOOGLE_HEALTH_*` unset) until step 7 passes: the policy marks it `operator_opt_in`.
      Setup guide: <https://developers.google.com/health/setup>.
- [ ] **Strava:** create an API application at <https://www.strava.com/settings/api> and read the
      [Strava API Policy](https://www.strava.com/legal/api_policy) and brand guidelines. Set
      `STRAVA_CLIENT_ID`, `STRAVA_CLIENT_SECRET` and (for the webhook subscription)
      `STRAVA_VERIFY_TOKEN`. Callback:
      `https://<api-host>/v1/connections/strava/callback`. A new app can connect only one athlete
      until upgraded/reviewed. Strava data stays display-only, never AI or external agents, and is
      purged after 7 days; do not change those policies.

## 6. Garmin

### Personal key (no approval)

Garmin's [Personal API](https://developer.garmin.com/gc-developer-program/personal/personal-api/)
lets a person read their own data with a key they create.

- [ ] Confirm the server is only used for personal, non-commercial purposes (Garmin's condition).
- [ ] Set `GARMIN_PERSONAL_API_ENABLED=true` in the server's `.env` (on the NAS:
      `/volume1/docker/fuelstride/.env`) and recreate the API container.
- [ ] Each person creates a key at <https://connect.garmin.com/app/settings/personalApiToken>,
      enters it in the app, and renews it before it expires. Never send a key to anyone else.
- [ ] After the first real sync, compare a few days with Garmin Connect (sleep stages, weight,
      HRV, energy): it was built from Garmin's published schema, without a real account.

### Connect Developer Program (business)

- [ ] Read the programme overview and Garmin API brand guidelines:
      <https://developer.garmin.com/gc-developer-program/overview/> and
      <https://developer.garmin.com/brand-guidelines/api-brand-guidelines/>.
- [ ] Apply through the
      [Garmin Connect Developer Program access request form](https://www.garmin.com/en-US/forms/StarterGarminConnectDeveloperAccess/)
      with your company email, public website and privacy policy URL. Starter access is
      push-only; ping/pull history needs Enterprise approval. Garmin's portal has the exact pull
      endpoints and query parameter names — the operator must confirm the values in
      `packages/connectors/src/garmin/endpoints.ts` against the approved app's portal documentation
      before enabling Garmin.
- [ ] Confirm in the approved agreement that per-user AI processing with the user's consent is
      allowed (Garmin's terms restrict sharing with unapproved services and AI model training).
      Garmin stays `operator_opt_in`: leave `GARMIN_CLIENT_ID`/`GARMIN_CLIENT_SECRET` unset until
      approved.
- [ ] When approved, set `GARMIN_CLIENT_ID`, `GARMIN_CLIENT_SECRET` and a secret
      `GARMIN_WEBHOOK_TOKEN` (placed in the registered callback URL as `?token=...`). Callback:
      `https://<api-host>/v1/connections/garmin/callback`. Implement/check the Garmin logo and
      device-model attribution required by the current guidelines (see `docs/ATTRIBUTIONS.md`).

## 7. Google restricted-scope verification and security assessment

- [ ] Publish the privacy policy and support pages first; Google checks branding and in-app
      disclosure. The app must disclose in-app (not only in settings) how Google Health data is
      collected, used and shared.
- [ ] Submit the app for OAuth verification in Google Cloud Console and complete the **CASA**
      security assessment if Trust and Safety asks for it (Google's guidance says verification can
      take weeks and CASA has assessor fees). Read
      <https://developers.google.com/health/app-verification> and
      [Restricted scope verification](https://developers.google.com/identity/protocols/oauth2/production-readiness/restricted-scope-verification).
- [ ] Only after approval set `GOOGLE_HEALTH_CLIENT_ID` and `GOOGLE_HEALTH_CLIENT_SECRET` and
      recreate the API container.

## 8. Sign-in: Google (required), email codes (optional)

People sign in with Google, limited to a list you choose.

- [ ] In [Google Cloud Console](https://console.cloud.google.com/) create a project for
      Fuelstride.
- [ ] Set up the consent screen ([Google Auth Platform](https://console.cloud.google.com/auth/overview)):
      app name, your support and contact address, audience **External**. Fuelstride asks only for
      `openid` and `email`, which are not sensitive scopes. While the app is in **Testing**, add
      each person as a test user, or publish the app.
- [ ] Under [Clients](https://console.cloud.google.com/auth/clients) create an OAuth client of type
      **Web application** (no JavaScript origins). Add exactly this authorised redirect address:
      `https://fuelstride.marcusball.nz/v1/auth/google/callback`. See
      [OpenID Connect](https://developers.google.com/identity/openid-connect/openid-connect).
- [ ] In the server's `.env` set `GOOGLE_SIGNIN_CLIENT_ID`, `GOOGLE_SIGNIN_CLIENT_SECRET` and
      `AUTH_ALLOWED_EMAILS` (the Google addresses that may sign in), then recreate the API
      container. Never commit these values.

Email codes are optional. To add them:

- [ ] Create a [Resend](https://resend.com/signup) account, verify your sending domain in
      [Resend Domains](https://resend.com/domains), and create an API key in
      [Resend API keys](https://resend.com/api-keys). See the
      [send-email API reference](https://resend.com/docs/api-reference/emails/send-email).
- [ ] On the server set `EMAIL_PROVIDER=resend`, `RESEND_API_KEY` and `EMAIL_FROM` (for example
      `Fuelstride <sign-in@<your-domain>>`). **Never use `EMAIL_PROVIDER=log` in production**: it
      writes sign-in codes to the container log (it is for local development only). Add Resend's
      data location to `docs/PRIVACY.md`.

## 9. Hosting and operations

Hosting has two routes; pick one: a generic Linux host (the steps below) or the owner's Synology
NAS (the highlighted alternative).

- [ ] **Alternative: host on the Synology NAS.** Follow `docs/RUNBOOK.md` ("Hosting on a Synology
      NAS"): create `/volume1/docker/fuelstride/.env` with `POSTGRES_PASSWORD`, `JWT_SECRET`,
      `TOKEN_ENCRYPTION_KEY` (plus any optional settings); start a self-hosted Actions runner for
      this repository labelled `synology`; add the public API hostname to the Cloudflare Tunnel
      pointing at `http://host.docker.internal:3187`; set the repository variable
      `NAS_DEPLOY=on`; run "Deploy to NAS". The workflow deploys the published image to the NAS and
      tags the previous image for rollback.
- [ ] Provision a Linux host with Docker Engine and Compose, a domain, and a TLS-terminating
      reverse proxy (Caddy, nginx or similar) in front of port 8787. Follow
      `docs/RUNBOOK.md` ("First deploy") to create `.env` with fresh `POSTGRES_PASSWORD`,
      `JWT_SECRET` and `TOKEN_ENCRYPTION_KEY`, start the two containers, and check `/healthz` and
      `/readyz`.
- [ ] The GitHub workflow `.github/workflows/server-image.yml` pushes
      `ghcr.io/<owner>/fuelstride:latest` and `:<sha>` on `main`; make the package accessible to
      the host and set `API_IMAGE` (see the runbook's "Deploying the published image on a server").
      Keep `.env` in a secret manager as well as on the host; back up Postgres and test a restore.
- [ ] Set `CORS_ALLOWED_ORIGINS` only if a browser client calls the API, and `TRUST_PROXY=true`
      only when the reverse proxy sets `X-Forwarded-For`.
- [ ] Optional national price fallback: download Stats NZ's Food Price Index selected monthly
      weighted average prices CSV from Figure.NZ and run
      `docker compose exec -T api node apps/api/dist/cli/import-stats-nz-prices.js - < /path/to/figure-nz-weighted-average-prices.csv`
      against the live container (or `docker exec -i fuelstride-api ...` on the NAS), following
      `apps/api/scripts/README.md`. Run it with `--dry-run` first if you want to see the skipped
      rows without changing the database.
- [ ] Set a backup retention policy, record it in `docs/PRIVACY.md` (changing its effective date), and
      configure server/firewall monitoring.

## 10. Privacy policy URL, terms URL and required attributions

- [ ] After legal review, put the `/privacy` and `/terms` URLs in App Store Connect, Play Console, the
      Health Connect rationale screen and the app's About/Settings screens where needed.
- [ ] Check that the required attributions in `docs/ATTRIBUTIONS.md` are shown in the apps and
      on any public website:
  - **New Zealand FOODfiles** — required attribution text and unaltered-data conditions; decide
    whether to load FOODfiles data with `loadFoodfiles` or correct the About copy first (the
    committed seed recipes use Fuelstride's own rounded values, not FOODfiles).
  - **Stats NZ** — Creative Commons Attribution 4.0 statement for national average prices.
  - **Garmin** — attribution per current API Brand Guidelines before enabling Garmin.
  - **Strava** — brand/API policy, display-only and 7-day limits; no implied endorsement.
  - **Other providers and retailers** — factual names only, no logos without permission, no
    implied endorsement, no scraping.
  - **Open-source** — MIT licence and the components listed in the app's About screen, including
    Roboto Flex (SIL Open Font Licence 1.1; the licence file ships in `android/design`).
- [ ] Before saying "released": tick every step above, confirm `docs/RUNBOOK.md`'s first deploy
      still matches hosting, and hand the release task (R02) the remaining owner items for the
      release notes.
