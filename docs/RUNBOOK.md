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
| `PUBLIC_URL` | for Google sign-in | unset (`https://fuelstride.marcusball.nz` on the NAS) | The server's public origin. Builds the redirect addresses for Google sign-in and, when set, for provider connections. |
| `LEGAL_OPERATOR_NAME` | no | unset | Who `/privacy` and `/terms` say runs the server. |
| `LEGAL_CONTACT_EMAIL` | no | unset | The address those pages give for questions. Must be a valid email address. Unset, they say to contact the person who runs the server. |
| `GOOGLE_SIGNIN_CLIENT_ID`, `GOOGLE_SIGNIN_CLIENT_SECRET` | no | off | Google sign-in OAuth client. Not the `GOOGLE_HEALTH_*` client. |
| `AUTH_ALLOWED_EMAILS` | for Google sign-in in production | unset | Addresses that may sign in, comma separated; `*` for anyone. See "Who may sign in" below. |
| `EMAIL_PROVIDER` | no | off in production, `log` in development | `resend` or `log`. `log` writes sign-in codes to the log: development only. |
| `RESEND_API_KEY` | for Resend email | - | Resend API key. |
| `EMAIL_FROM` | for Resend email | - | Sender address, for example `Fuelstride <noreply@example.test>`. |
| `OURA_CLIENT_ID`, `OURA_CLIENT_SECRET` | no | off | Oura OAuth credentials. Both are required to enable the provider. |
| `WHOOP_CLIENT_ID`, `WHOOP_CLIENT_SECRET` | no | off | WHOOP OAuth credentials. |
| `POLAR_CLIENT_ID`, `POLAR_CLIENT_SECRET` | no | off | Polar OAuth credentials. |
| `WITHINGS_CLIENT_ID`, `WITHINGS_CLIENT_SECRET` | no | off | Withings OAuth credentials. |
| `GARMIN_CLIENT_ID`, `GARMIN_CLIENT_SECRET` | no | off | Garmin credentials (operator opt-in; see below). |
| `GARMIN_PERSONAL_API_ENABLED` | no | `false` | Let each person connect Garmin with their own Garmin Connect Personal API key. Personal, non-commercial use only. |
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

### Who may sign in

With `AUTH_ALLOWED_EMAILS` unset, email codes work for any address and Google sign-in is off in
production. Once it is set, only the addresses it names can sign in by either route, and removing
one ends that person's access at their next request (sessions, refresh and personal access tokens).
To remove the last person, leave the line as `AUTH_ALLOWED_EMAILS=`, which lets nobody in; deleting
the line lifts the restriction. Restart the API container after a change
(`docker compose ... up -d --force-recreate api`). Addresses are compared without regard to case.

Back up the `.env` secrets (or keep them in a secret manager). In particular,
`TOKEN_ENCRYPTION_KEY` cannot be recovered from a database dump.

### Privacy and terms pages

The server publishes `docs/PRIVACY.md` and `docs/TERMS.md` as web pages at `/privacy` and `/terms`,
with no sign-in. It reads both files when it starts and the image carries them, so a text change
reaches the live server through the usual build and deploy. When you change the text, change its
`Effective date` (dd/mm/yyyy, New Zealand time). Set `LEGAL_OPERATOR_NAME` and
`LEGAL_CONTACT_EMAIL` in `.env` to say who to contact.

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

## Hosting on a Synology NAS

The owner hosts the API on a Synology NAS (DSM 7, x86-64, Docker with Compose). The repository
carries `docker-compose.nas.yml` (Compose project `fuelstride`) and
`.github/workflows/deploy-nas.yml` ("Deploy to NAS"); the image itself is built on GitHub by
`server-image.yml`, never on the NAS.

### Folder layout

Everything lives under `/volume1/docker/fuelstride/` on the NAS:

| Path | What it is |
| --- | --- |
| `src/` | A copy of the repository at the deployed commit, written by the deploy workflow (`rsync -a --delete`, without `.git`, `.github`, `node_modules` or build output). Contains `docker-compose.nas.yml`. |
| `pgdata/` | Postgres data, bind-mounted into the `fuelstride-db` container at `/var/lib/postgresql`. No named volume, so it is visible and easy to back up. |
| `.env` | Secrets and settings, created once by the owner, mode `600`, never committed and never written by the workflow. Compose reads it with `--env-file ../.env` (from `src/`) and passes it to the API container as `env_file`. |

