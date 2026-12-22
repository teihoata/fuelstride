# Runbook: deploying and operating the API

Fuelstride's server is two containers (decision D-10): the API (`apps/api`, built from the root
`Dockerfile`) and Postgres. `docker-compose.yml` runs both, applies database migrations when the API
starts, and keeps the database in the named volume `fuelstride_postgres-data`. The API image is
built and pushed to GitHub Container Registry by `.github/workflows/server-image.yml` on every push
to `main`.

## Prerequisites

- Docker Engine with the Compose plugin (`docker compose version`). This runbook was checked with
  Docker 29.10 and Compose 5.8 on Linux.
- Outbound HTTPS from the host for the Anthropic or Gemini API (whichever provider you configure),
  Resend and any provider OAuth endpoints you enable.
- A server running the API for real users needs a domain name and a TLS-terminating reverse proxy
  in front of port 8787 (Caddy, nginx or similar). The API itself speaks plain HTTP and expects the
  proxy to terminate TLS.

## Environment variables

The API validates its environment at boot with Zod (`apps/api/src/config.ts`). Missing or malformed
**required** values stop the process with `Invalid configuration: ...` and a list of what is wrong.
Missing **optional** values never stop the server: the feature is switched off with one warning line
in the startup log and its routes answer `503 feature_unavailable`.

Keep settings in a `.env` file beside `docker-compose.yml` on the server (it is git-ignored) and
`chmod 600 .env`. Compose reads `.env` for variable substitution and passes it into the API
container. Compose-only settings are replaced by the container environment in `docker-compose.yml`
(`NODE_ENV=production`, `HOST=0.0.0.0`, `PORT=8787`, `DATABASE_URL`).

### Compose settings

| Variable | Default | Meaning |
| --- | --- | --- |
| `POSTGRES_PASSWORD` | `fuelstride` (development only) | Postgres password, also used to build `DATABASE_URL`. Use URL-safe characters (for example `openssl rand -hex 16`); it is embedded in the connection URL. Only read by Postgres when the volume is first created: to change it later, update the role password in Postgres first (see below), then change `.env` and recreate the API. |
| `JWT_SECRET` | development value | Signs access tokens and peppers hashed sign-in codes. At least 32 characters. |
| `TOKEN_ENCRYPTION_KEY` | development value | 32 bytes as 64 hex characters or base64. Encrypts provider tokens and personal AI keys with AES-256-GCM. |
| `API_IMAGE` | `fuelstride-api:local` | Image the API service runs. Set to the GHCR image on a server; pin a `:<sha>` tag for rollbacks. |
| `API_PORT` | `8787` | Host port (or `127.0.0.1:8787` behind a reverse proxy) published for the API. |
| `LOG_LEVEL` | `info` | One of `fatal`, `error`, `warn`, `info`, `debug`, `trace`, `silent`. |
| `CORS_ALLOWED_ORIGINS` | empty | Comma-separated browser origins allowed by CORS, each an origin with no path (for example `https://app.example.test`). |
| `TRUST_PROXY` | `false` | Set `true` only when a reverse proxy on the same host sets `X-Forwarded-For`; otherwise clients could spoof their IP to evade rate limits. |

### API settings

