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