Inside the GitHub Actions runner on the NAS, `/deploy` is `/volume1/docker`, so the workflow uses
`/deploy/fuelstride/src` and `/deploy/fuelstride/.env`. Containers are named `fuelstride-api` and
`fuelstride-db`. Only the API port is published on the NAS host: `${API_HOST_PORT:-3187}` (3000
and 3100 are taken by other services on the NAS; set `API_HOST_PORT` in `.env` only if 3187 is also
taken). Postgres is not published on the host. The compose file sets `NODE_ENV=production`,
`TRUST_PROXY=true` (Cloudflare Tunnel is one proxy hop and sets `X-Forwarded-For`), the health check
against `/readyz`, `restart: unless-stopped` and the same 10 MB × 5 log limits as
`docker-compose.yml`.

### One-time owner steps

1. **Create the folder and `.env` on the NAS.** The three required variables are checked by the
   deploy workflow before it does anything, and again by the API at boot:

   ```sh
   sudo mkdir -p /volume1/docker/fuelstride/pgdata
   sudo touch /volume1/docker/fuelstride/.env
   sudo chmod 600 /volume1/docker/fuelstride/.env
   sudoedit /volume1/docker/fuelstride/.env
   ```

   Required variables and how to generate each value:

   | Variable | Generate with | Notes |
   | --- | --- | --- |
   | `POSTGRES_PASSWORD` | `openssl rand -hex 16` | URL-safe: it is embedded in `DATABASE_URL`. Only read when `pgdata/` is first initialised (see "Changing the Postgres password" above). |
   | `JWT_SECRET` | `openssl rand -base64 48` | At least 32 characters. |
   | `TOKEN_ENCRYPTION_KEY` | `openssl rand -hex 32` | 64 hex characters (or 32 random bytes as base64). Keep a copy off the NAS: a database dump without this key cannot decrypt stored provider tokens or personal AI keys. |

   Add optional settings as features are turned on, using the variable names in "Environment
   variables" above. To let people sign in with Google add `GOOGLE_SIGNIN_CLIENT_ID`,
   `GOOGLE_SIGNIN_CLIENT_SECRET` and `AUTH_ALLOWED_EMAILS` (`PUBLIC_URL` already defaults to the
   public address); see `docs/OWNER_CHECKLIST.md`. Then: `EMAIL_PROVIDER=resend`, `RESEND_API_KEY`, `EMAIL_FROM`; `ANTHROPIC_API_KEY`
   (or `FUELSTRIDE_AI_PROVIDER=gemini` and `GEMINI_API_KEY`); provider `*_CLIENT_ID` /
   `*_CLIENT_SECRET` pairs and webhook secrets; `LEGAL_OPERATOR_NAME` and `LEGAL_CONTACT_EMAIL`;
   `LOG_LEVEL`; `API_HOST_PORT`.

   The public API address is `https://fuelstride.marcusball.nz` (decision D-36). Put the public
   web origin (the browser app URL that calls the API) in `CORS_ALLOWED_ORIGINS` in `.env`. OAuth
   callbacks use `PUBLIC_URL`, because the tunnel ends TLS and a request looks like `http://`; register
   `https://fuelstride.marcusball.nz/v1/connections/<provider>/callback` with each provider, as
   described under "Turning providers and optional features on".

