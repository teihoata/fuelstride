**Headline risks:** Strava's 2026 API Policy (§5.3) appears to ban sending Strava data to an LLM from your app, and caps caching at 7 days. Garmin was closed to new applicants for most of 2026 and reopened on 21/10/2026 with stricter terms. The Fitbit Web API was switched off on 02/11/2026. Anything marked **[unverified]** comes from memory or a secondary source.

## Strava
- **Access:** Self-serve, but a new app can only connect 1 athlete (your own account). An upgrade takes it to 10; more needs app review.
- **AI rules (API Policy, effective 01/06/2026), §5.3, headed "No AI/ML Training, Fine-Tuning, Grounding, Evaluation, Embedding, or Retrieval-Augmented Generation":** "You may not use the Strava API Materials or Strava Data, directly or indirectly, in connection with the development, training, evaluation, or operation of any AI Application." It covers derived, aggregated and anonymised data too.
  - Strava's own MCP (§3.5), which users connect to their own AI tool, is the only exception.
  - §5.16 bans running your own MCP server or "agent-mediated interface" over Strava data.
  - **What this means:** showing a user's own Strava data to an LLM inside your app falls under "operation of any AI Application", so treat it as prohibited. Strava hasn't answered developer forum questions on this. The 2024 blog post suggesting per-user inference was fine is not binding.
- **Other limits:**
  - Cache data for 7 days at most (§6.2) and no persistent index (§5.5).
  - Reflect a user's deletions within 48 hours.
  - Show a user's data only to that user.
- **Auth:** OAuth2 authorisation code. Token exchange and refresh need `client_secret`, so do them server-side. PKCE isn't documented.
  - URLs: `https://www.strava.com/oauth/authorize` (mobile: `/oauth/mobile/authorize`) and `POST /oauth/token`.
  - Use `/oauth/revoke`; deauthorize is being retired after 01/06/2027.
  - Scopes: `activity:read` or `activity:read_all`, plus `profile:read_all`.
  - Access tokens last 6 hours. Refresh tokens rotate, so always store the newest.
- **Data:**
  - Endpoints: `/api/v3/athlete/activities`, `/activities/{id}`, `/activities/{id}/streams`. No sleep, HRV or body data.
  - Webhook: one subscription per app via `POST /api/v3/push_subscriptions`. Strava checks your callback with a GET containing `hub.challenge`, which you echo back as JSON within 2 seconds. Up to 3 delivery attempts.
- **Rate limits:** Read limit is 100 per 15 minutes and 1,000 per day (200 and 2,000 once upgraded). Overall limit is 200 per 15 minutes and 2,000 per day.
- **Fields:** `sport_type`, distance, moving/elapsed time, average/max HR, average/weighted watts, cadence, elevation gain, `suffer_score`.
- **Branding:** Follow the Brand Guidelines and don't imply endorsement (§4.3). If the data came from Garmin, you must show Garmin attribution (§4.4).
- **Sources:** https://www.strava.com/legal/api_policy, https://developers.strava.com/docs/authentication/

## Garmin Connect Developer Program
- **Access:**
  - New applications were frozen from about May 2026; the program reopened on 21/10/2026.
  - **Starter:** business application, push only, no history, limited users (press says about 1,000; Starter is free per press, though Garmin's pages don't say). Apps are labelled "unverified" until reviewed.
  - **Enterprise:** ping/pull delivery, at least 1 month of history, unlimited users, priced case by case. Press reports say billing starts 01/04/2027 **[unverified]**.
  - **Personal:** free, your own account only, pull only.
  - You need a public website and privacy policy.
  - The new terms ban training your own AI models on Garmin data. Per a secondary source, per-user inference with consent and an AI transparency statement seems allowed **[unverified; read the agreement]**.
  - Sharing data with services Garmin hasn't approved in writing is banned. This shut down the AI coaching app Intervals Pro on 12/10/2026.
- **Auth:** OAuth 2.0 with PKCE (S256), plus a client secret issued per company. The legacy integration was OAuth 1.0a. Token host conflicts between sources (`connectapi.garmin.com` vs `diauth.garmin.com`) **[verify]**.
- **Data:**
  - Push or ping webhooks are registered in the developer portal.
  - **Health API:** dailies, sleeps (stages), HRV (lastNight average, 5-minute values), stress and Body Battery, body composition, pulse ox, respiration, user metrics (VO2max).
  - **Activity API:** activity summaries, details and FIT files.
  - **Training API:** pushes workouts and plans *to* the device.
  - Exact paths and rate limits are behind the portal login **[unverified]**.
- **Branding (API Brand Guidelines, July 2025):** Show the Garmin tag logo plus device model, or the text "Garmin [model]". Required on primary and secondary screens, exports and derived data.
- **Sources:** https://developer.garmin.com/gc-developer-program/overview/, https://developer.garmin.com/brand-guidelines/api-brand-guidelines/