| Variable | Required | Default | Meaning |
| --- | --- | --- | --- |
| `DATABASE_URL` | yes | built from `POSTGRES_PASSWORD` | `postgres://` or `postgresql://` URL. |
| `JWT_SECRET` | yes | - | At least 32 characters. Generate with `openssl rand -base64 48`. |
| `TOKEN_ENCRYPTION_KEY` | yes | - | 32 bytes, base64 or 64 hex characters. Generate with `openssl rand -hex 32`. |
| `NODE_ENV` | no | `development` (`production` in Compose) | `development`, `test` or `production`. |
| `HOST` | no | `0.0.0.0` | Listen address. |
| `PORT` | no | `8787` | Listen port inside the container. |
| `LOG_LEVEL` | no | `info` | Pino log level. |
| `FUELSTRIDE_AI_PROVIDER` | no | `anthropic` | AI provider for the operator key: `anthropic` or `gemini`. |
| `ANTHROPIC_API_KEY` | no | off | Operator Claude key, used when `FUELSTRIDE_AI_PROVIDER=anthropic` (the default). |
| `FUELSTRIDE_AI_MODEL` | no | `claude-opus-5-5` | Optional Claude model override. |
| `GEMINI_API_KEY` | no | off | Operator Gemini key, used when `FUELSTRIDE_AI_PROVIDER=gemini`. |
| `FUELSTRIDE_GEMINI_MODEL` | no | `gemini-helium` | Gemini model override (default checked 22/12/2026). |
| `EMAIL_PROVIDER` | no | off in production, `log` in development | `resend` or `log`. `log` writes sign-in codes to the log: development only. |
| `RESEND_API_KEY` | for Resend email | - | Resend API key. |
| `EMAIL_FROM` | for Resend email | - | Sender address, for example `Fuelstride <noreply@example.test>`. |
| `OURA_CLIENT_ID`, `OURA_CLIENT_SECRET` | no | off | Oura OAuth credentials. Both are required to enable the provider. |
| `WHOOP_CLIENT_ID`, `WHOOP_CLIENT_SECRET` | no | off | WHOOP OAuth credentials. |
| `POLAR_CLIENT_ID`, `POLAR_CLIENT_SECRET` | no | off | Polar OAuth credentials. |
| `WITHINGS_CLIENT_ID`, `WITHINGS_CLIENT_SECRET` | no | off | Withings OAuth credentials. |
| `GARMIN_CLIENT_ID`, `GARMIN_CLIENT_SECRET` | no | off | Garmin credentials (operator opt-in; see below). |
| `STRAVA_CLIENT_ID`, `STRAVA_CLIENT_SECRET` | no | off | Strava OAuth credentials (display only; see below). |
| `GOOGLE_HEALTH_CLIENT_ID`, `GOOGLE_HEALTH_CLIENT_SECRET` | no | off | Google Health credentials (operator opt-in; see below). |
| `OURA_WEBHOOK_VERIFICATION_TOKEN` | no | off | Oura webhook subscription handshake token. |
| `POLAR_WEBHOOK_SECRET` | no | off | Polar webhook HMAC signing secret. |
| `GARMIN_WEBHOOK_TOKEN` | no | off | Garmin push callback token (`?token=`); pushes fail closed without it. |
| `STRAVA_VERIFY_TOKEN` | no | off | Strava `hub.verify_token` expected on the webhook handshake. |
| `CORS_ALLOWED_ORIGINS` | no | empty | Comma-separated allowed origins. No browser origin is allowed by default. |
| `BODY_LIMIT_BYTES` | no | `1048576` | Maximum request body size. |
| `RATE_LIMIT_WINDOW_MS` | no | `60000` | Rate-limit window in milliseconds. |
| `RATE_LIMIT_IP_MAX` | no | `300` | Requests per IP per window. |
| `RATE_LIMIT_USER_MAX` | no | `120` | Requests per signed-in user per window. |
| `RATE_LIMIT_AUTH_MAX` | no | `15` | Requests per IP per window to `/v1/auth/*`. |
| `TRUST_PROXY` | no | `false` | Set `true` only behind a proxy that sets `X-Forwarded-For`. |
| `OTP_TTL_SECONDS` | no | `600` | Sign-in code lifetime. |
| `OTP_MAX_ATTEMPTS` | no | `5` | Attempts allowed per sign-in code. |
| `ACCESS_TOKEN_TTL_SECONDS` | no | `900` | Access JWT lifetime. |
| `REFRESH_TOKEN_TTL_DAYS` | no | `30` | Refresh token lifetime. |
| `REFRESH_REUSE_GRACE_SECONDS` | no | `30` | Retry grace for a just-rotated refresh token before reuse revokes the session family. |
| `COACH_DAILY_MESSAGE_LIMIT` | no | `50` | Maximum coach messages per signed-in user per local day. |
| `SSE_HEARTBEAT_MS` | no | `15000` | Interval for coach stream heartbeat comments. |

