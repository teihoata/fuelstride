import { PGlite } from '@electric-sql/pglite';
import type { AiClient, CoachAgent } from '@fuelstride/ai';
import type { ProviderAdapter, ProviderId } from '@fuelstride/connectors';
import { drizzle } from 'drizzle-orm/pglite';
import { migrate } from 'drizzle-orm/pglite/migrator';
import type { Hono } from 'hono';
import { pino, type Logger } from 'pino';

import { createAppRuntime } from '../src/app.js';
import type { FetchLike } from '../src/auth/google.js';
import type { AiKeyVerifier, AiProviderFactory } from '../src/ai/service.js';
import { loadConfig, type Config, type RateLimits } from '../src/config.js';
import { MIGRATIONS_FOLDER, type Database } from '../src/db/client.js';
import { schema } from '../src/db/schema.js';
import type { EmailMessage, EmailSender } from '../src/email.js';
import type { AppEnv } from '../src/http/app-env.js';
import type { AppDeps } from '../src/http/deps.js';
import { FixedWindowRateLimiter } from '../src/http/rateLimit.js';

export const TEST_LOCAL_DATE = '2026-12-21T00:00:00.000Z';

export const TEST_ENCRYPTION_KEY = Buffer.alloc(32, 7).toString('base64');

export const BASE_TEST_ENV: NodeJS.ProcessEnv = {
  NODE_ENV: 'test',
  DATABASE_URL: 'postgres://test:test@localhost:5432/fuelstride_test',
  JWT_SECRET: 'test-jwt-secret-that-is-at-least-32-characters-long',
  TOKEN_ENCRYPTION_KEY: TEST_ENCRYPTION_KEY,
  EMAIL_PROVIDER: 'log',
};

const TRUNCATE_SQL =
  'TRUNCATE TABLE coach_message_usage, coach_messages, coach_threads, receipt_scans, price_observations, national_average_prices, pantry_items, grocery_lists, proposals, meal_plans, recipes, planned_workouts, training_plans, jobs, refresh_tokens, access_tokens, otp_codes, consents, personal_ai_keys, goals, profiles, users, workouts, metric_samples, sleep_sessions, ingest_idempotency_keys, connections, oauth_states, google_sign_in_attempts CASCADE';

interface PooledDatabase {
  client: PGlite;
  db: Database;
}

// PGlite (WASM Postgres) and its migrations are expensive to start, so each test file reuses a
// small pool of migrated in-memory databases and truncates them between tests.
const idleDatabases: PooledDatabase[] = [];

async function createPooledDatabase(): Promise<PooledDatabase> {
  const client = new PGlite();
  const pglite = drizzle(client, { schema });
  await migrate(pglite, { migrationsFolder: MIGRATIONS_FOLDER });
  const db: Database = pglite;
  return { client, db };
}

async function acquireDatabase(): Promise<PooledDatabase> {
  const existing = idleDatabases.pop();
  if (existing !== undefined) {
    await existing.client.exec(TRUNCATE_SQL);
    return existing;
  }
  return createPooledDatabase();
}

export class MutableClock {
  private currentMs: number;

  constructor(start: string | number = TEST_LOCAL_DATE) {
    this.currentMs = typeof start === 'number' ? start : Date.parse(start);
  }

  now = (): Date => new Date(this.currentMs);

  advance(ms: number): void {
    this.currentMs += ms;
  }

  set(value: string | number): void {
    this.currentMs = typeof value === 'number' ? value : Date.parse(value);
  }
}

export class RecordingEmailSender implements EmailSender {
  readonly messages: EmailMessage[] = [];

  send(message: EmailMessage): Promise<void> {
    this.messages.push(message);
    return Promise.resolve();
  }

  lastCodeFor(email: string): string {
    const message = [...this.messages]
      .reverse()
      .find((item) => item.to.toLowerCase() === email.toLowerCase());
    if (message === undefined) throw new Error(`No email was recorded for ${email}`);
    const match = /(\d{6})/.exec(message.text);
    if (match?.[1] === undefined) throw new Error('The email did not contain a six-digit code');
    return match[1];
  }
}

export interface CapturedLogger {
  logger: Logger;
  entries: Record<string, unknown>[];
}

export function createCapturingLogger(level = 'info'): CapturedLogger {
  const entries: Record<string, unknown>[] = [];
  const logger = pino(
    { level, name: 'fuelstride-api-test' },
    {
      write(line: string) {
        entries.push(JSON.parse(line) as Record<string, unknown>);
      },
    },
  );
  return { logger, entries };
}

export interface HarnessOptions {
  env?: NodeJS.ProcessEnv;
  emailSender?: EmailSender | null;
  googleFetch?: FetchLike;
  aiClient?: AiClient | null;
  coachAgent?: CoachAgent | null;
  aiKeyVerifier?: AiKeyVerifier;
  aiFactory?: AiProviderFactory;
  clock?: MutableClock;
  rateLimits?: Partial<RateLimits>;
  trustProxy?: boolean;
  adapters?: Partial<Record<ProviderId, ProviderAdapter>>;
}