## Fitbit → Google Health API
- **Status:** Fitbit Web API support ended 30/09/2026 and it was turned off 02/11/2026 (now returns HTTP 410). The replacement is the **Google Health API** at `https://health.googleapis.com/v4`, which also covers Pixel Watch.
- **Access:** Standard Google OAuth2 (`accounts.google.com/o/oauth2/v2/auth`, `oauth2.googleapis.com/token`; PKCE supported). All scopes are **Restricted**, so you need Google's privacy and security review.
- **Scopes:** `https://www.googleapis.com/auth/googlehealth.` plus one of `activity_and_fitness.readonly` (exercise, steps, VO2max), `sleep.readonly`, `health_metrics_and_measurements.readonly` (HR, resting HR, HRV, weight, body fat).
- **Data:**
  - Endpoint pattern: `users/me/dataTypes/{type}/dataPoints` with list, reconcile, rollup and dailyRollup.
  - Rollups are capped at 14 days for HR and 90 days for other types.
  - Webhooks support auto-subscriptions.
  - No readiness data type is listed.
- **Source:** https://developers.google.com/health/data-types

## Oura (API v2)
- **Access:** Self-serve. Personal access tokens are deprecated. A 403 usually means the user's Oura membership has lapsed.
- **Auth:** OAuth2.
  - URLs: `https://cloud.ouraring.com/oauth/authorize` → `https://api.ouraring.com/oauth/token`.
  - PKCE (S256) is recommended, and the secret is still used for server-side exchange.
  - Refresh tokens are single-use.
  - Scopes: `daily heartrate workout session spo2 personal tag email`.
  - Requests need a non-empty `User-Agent` header.
- **Data:**
  - Endpoints: `/v2/usercollection/{sleep, daily_sleep, daily_readiness, daily_activity, heartrate, workout, vO2_max, daily_resilience, daily_spo2}` (the VO2 max path is case-sensitive: `vO2_max`).
  - Webhooks are managed at `/v2/webhook/subscription` (challenge handshake with a verification token **[unverified detail]**) and arrive about 30 seconds after the app syncs.
- **Rate limits:** Historically 5,000 requests per 5 minutes. The current spec describes separate per-token and per-app limits without numbers.
- **Fields:** Readiness and sleep scores, sleep stages, average HRV, lowest HR, temperature deviation.
- **Source:** https://cloud.ouraring.com/docs/authentication

## WHOOP (API v2; v1 webhooks removed)
- **Auth:** OAuth2.
  - URLs: `https://api.prod.whoop.com/oauth/oauth2/auth` and `/token`.
  - `state` is required and must be 8 characters.
  - Access tokens last 1 hour. Request the `offline` scope for refresh tokens, which rotate; avoid concurrent refreshes.
  - Scopes: `read:recovery read:cycles read:workout read:sleep read:profile read:body_measurement`.
- **Endpoints:** `/v2/cycle`, `/v2/recovery`, `/v2/activity/sleep`, `/v2/activity/workout`, `/v2/user/measurement/body`. Pages hold at most 25 items, using `nextToken`.
- **Webhooks:** Set in the dashboard and signed with your client secret (HMAC). Covers sleep, workout and recovery only.
- **Rate limits:** 100 per minute and 10,000 per day.
- **Fields:**
  - Recovery: `recovery_score`, `hrv_rmssd_milli`, `resting_heart_rate`, `spo2_percentage`, `skin_temp_celsius`.
  - Strain and workouts: `strain`, `kilojoule`, average/max HR, `zone_durations`, `distance_meter`, `sport_name`.
  - Sleep: stage totals in milliseconds.
- **Source:** https://developer.whoop.com/api/

## Polar AccessLink v3
- **Access:** Self-serve at admin.polaraccesslink.com.
- **Auth:** OAuth2.
  - URLs: `https://flow.polar.com/oauth2/authorization` → `https://polarremote.com/v2/oauth2/token` using Basic auth with the client secret.
  - Scope: `accesslink.read_all`.
  - Tokens are long-lived (about 1 year) with no refresh token.
  - You must register each user with `POST /v3/users`.
- **Data:**
  - Exercises (only those uploaded to Flow in the last 30 days), with FIT/TCX/GPX downloads.
  - Daily activity (28 days per request, up to 365 days back), continuous HR (5-minute samples), cardio load, sleep, nightly recharge.
- **Webhooks:** One per client, signed with an HMAC-SHA256 `Polar-Webhook-Signature` header.
- **Rate limits:** 500 + 20×users per 15 minutes; 5,000 + 100×users per 24 hours.
- **Source:** https://www.polar.com/accesslink-api/

## Wahoo Cloud API
- **Access:** Apply and wait for approval. Sandbox and production are separate apps.
- **Auth:** OAuth2. Scopes: `workouts_read user_read offline_data power_zones_read`.
- **Data:**
  - `/v1/workouts` (summary fields are null in the list) and `/v1/workouts/{id}` (summary plus FIT URL).
  - Webhook `workout_summary` needs `offline_data` and carries a `webhook_token` for verification.
