# @fuelstride/connectors

Cloud provider adapters for the Fuelstride server. Every adapter implements `ProviderAdapter`
(`src/types.ts`): OAuth authorization, code exchange, refresh, revocation, incremental sync into
core `Workout`, `MetricSample` and `SleepSession` records, and optional webhook verification and
parsing.

Shared pieces:

- `http.ts`: fetch-based `HttpClient` with per-request timeouts, retries on 429 and 5xx honouring
  `Retry-After`, and typed `ConnectorError` codes (`auth_expired`, `rate_limited`,
  `provider_down`, plus request/response/webhook errors).
- `oauth.ts`: PKCE S256 verifier/challenge helpers, random state and authorization URL builder.
- `hmac.ts`: constant-time HMAC-SHA256 verification for signed webhooks.
- `fixture.ts`: `FixtureHarness` replays recorded responses in order and fails on unexpected calls,
  so adapter tests never touch the network.
- `registry.ts`: registered adapters with their core `SourcePolicy` and whether their required
  environment keys are set.
- `oura/`: reference adapter for Oura API v2 (sleep, daily sleep, daily readiness, daily activity,
  heart rate, workouts, VO2 max). Refresh tokens are single-use, so every refresh requires and
  returns a new `refreshToken`. `fetchSince(tokens, cursor)` uses a `YYYY-MM-DD` cursor, starts 30
  days back when `cursor` is `null`, and returns the UTC date as `nextCursor` so the current day is
  fetched again on the next sync and upserts stay idempotent. Record IDs are deterministic UUID v7
  values derived from `sourceRecordId`.
- `whoop/`: WHOOP API v2 adapter for cycles and strain, recovery (recovery score, HRV rMSSD,
  resting heart rate, SpO2), sleep stages and workouts. OAuth enforces WHOOP's eight-character
  `state` rule (`generateWhoopState`), refresh tokens rotate on every refresh, and webhooks are
  verified with base64 HMAC-SHA256 over `X-WHOOP-Signature-Timestamp` followed by the raw body.
  `fetchSince(tokens, cursor)` uses an ISO timestamp cursor (`null` starts 30 days back) and returns
  the sync end time as `nextCursor`. Sport names map through an explicit table with an `other`
  fallback. WHOOP's absolute `skin_temp_celsius` is parsed but not emitted because core only has
  the `skin_temp_delta_c` deviation metric (D-16).
- `polar/`: Polar AccessLink v3 adapter for exercises, sleep, nightly recharge, daily activity and
  cardio load. Tokens are long-lived with no refresh grant (refresh fails with `auth_expired`), the
  OAuth token response's `x_user_id` is kept as `providerUserId`, and each user is registered through
  `registerUser` (`POST /v3/users`). `revoke` deregisters the Polar user. Webhooks are verified with
  hex HMAC-SHA256 against `Polar-Webhook-Signature` using the webhook signing secret. Sports map
  through an explicit table (`detailed_sport_info` first) with an `other` fallback. Required
  environment keys include `POLAR_WEBHOOK_SECRET`, the signing key Polar returns when the webhook is
  created.
- `withings/`: Withings Public API adapter (weight, fat percentage and mass, muscle mass, bone mass
  via `value × 10^unit`, daily activity and sleep summaries, `action=requesttoken` token exchange,
  rotating refresh tokens, signed revocation, notification subscriptions and webhook parsing).
- `googleHealth/`: Google Health API v4 adapter (exercise, steps, sleep, heart rate, resting heart
  rate, HRV, weight, body fat and VO2 max through `dataPoints` list and `:reconcile`), OAuth 2 with
  PKCE, marked `operator_opt_in` by the core source policy.
- `garmin/`: Garmin Connect Developer Program adapter behind `operator_opt_in`. OAuth 2 with PKCE
  (`authorizeUrl` requires a code challenge, `exchangeCode` requires the verifier and fetches the
  Garmin user id), rotating refresh tokens, and revocation by deleting the user registration. Push
  webhooks map Health API data (dailies, sleeps, HRV, stress/Body Battery, body composition, user
  metrics) and Activity API summaries to core records; every returned record carries the `Garmin`
  attribution text in `AttributedRecord.attribution`. Stress-level values are parsed but not stored
  because core `MetricType` has no stress score yet; Body Battery is stored. `parsePush(request,
userId)` verifies and returns attributed records; `parseWebhook` returns the generic event.
  Garmin does not sign pushes, so verification checks the `garmin-client-id` header and a secret
  `token` query parameter on the registered callback URL, failing closed if no `webhookToken` is
  configured. `fetchSince` uses the
  Enterprise ping/pull endpoints; all portal-approval-dependent paths and query names live in
  `endpoints.ts` for the operator to confirm on approval.
- `strava/`: Strava API v3 adapter behind `operator_opt_in`. Server-side OAuth code exchange with
  rotating refresh tokens and `POST /oauth/revoke` (Basic auth), activity list and detail mapping to
  `Workout` records, the single push subscription API with the `hub.challenge` handshake and
  `hub.verify_token` check, and `X-RateLimit-*` / `X-ReadRateLimit-*` header parsing returned as
  `rateLimit` on each fetch. `STRAVA_METADATA` (and the adapter's `metadata`) states the source
  policy: display only, `aiUse: 'forbidden'`, `externalAgents: false`, `maxRetentionDays: 7`,
  availability `operator_opt_in`. The `fetchSince` cursor is Unix epoch seconds, with a one-hour
  overlap before it to catch late uploads. Strava push events are not signed; the subscription
  handshake verifies the token and an optional `subscriptionId` filters events.