Back up the `.env` secrets (or keep them in a secret manager). In particular,
`TOKEN_ENCRYPTION_KEY` cannot be recovered from a database dump.

## First deploy

### From the source tree with Docker Compose

This path builds the image on the host and needs the repository on the server.

1. Clone the repository and create `.env` with fresh secrets:

   ```sh
   git clone https://github.com/teihoata/fuelstride.git /srv/fuelstride
   cd /srv/fuelstride
   {
     printf 'POSTGRES_PASSWORD=%s\n' "$(openssl rand -hex 16)"
     printf 'JWT_SECRET=%s\n' "$(openssl rand -base64 48)"
     printf 'TOKEN_ENCRYPTION_KEY=%s\n' "$(openssl rand -hex 32)"
   } > .env
   chmod 600 .env
   ```

2. Build and start both containers:

   ```sh
   docker compose up -d --build
   ```

   The first start creates the Postgres volume, waits for Postgres to become healthy, starts the
   API, applies the committed migrations in `apps/api/drizzle`, then listens on port 8787.

3. Check it is healthy and ready:

   ```sh
   docker compose ps
   curl -fsS http://localhost:8787/healthz
   curl -fsS http://localhost:8787/readyz
   ```

   `docker compose ps` shows both containers, with the API `Up ... (healthy)` after its health check
   passes. Both curl commands print `{"status":"ok"}`. `docker compose logs --tail=50 api` shows one
   warning per disabled optional feature and then `Fuelstride API listening`.

4. Put a TLS reverse proxy in front of the API. On the same host, set `API_PORT=127.0.0.1:8787` in
   `.env` and set `TRUST_PROXY=true` only if the proxy sets `X-Forwarded-For`. Then recreate the API:

   ```sh
   docker compose up -d --force-recreate api
   ```

### Deploying the published image on a server

The workflow pushes `ghcr.io/<owner>/fuelstride:latest` and an immutable `:<commit-sha>` tag for
every push to `main` that touches the server or workflow paths. This path needs no source tree or
Dockerfile on the server: only `docker-compose.yml` and `.env` beside each other.

1. Copy `docker-compose.yml` to `/srv/fuelstride`, create `.env` with fresh secrets as above, and
   add the image reference:

   ```sh
   cd /srv/fuelstride
   {
     printf 'POSTGRES_PASSWORD=%s\n' "$(openssl rand -hex 16)"
     printf 'JWT_SECRET=%s\n' "$(openssl rand -base64 48)"
     printf 'TOKEN_ENCRYPTION_KEY=%s\n' "$(openssl rand -hex 32)"
     printf 'API_IMAGE=%s\n' 'ghcr.io/teihoata/fuelstride:latest'
   } > .env
   chmod 600 .env
   ```

2. Log in to GitHub Container Registry if the package is private (a personal access token with
   `read:packages`):

   ```sh
   docker login ghcr.io -u <github-user> --password-stdin
   ```

3. Pull the images and start without building on the server:

   ```sh
   docker compose pull
   docker compose up -d --no-build
   docker compose ps
   curl -fsS http://localhost:8787/readyz
   ```

### Updating and rolling back

- Update to the newest image: `docker compose pull && docker compose up -d --no-build`. The API
  container is recreated; Postgres and its volume are left alone. Migrations run on start.
- Roll back: set `API_IMAGE=ghcr.io/teihoata/fuelstride:<previous-sha>` in `.env` and run
  `docker compose up -d --no-build`. Only roll back across migrations that are backward compatible;
  restore a backup if a release changed data incompatibly.

## Migrations

Migrations are SQL files committed under `apps/api/drizzle` and baked into the image. They are
applied automatically by the API at boot (`drizzle-orm` migrator) **before** the HTTP server starts.
There is no separate migration step to run.