- **Rate limits:** Sandbox is 25 per 5 minutes per secondary sources; production numbers aren't confirmed.
- **Not verified:** OAuth URLs, token lifetime and the agreement's AI terms. The full docs are only available after approval.
- **Source:** https://developers.wahooligan.com/cloud

## Suunto
- **Access:** Apply to the partner program (about 2 weeks) and sign an agreement. Not available for personal use.
- **Auth:** OAuth2 via `cloudapi-oauth.suunto.com`, code exchange with Basic `clientid:secret`. Every Cloud API call also needs an `Ocp-Apim-Subscription-Key` header.
- **Data:** Workout list, workout JSON summary, FIT files, daily steps and calories. **No sleep or 24/7 data.**
- **Webhooks:** Carry `username` and `workoutid`. Signing is unclear.
- **Not stated:** Rate limits.
- **Source:** https://apizone.suunto.com/faq

## COROS
- **Access:** The Partner API needs an application (api@coros.com and a form) and the docs are private. A secondary source mentions a newer self-serve OAuth tier **[unverified]**.
- **Auth:** OAuth2; scopes aren't public.
- **Data:** Webhooks are available.
- **Rate limits:** 1,000 calls per minute **[secondary source]**.
- **Source:** https://support.coros.com/hc/en-us/articles/17085887816340-Submit-an-API-Application

## Withings
- **Access:** The Public API is self-serve.
- **Auth:** OAuth2.
  - URLs: `https://account.withings.com/oauth2_user/authorize2` → `POST https://wbsapi.withings.net/v2/oauth2` with `action=requesttoken` (needs the secret).
  - Access tokens last 3 hours. Refresh tokens last 1 year and rotate; the old one dies after 8 hours.
  - The auth code expires in 30 seconds.
  - Scopes: `user.metrics user.activity user.sleepevents user.info`.
- **Data:**
  - `/measure?action=getmeas` with `meastype` 1 = weight, 6 = fat %, 8 = fat mass, 76 = muscle, 88 = bone. Real value = value × 10^unit.
  - Use `lastupdate` for incremental sync.
  - Also `/v2/measure getactivity` and `/v2/sleep getsummary`.
- **Webhooks:** `/notify action=subscribe`, one per user per `appli` (1 = body, 4 = sleep, 46 = activity).
- **Rate limits:** Error 601 means rate limited. Poll each user no more than once every 10 minutes.
- **Source:** https://developer.withings.com/llms.md

## intervals.icu
- **Access:** API key (personal use) or OAuth2 (apps).
- **Scopes:** `ACTIVITY WELLNESS CALENDAR LIBRARY SETTINGS`, each `:READ` or `:WRITE`.
- **Data:** `/api/v1/athlete/{id}/wellness` covers weight, resting HR, HRV, readiness and sleep; there are also activities endpoints.
- **Watch:** New API terms take effect 31/12/2026. Garmin's downstream-sharing rule may restrict passing on Garmin-sourced data.
- **Source:** https://www.intervals.icu/api-terms/

## TrainingPeaks
- **Access:** Garmin bought it on 22/07/2026. The API is for approved commercial partners only, through api.trainingpeaks.com/request-access. No personal use.
- **Source:** https://trainingpeaks.com/blog/an-update-on-trainingpeaks-partner-api

## Can you read these on the phone instead?
- **Garmin Connect → Health Connect** (live since mid-2025, write only):
  - Activities: calories, distance, elevation, HR, speed, steps, cycling cadence.
  - Wellness: HR, sleep, steps, floors, weight, body fat.
  - **Not shared:** HRV status, Body Battery, training load and effect, VO2max, running power and cadence, intensity minutes.
- **Garmin Connect → Apple Health:**
  - Workouts (no GPS; HR as high/low only), all-day HR, sleep stages, steps, distance, active and resting energy, flights, weight, body fat, BMI.
  - Not shared: HRV, Body Battery, VO2max **[verify; HRV absent from Garmin's list]**.
- **Others writing to one or both stores** **[mostly unverified; from secondary sources and memory]**:
  - Oura: both stores (sleep, HR, HRV, workouts).
  - WHOOP: both.
  - Polar: both.
  - Withings: both.
  - Suunto and COROS: workouts to both.
  - Wahoo: workouts to Apple Health.
  - Fitbit: writes to Health Connect only.
  - Strava: writes activities to both.
- **Gaps you'd still need servers for:** Proprietary scores (strain, readiness, Body Battery, training load) generally don't reach either store. A server integration is only worth it for those, and for full streams and FIT files.
- **Sources:** https://www.androidcentral.com/wearables/garmin/heres-everything-garmin-will-and-wont-share-with-google-health-connect, https://support.google.com/googlehealth/answer/14236613