export interface TestHarness {
  app: Hono<AppEnv>;
  deps: AppDeps;
  db: Database;
  client: PGlite;
  config: Config;
  logger: Logger;
  logs: Record<string, unknown>[];
  email: RecordingEmailSender;
  clock: MutableClock;
  limiter: FixedWindowRateLimiter;
  /** Releases the database back to the test pool. */
  close: () => Promise<void>;
  /** Really closes the database, for tests that simulate an unreachable database. */
  destroy: () => Promise<void>;
}

export async function createHarness(options: HarnessOptions = {}): Promise<TestHarness> {
  const config = loadConfig({ ...BASE_TEST_ENV, ...options.env });
  const { client, db } = await acquireDatabase();
  const { logger, entries } = createCapturingLogger();
  const email = new RecordingEmailSender();
  const clock = options.clock ?? new MutableClock();
  const limiter = new FixedWindowRateLimiter(clock.now);
  const runtime = createAppRuntime({
    config,
    logger,
    db,
    emailSender: options.emailSender === undefined ? email : options.emailSender,
    ...(options.googleFetch === undefined ? {} : { googleFetch: options.googleFetch }),
    aiClient: options.aiClient,
    coachAgent: options.coachAgent,
    ...(options.aiKeyVerifier === undefined ? {} : { aiKeyVerifier: options.aiKeyVerifier }),
    ...(options.aiFactory === undefined ? {} : { aiFactory: options.aiFactory }),
    now: clock.now,
    rateLimits: options.rateLimits,
    trustProxy: options.trustProxy ?? true,
    limiter,
    ...(options.adapters === undefined ? {} : { adapters: options.adapters }),
  });
  const app = runtime.app;
  const deps = runtime.deps;

  let released = false;
  const close = (): Promise<void> => {
    if (!released) {
      released = true;
      idleDatabases.push({ client, db });
    }
    return Promise.resolve();
  };
  const destroy = async (): Promise<void> => {
    if (released) return;
    released = true;
    await client.close();
  };

  return {
    app,
    deps,
    db,
    client,
    config,
    logger,
    logs: entries,
    email,
    clock,
    limiter,
    close,
    destroy,
  };
}

export interface ApiRequestOptions {
  method?: string;
  body?: unknown;
  rawBody?: string;
  token?: string;
  headers?: Record<string, string>;
}

export function apiRequest(
  app: Hono<AppEnv>,
  path: string,
  options: ApiRequestOptions = {},
): Response | Promise<Response> {
  const headers = new Headers(options.headers);
  if (options.token !== undefined) headers.set('authorization', `Bearer ${options.token}`);
  const hasBody = options.body !== undefined || options.rawBody !== undefined;
  if (hasBody) headers.set('content-type', 'application/json');
  let body: string | undefined;
  if (options.rawBody !== undefined) body = options.rawBody;
  else if (options.body !== undefined) body = JSON.stringify(options.body);
  return app.request(path, {
    method: options.method ?? 'GET',
    headers,
    ...(body === undefined ? {} : { body }),
  });
}

export async function readJson<T = unknown>(response: Response): Promise<T> {
  return (await response.json()) as T;
}

export interface SignedUpUser {
  email: string;
  code: string;
  userId: string;
  accessToken: string;
  refreshToken: string;
  auth: { authorization: string };
}

export async function signUp(
  harness: TestHarness,
  email = 'alex.tane@example.test',
): Promise<SignedUpUser> {
  const requestResponse = await apiRequest(harness.app, '/v1/auth/otp/request', {
    method: 'POST',
    body: { email },
  });
  if (requestResponse.status !== 202) {
    throw new Error(`OTP request failed with ${String(requestResponse.status)}`);
  }
  const code = harness.email.lastCodeFor(email);
  const verifyResponse = await apiRequest(harness.app, '/v1/auth/otp/verify', {
    method: 'POST',
    body: { email, code },
  });
  if (verifyResponse.status !== 200) {
    throw new Error(`OTP verify failed with ${String(verifyResponse.status)}`);
  }
  const body = await readJson<{
    accessToken: string;
    refreshToken: string;
    user: { id: string; email: string };
  }>(verifyResponse);
  return {
    email,
    code,
    userId: body.user.id,
    accessToken: body.accessToken,
    refreshToken: body.refreshToken,
    auth: { authorization: `Bearer ${body.accessToken}` },
  };
}

export function bearer(token: string): { authorization: string } {
  return { authorization: `Bearer ${token}` };
}

export const GOAL_BODY = {
  kind: 'event',
  title: 'Half marathon in spring',
  sport: 'run',
  targetDate: '2027-06-01',
  targetValue: 21.1,
  availability: { daysPerWeek: 5, minutesPerDay: [45, 60, 45, 0, 60, 90, 30] },
  constraints: ['No running on Fridays'],
};