- Applied migrations are recorded in `drizzle.__drizzle_migrations`. To list them:

  ```sh
  docker compose exec postgres psql -U fuelstride -d fuelstride \
    -c 'select id, hash, created_at from drizzle.__drizzle_migrations order by created_at;'
  ```

- If a migration fails, the API container logs `database migration failed` with `errorName`, closes
  the connection and exits with a non-zero status. The `unless-stopped` restart policy retries it.
  Fix the cause (see `/readyz` failures below), then watch `docker compose logs -f api`. The API
  never serves requests against a database whose migrations failed.
- To add a migration: change `apps/api/src/db/schema.ts`, run `npm ci` and
  `npm run db:generate --workspace=@fuelstride/api` from the repository root, review the generated
  SQL under `apps/api/drizzle`, and commit it with the schema change. Never edit a migration that
  has already been applied to a database; add a new one.

## Backups and restore

Back up two things: the Postgres database and the `.env` secrets. The named volume
`fuelstride_postgres-data` holds the database files; use logical dumps rather than copying the
volume while Postgres is running.

### Backup

`pg_dump` in custom format is safe while the API is running:

```sh
docker compose exec -T postgres pg_dump -U fuelstride -d fuelstride \
  --format=custom --no-owner > "backup-$(date +%Y%m%d-%H%M%S).dump"
```

Copy the dump off the host (object storage, another machine) and schedule it with cron or a timer.
For example, a daily 02:15 job on the server running Compose in `/srv/fuelstride`:

```cron
15 2 * * * cd /srv/fuelstride && docker compose exec -T postgres pg_dump -U fuelstride -d fuelstride --format=custom --no-owner | gzip > /var/backups/fuelstride-$(date +\%F).dump.gz
```

Keep the `.env` file (especially `TOKEN_ENCRYPTION_KEY`) in a separate secret store. A dump restored
without the matching `TOKEN_ENCRYPTION_KEY` cannot decrypt stored provider tokens or personal AI keys.

If you use the gzipped cron backup above, decompress it while restoring:
`gunzip -c /var/backups/fuelstride-YYYY-MM-DD.dump.gz | docker compose exec -T postgres pg_restore -U fuelstride -d fuelstride --no-owner`.

### Restore

Restoring replaces the current database contents. Stop the API first so nothing writes during the
restore:

```sh
docker compose stop api
docker compose exec -T postgres psql -U fuelstride -d postgres -v ON_ERROR_STOP=1 \
  -c 'DROP DATABASE fuelstride WITH (FORCE);' \
  -c 'CREATE DATABASE fuelstride OWNER fuelstride;'
docker compose exec -T postgres pg_restore -U fuelstride -d fuelstride --no-owner < backup-YYYYMMDD-HHMMSS.dump
docker compose start api
curl -fsS http://localhost:8787/readyz
```

The API applies any newer migrations when it starts. If the backup was taken on the same release
this is a no-op; if the backup is older, the migrations are applied on top of the restored data.
Check `docker compose logs api` and `curl -fsS http://localhost:8787/readyz` afterwards. Restore into
a scratch database first when practising.

## Key rotation

### Rotating `JWT_SECRET`

`JWT_SECRET` signs 15-minute HS256 access tokens and peppers (HMACs) hashed sign-in codes.
Refresh tokens are opaque random values stored as plain SHA-256 hashes, not keyed by this secret.
Rotating it means:

- existing access tokens are rejected with `401 unauthorized` until the app refreshes;
- unredeemed sign-in codes no longer verify (the person requests a new code);
- active sessions keep working, because refresh tokens still match and the refreshed access token
  is signed with the new secret.

Procedure:

```sh
# Edit .env and replace the JWT_SECRET line with a new value:
#   openssl rand -base64 48
docker compose up -d --force-recreate api
curl -fsS http://localhost:8787/readyz
docker compose logs --tail=20 api
```

There is no database change. Rotate on suspicion of compromise; expect a short burst of 401s and
refreshes.

### Rotating `TOKEN_ENCRYPTION_KEY`