2. **Give the runner access to the image.** The workflow logs in to `ghcr.io` with its
   `GITHUB_TOKEN` (`packages: read`), so `ghcr.io/<owner>/fuelstride:<commit-sha>` works when the
   package is linked to this repository (the `server-image` workflow's labels do that) or made
   public. If pulls are refused with `denied`, check the package's visibility and linked repository
   under the owner's GitHub packages settings.

3. **Start a self-hosted Actions runner on the NAS.** In the repository, Settings → Actions →
   Runners → New self-hosted runner, choose Linux x64, and run it on the NAS (as a user that can
   reach the Docker socket, `rsync`, and `/volume1/docker`). Give the runner the labels
   `synology` (it always has `self-hosted`) and keep it running under Container Manager or a
   service. The job uses no secrets other than the ephemeral `GITHUB_TOKEN`.

4. **Point the Cloudflare Tunnel at the API.** In Cloudflare Zero Trust → Networks → Tunnels, add
   the public API hostname `fuelstride.marcusball.nz` to the tunnel running on the NAS with service URL
   `http://host.docker.internal:3187` (or the `API_HOST_PORT` chosen in `.env`). TLS ends at
   Cloudflare and the API sees plain HTTP from the tunnel. Do not expose port 3187 on the internet
   directly; if the NAS firewall allows it on the LAN only, that is enough for the tunnel.

5. **Set the repository variable `NAS_DEPLOY` to `on`.** Settings → Secrets and variables →
   Actions → Variables → New repository variable. While it is unset, "Deploy to NAS" runs are
   skipped on the GitHub-hosted side and never queue a job on the runner. Remove it or set it to
   anything else to pause deployments.

6. **First deploy.** Either push a change under `apps/`, `packages/`, `design/`, `Dockerfile`,
   `package.json` or run "server-image" and then "Deploy to NAS" from the Actions tab, or deploy by
   hand as below. Check `curl -fsS http://localhost:3187/healthz` and `/readyz` on the NAS (or the
   public URL) afterwards. The first start initialises `pgdata/`, applies migrations and logs one
   warning per disabled optional feature.

### Deploying by hand

- **From GitHub:** Actions → Deploy to NAS → Run workflow on `main`. The image tag is the commit
  at `main`'s head; it must have been pushed by "server-image" for that same commit (run
  "server-image" on `main` first if the commit only changed files outside its paths).
- **On the NAS over SSH:** the runner's login is not needed; log in to `ghcr.io` once on the shell
  if the package is private, then run from `src/`:

  ```sh
  cd /volume1/docker/fuelstride/src
  export API_IMAGE="ghcr.io/<owner>/fuelstride:<commit-sha>"
  docker compose -p fuelstride --env-file ../.env -f docker-compose.nas.yml pull
  docker compose -p fuelstride --env-file ../.env -f docker-compose.nas.yml up -d
  docker compose -p fuelstride --env-file ../.env -f docker-compose.nas.yml ps
  curl -fsS http://localhost:3187/readyz
  ```

  Never run `docker compose config` on the NAS: it prints every secret from `.env`. `ps` showing
  both containers healthy and `/readyz` answering `{"status":"ok"}` means the deploy succeeded.
  Editing `.env` takes effect on the API with
  `docker compose -p fuelstride --env-file ../.env -f docker-compose.nas.yml up -d --force-recreate api`.

### Rolling back

Each deploy tags the image the running `fuelstride-api` container used as
`ghcr.io/<owner>/fuelstride:previous` before pulling the new one. If a deploy fails, the workflow
prints the API and Postgres logs and this one-line command:

```sh
API_IMAGE=ghcr.io/<owner>/fuelstride:previous docker compose -p fuelstride --env-file /volume1/docker/fuelstride/.env -f /volume1/docker/fuelstride/src/docker-compose.nas.yml up -d --force-recreate api
```

Run it from anywhere on the NAS, then check `docker compose ... ps` and
`curl -fsS http://localhost:3187/readyz`. `:previous` is overwritten by the next successful
deploy's predecessor, so it is one step back; to restore an older commit, use its `:<commit-sha>`
tag as `API_IMAGE` instead. Only roll back across migrations that are backward compatible; if a
release changed data incompatibly, restore the backup instead.

### Backing up and restoring Postgres from `pgdata/`

Back up with `pg_dump` rather than copying `pgdata/` while Postgres is running (a raw copy can be
inconsistent). From `src/`:

```sh
cd /volume1/docker/fuelstride/src
docker compose -p fuelstride --env-file ../.env -f docker-compose.nas.yml exec -T postgres \
  pg_dump -U fuelstride -d fuelstride --format=custom --no-owner \
  > /volume1/docker/fuelstride/backup-$(date +%Y%m%d-%H%M%S).dump
```

Copy the dump off the NAS (and keep `.env` in a secret manager separately). To restore, stop the
API, recreate the database, load the dump and start the API again:

```sh
cd /volume1/docker/fuelstride/src
compose=(docker compose -p fuelstride --env-file ../.env -f docker-compose.nas.yml)
"${compose[@]}" stop api
"${compose[@]}" exec -T postgres psql -U fuelstride -d postgres -v ON_ERROR_STOP=1 \
  -c 'DROP DATABASE fuelstride WITH (FORCE);' \
  -c 'CREATE DATABASE fuelstride OWNER fuelstride;'
"${compose[@]}" exec -T postgres pg_restore -U fuelstride -d fuelstride --no-owner \
  < /volume1/docker/fuelstride/backup-YYYYMMDD-HHMMSS.dump
"${compose[@]}" start api
curl -fsS http://localhost:3187/readyz
```

