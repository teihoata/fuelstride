import { createServer } from 'node:net';

import { eq } from 'drizzle-orm';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { z } from 'zod';

import { loadConfig, type Config } from '../src/config.js';
import { createPostgresDatabase } from '../src/db/client.js';
import { jobs } from '../src/db/schema.js';
import { createJobHandlers, defineJobHandler, enqueueJob } from '../src/jobs/runner.js';
import { logStartupWarnings, startServer } from '../src/start.js';
import {
  BASE_TEST_ENV,
  createCapturingLogger,
  createHarness,
  type TestHarness,
} from './harness.js';

function wait(ms: number): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}

describe('startServer', () => {
  let harness: TestHarness | undefined;

  afterEach(async () => {
    await harness?.close().catch(() => undefined);
    harness = undefined;
  });

  it('logs startup warnings once, serves requests and shuts down gracefully', async () => {
    harness = await createHarness();
    const { logger, entries } = createCapturingLogger();
    let migrated = false;
    let databaseClosed = false;
    const database = {
      db: harness.db,
      migrate: () => {
        migrated = true;
        return Promise.resolve();
      },
      close: () => {
        databaseClosed = true;
        return Promise.resolve();
      },
    };

    let markStarted: (() => void) | undefined;
    const started = new Promise<void>((resolve) => {
      markStarted = resolve;
    });
    let handlerFinished = false;
    let release: (() => void) | undefined;
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    const handlers = createJobHandlers({
      slow: defineJobHandler(z.strictObject({}), async () => {
        markStarted?.();
        await gate;
        handlerFinished = true;
        return Promise.resolve({ done: true });
      }),
    });
    const jobId = await enqueueJob(harness.db, { kind: 'slow', payload: {} });

    const running = await startServer({
      config: harness.config,
      logger,
      database,
      handlers,
      port: 0,
      hostname: '127.0.0.1',
      pollIntervalMs: 5,
    });

    try {
      expect(migrated).toBe(true);
      expect(running.port).toBeGreaterThan(0);
      const warnings = entries.filter((entry) => entry.level === 40);
      expect(warnings).toHaveLength(harness.config.warnings.length);
      expect(entries.some((entry) => entry.msg === 'Fuelstride API listening')).toBe(true);

      const response = await fetch(`http://127.0.0.1:${String(running.port)}/healthz`);
      expect(response.status).toBe(200);
      await expect(response.json()).resolves.toEqual({ status: 'ok' });

      await started;

      let closed = false;
      const closing = running.close().then(() => {
        closed = true;
      });
      await wait(20);
      expect(closed).toBe(false);
      expect(handlerFinished).toBe(false);

      release?.();
      await closing;
      expect(closed).toBe(true);
      expect(handlerFinished).toBe(true);
      expect(databaseClosed).toBe(true);
      await running.close();

      const rows = await harness.db.select().from(jobs).where(eq(jobs.id, jobId));
      expect(rows[0]?.status).toBe('succeeded');
      expect(rows[0]?.result).toEqual({ done: true });
      expect(entries.some((entry) => entry.msg === 'Fuelstride API stopped')).toBe(true);
    } finally {
      release?.();
      await running.close();
    }
  });

  it('starts with the default logger, empty handler set and configured host', async () => {
    harness = await createHarness();
    const port = await getFreePort();
    const base = loadConfig({
      ...BASE_TEST_ENV,
      PORT: String(port),
      HOST: '127.0.0.1',
    });
    const database = {
      db: harness.db,
      migrate: () => Promise.resolve(),
      close: () => Promise.resolve(),
    };
    const running = await startServer({
      config: { ...base, warnings: [], logLevel: 'silent' },
      database,
    });
    try {
      expect(running.port).toBe(port);
      const response = await fetch(`http://127.0.0.1:${String(port)}/healthz`);
      expect(response.status).toBe(200);
    } finally {
      await running.close();
    }
  });

  it('loads config from the environment when none is given', async () => {
    vi.stubEnv('DATABASE_URL', '');
    vi.stubEnv('JWT_SECRET', '');
    vi.stubEnv('TOKEN_ENCRYPTION_KEY', '');
    try {
      await expect(startServer({ port: 0 })).rejects.toThrow(/Invalid configuration/);
    } finally {
      vi.unstubAllEnvs();
    }
  });

  it('uses the configured Postgres connection when no database is injected', async () => {
    const { logger, entries } = createCapturingLogger();
    const config = loadConfig({
      ...BASE_TEST_ENV,
      DATABASE_URL: 'postgres://user:pass@127.0.0.1:1/fuelstride',
    });
    await expect(
      startServer({ config: { ...config, warnings: [] }, logger, port: 0, hostname: '127.0.0.1' }),
    ).rejects.toThrow();
    expect(entries.some((entry) => entry.msg === 'database migration failed')).toBe(true);
  });

  it('exposes a lazy Postgres database handle', async () => {
    const handle = createPostgresDatabase('postgres://user:pass@127.0.0.1:1/fuelstride');
    expect(handle.db).toBeDefined();
    await expect(handle.migrate()).rejects.toThrow();
    await expect(handle.migrate('/tmp/no-migrations-here')).rejects.toThrow();
    await handle.close();
  });

  it('logs a single startup warning helper call', () => {
    const { logger, entries } = createCapturingLogger();
    logStartupWarnings(logger, {
      ...createHarnessConfigStub(),
      warnings: ['One warning', 'Two warnings'],
    });
    expect(entries.map((entry) => entry.msg)).toEqual(['One warning', 'Two warnings']);
  });

  it('closes the database and logs when migrations fail', async () => {
    harness = await createHarness();
    const { logger, entries } = createCapturingLogger();
    let databaseClosed = false;
    const database = {
      db: harness.db,
      migrate: () => Promise.reject(new Error('migration boom')),
      close: () => {
        databaseClosed = true;
        return Promise.resolve();
      },
    };
    await expect(
      startServer({
        config: harness.config,
        logger,
        database,
        port: 0,
        hostname: '127.0.0.1',
      }),
    ).rejects.toThrow('migration boom');
    expect(databaseClosed).toBe(true);
    expect(entries.some((entry) => entry.msg === 'database migration failed')).toBe(true);
  });
});