`TOKEN_ENCRYPTION_KEY` is the AES-256-GCM key for provider connection tokens and personal AI keys.
The API currently reads a single key, so ciphertext written under the old key cannot be decrypted
after the key changes:

- changing the key makes existing provider connections unreadable until each affected person
  disconnects and reconnects that provider (which stores new tokens under the new key); each
  connection's stored key id is kept so a future multi-key rotation can read older ciphertext;
- plan the rotation for a quiet period and tell people they may need to reconnect.

Procedure:

```sh
# Edit .env and replace the TOKEN_ENCRYPTION_KEY line with a new value:
openssl rand -hex 32
docker compose up -d --force-recreate api
curl -fsS http://localhost:8787/readyz
```

Keep the old key until you have confirmed the new one works and no connection still needs it. If a
bad key is entered, the API refuses to boot with `Invalid configuration: TOKEN_ENCRYPTION_KEY: ...`
in `docker compose logs api`; put the old value back and recreate the container.

### Changing the Postgres password

`POSTGRES_PASSWORD` only initialises the database on first start. To change it later, change the
role password in Postgres, update `.env`, and recreate the API so its `DATABASE_URL` uses the new
password:

```sh
docker compose exec postgres psql -U fuelstride -d fuelstride \
  -c "ALTER ROLE fuelstride WITH PASSWORD '<new-url-safe-password>';"
# update the POSTGRES_PASSWORD line in .env to the same value
docker compose up -d --force-recreate api
curl -fsS http://localhost:8787/readyz
```

## Turning providers and optional features on

Every optional feature is off until its credentials are present. Turning one on means adding the
variables to `.env` and recreating the API so it re-reads them:

```sh
docker compose up -d --force-recreate api
docker compose logs --tail=30 api   # the matching "is disabled" warning is gone
```

Startup warnings name exactly what is missing:

- **AI features**: choose `FUELSTRIDE_AI_PROVIDER` (`anthropic` by default, or `gemini`) and set
  its operator key (`ANTHROPIC_API_KEY` or `GEMINI_API_KEY`). Without it the log says
  `AI features have no operator key: provider "anthropic" is configured but ANTHROPIC_API_KEY is not set.`
  (or the matching `gemini`/`GEMINI_API_KEY` line). People can still add a personal AI key with
  `PUT /v1/settings/ai`; with no operator key and no personal key, AI routes answer
  `503 feature_unavailable`.
- **Email sign-in**: set `EMAIL_PROVIDER=resend`, `RESEND_API_KEY` and `EMAIL_FROM`. Without a
  sender in production the log says `Email is disabled: set EMAIL_PROVIDER=resend with
  RESEND_API_KEY and EMAIL_FROM to send sign-in codes.` and sign-in routes answer
  `503 feature_unavailable`. Do not use `EMAIL_PROVIDER=log` in production: it writes the sign-in
  code into the container log.
- **Cloud providers**: set both `<PREFIX>_CLIENT_ID` and `<PREFIX>_CLIENT_SECRET`. If either is
  missing the log says, for example, `Oura is disabled: OURA_CLIENT_ID and OURA_CLIENT_SECRET are
  not set.`

| Provider | Env prefix | Notes |
| --- | --- | --- |
| Oura | `OURA_` | Self-serve OAuth. |
| WHOOP | `WHOOP_` | Self-serve OAuth. |
| Polar | `POLAR_` | Self-serve OAuth. |
| Withings | `WITHINGS_` | Self-serve OAuth. |
| Garmin | `GARMIN_` | Operator opt-in: needs Garmin programme approval and "Garmin" attribution; not served to external agents. |
| Strava | `STRAVA_` | Display only: Strava API data is forbidden for AI and external agents and is purged after 7 days. |
| Google Health | `GOOGLE_HEALTH_` | Operator opt-in, restricted scopes; keep off until Google review passes. |

When you register the OAuth application with the provider, its redirect URL is
`https://<api-host>/v1/connections/<provider>/callback` (for example
`https://api.example.test/v1/connections/oura/callback`).