The API applies any newer migrations when it starts. `pgdata/` itself is a normal folder under
`/volume1/docker/fuelstride/`, so DSM's Hyper Backup or snapshots can also copy it while the stack
is stopped (`docker compose -p fuelstride ... stop`); use `pg_dump` for backups taken while it runs.

### Testing the compose file locally

`docker-compose.nas.yml` reads `.env` from `../.env`, so validate it from a scratch folder laid
out like the NAS (`<tmp>/src/docker-compose.nas.yml` and `<tmp>/.env` with invented values), and
override the data path to keep the NAS bind mount out of a test run:

```sh
docker compose -p fuelstride --env-file <tmp>/.env -f <tmp>/src/docker-compose.nas.yml \
  config --quiet
PGDATA_PATH=<tmp>/pgdata API_HOST_PORT=3187 API_IMAGE=ghcr.io/<owner>/fuelstride:<tag> \
  docker compose -p fuelstride --env-file <tmp>/.env -f <tmp>/src/docker-compose.nas.yml up -d
```

## A local server with realistic data

For trying the apps without real accounts. From the repo root, after `npm ci`:

```
npm run demo
```

It serves `http://127.0.0.1:8787` from an in-memory database holding about 180 days of an invented
runner, synced through the Garmin adapter (against a stand-in, never Garmin) and the Apple Health
ingest route, with a goal, an accepted plan, a week of meals, a grocery list and a few invented
prices. Nothing is kept when it stops.

- Sign in as `mere.parata@example.test`. No email is sent: the six-digit code is in the server log.
- `PORT` and `HOST` change where it listens. It listens on this machine only; set `HOST=0.0.0.0`
  only on a network you trust, because anyone who can reach it and read its log can sign in.
- AI features are off. Set `GEMINI_API_KEY` in the environment to use the real Gemini API.

To judge real AI answers for the same person (plan, meals, coach; `beginner` for someone with no
history), after `npm run build`, with `GEMINI_API_KEY` set. It costs money, so it is not part of the
tests; `MAX_AI_CALLS` (default 20) caps the calls and a quota error ends the run.

```
cd apps/api && npx tsx test/realistic/ai-run.ts plan meals coach
```

### Walking the iPhone app through it

The `full` job runs a few journeys (`LiveJourneyUITests`) against this server and asserts what is on
screen. The `live` dispatch of the iOS workflow runs the app in a simulator on the Mac against a second
local server (`apps/api/test/realistic/live.ts`), with no canned responses. The server listens on
that machine only, holds three invented people (half a year, two weeks, nothing), stands in for the
AI, and its `/__live` routes hand out sign-in codes and make it fail on request. It lives in `test/`
and is never built into the image; the Release app cannot reach it.

```sh
gh workflow run ios.yml --ref <branch> -f live=true
# Only some areas (each test takes a few minutes):
gh workflow run ios.yml --ref <branch> -f live=true -f live_tests=testC_Shop,testE_Settings
```

The screenshots and accessibility trees come back as the `ios-live-screens` artifact, saved as they
are taken, so a run that is cut short still leaves them.

For a large Apple Health export to import by hand:
`npx tsx test/realistic/apple-export.ts <folder>` in `apps/api`, then zip the
`apple_health_export` folder it writes (about 90 MB, 4 MB zipped).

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
- **Google sign-in**: set `GOOGLE_SIGNIN_CLIENT_ID`, `GOOGLE_SIGNIN_CLIENT_SECRET`, `PUBLIC_URL`
  and, in production, `AUTH_ALLOWED_EMAILS`. The log says which is missing, for example
  `Google sign-in is disabled: PUBLIC_URL is not set.` Register
  `<PUBLIC_URL>/v1/auth/google/callback` as the client's redirect address. Check with
  `curl https://<api-host>/v1/auth/methods`.
- **Email sign-in** (optional when Google sign-in is on): set `EMAIL_PROVIDER=resend`, `RESEND_API_KEY` and `EMAIL_FROM`. Without a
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
| Garmin (personal key) | `GARMIN_PERSONAL_API_ENABLED=true` | No client id. Each person creates a key at <https://connect.garmin.com/app/settings/personalApiToken> and pastes it in the app. Garmin allows it only for their own, non-commercial use. Takes precedence over the business credentials. |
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