function createHarnessConfigStub(): Config {
  return {
    nodeEnv: 'test',
    host: '127.0.0.1',
    port: 8787,
    logLevel: 'info',
    databaseUrl: 'postgres://test',
    jwtSecret: 'test-jwt-secret-that-is-at-least-32-characters-long',
    tokenEncryptionKey: Buffer.alloc(32),
    aiProvider: 'anthropic',
    anthropicApiKey: undefined,
    aiModel: undefined,
    geminiApiKey: undefined,
    geminiModel: 'gemini-helium',
    email: { provider: 'log' as const },
    publicUrl: null,
    legal: { operatorName: null, contactEmail: null },
    googleSignIn: null,
    allowedEmails: null,
    garminPersonalApi: false,
    providers: {
      oura: null,
      whoop: null,
      polar: null,
      withings: null,
      garmin: null,
      strava: null,
      google_health: null,
    },
    corsAllowedOrigins: [],
    bodyLimitBytes: 1024,
    rateLimits: { windowMs: 1000, ipMax: 10, userMax: 10, authMax: 10 },
    trustProxy: false,
    otp: { ttlSeconds: 600, maxAttempts: 5 },
    tokens: { accessTtlSeconds: 900, refreshTtlDays: 30, reuseGraceSeconds: 30 },
    coachDailyMessageLimit: 50,
    sseHeartbeatMs: 15_000,
    warnings: [],
  };
}

function getFreePort(): Promise<number> {
  return new Promise((resolve, reject) => {
    const server = createServer();
    server.once('error', reject);
    server.listen(0, '127.0.0.1', () => {
      const address = server.address();
      const port = typeof address === 'object' && address !== null ? address.port : 0;
      server.close(() => {
        resolve(port);
      });
    });
  });
}