## Logs and health

The API writes one JSON object per line to stdout (`pino`). Docker stores it with `json-file`
logging, rotated at 10 MB with 5 files per service (configured in `docker-compose.yml`).

- Follow API logs: `docker compose logs -f --tail=100 api`
- Follow Postgres logs: `docker compose logs -f --tail=100 postgres`
- Errors since a time: `docker compose logs --since 1h api | grep '"level":50'`
- Change verbosity in `.env` (`LOG_LEVEL=debug`), recreate the API, and set it back to `info` after
  investigating.

Request logs contain `requestId`, `method`, `path`, `status` and `durationMs`; error logs carry
`errorName`; no request bodies, emails, tokens or health data are logged. Responses include the
same `x-request-id` header so a request can be matched to its log line. On shutdown the API logs
`shutting down` and `Fuelstride API stopped` after finishing in-flight work; Compose gives it 30
seconds (`stop_grace_period`).

Health checks:

- `GET /healthz` answers `200 {"status":"ok"}` whenever the process is listening. It does not touch
  the database.
- `GET /readyz` runs `select 1` against Postgres and answers `200 {"status":"ok"}` or
  `503 {"status":"unavailable"}`.
- The image's Docker `HEALTHCHECK` calls `/readyz` every 10 seconds (timeout 5 seconds, start
  period 15 seconds, 3 retries). `docker compose ps` shows `(healthy)` or `(unhealthy)` from it.

## What each `/readyz` failure means

| What you see | What it means | What to check and do |
| --- | --- | --- |
| `200 {"status":"ok"}` | The API is running, migrations succeeded at boot, and `select 1` reached Postgres. | Nothing. |
| `503 {"status":"unavailable"}` | The API process is alive but the database query failed. The log has `readiness check failed: database is unreachable` with `errorName`. | Check `docker compose ps` and `docker compose logs postgres`. Usually Postgres is stopped, restarting, unhealthy, or full. Confirm with `docker compose exec postgres pg_isready -U fuelstride -d fuelstride`. Also check `DATABASE_URL` matches `POSTGRES_PASSWORD` (a password changed in Postgres but not in `.env`, or a URL special character in the password). When Postgres is back the next check succeeds; restart the API only if it does not recover. |
| `curl: (56) ... Connection reset` or `(7) Failed to connect` on port 8787 | Nothing is listening: the API container is stopped, crash-looping, or never reached the listening step. | `docker compose ps` and `docker compose logs --tail=100 api`. `Invalid configuration: ...` means a missing or malformed required env value (fix `.env`, recreate). `database migration failed` means migrations could not run against the database (see above). If Postgres is stopped abruptly, the current API process exits on the dropped Postgres connection; the `unless-stopped` restart policy brings it back once Postgres is healthy, or run `docker compose up -d` to start it sooner. |
| Container status `(unhealthy)` | Docker's health check has failed 3 times in a row (30 seconds): either `/readyz` returned 503 or timed out, or the process is down. `(health: starting)` during the first 15 seconds after start is normal. | Read the two rows above to tell a database outage from a dead process, and check `docker compose logs api`. If the health check times out (5 seconds) while the API still answers curl slowly, check host CPU/memory and Postgres load. |
| `/readyz` is `200` but app routes answer `503 feature_unavailable` | Not a readiness failure: the server is healthy and that optional feature is switched off. | Look for its `... is disabled` line at startup and configure it under "Turning providers and optional features on". |
| `502` or `503` from your reverse proxy | The proxy cannot reach the API on its configured upstream port. | Confirm `docker compose ps` shows the API healthy and that `API_PORT` in `.env` matches the proxy's upstream. Check the proxy's own error log. |

## Stopping and cleaning up

- `docker compose stop` stops both containers and keeps the Postgres volume.
- `docker compose down` removes the containers and network and keeps the volume and its data.
- `docker compose down -v` **deletes the Postgres volume and all data**. Take and verify a backup
  first; use it only to start from an empty database.
