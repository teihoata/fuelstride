import { eq } from 'drizzle-orm';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { z } from 'zod';

import { uuidv7 } from '../src/crypto.js';
import { jobs } from '../src/db/schema.js';
import { ApiError } from '../src/errors.js';
import { createJobHandlers, defineJobHandler, enqueueJob, JobRunner } from '../src/jobs/runner.js';
import {
  apiRequest,
  createHarness,
  readJson,
  signUp,
  type SignedUpUser,
  type TestHarness,
} from './harness.js';

interface ErrorBody {
  error: { code: string; message: string; details?: unknown };
}

interface JobBody {
  id: string;
  kind: string;
  status: string;
  createdAt: string;
  startedAt?: string;
  finishedAt?: string;
  error?: { code: string; message: string; details?: unknown };
  result?: unknown;
}

const PayloadSchema = z.strictObject({ value: z.int().positive() });

function wait(ms: number): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}

describe('job runner', () => {
  let harness: TestHarness;

  beforeEach(async () => {
    harness = await createHarness();
  });

  afterEach(async () => {
    await harness.close().catch(() => undefined);
  });

  function makeRunner(
    handlers: ReturnType<typeof createJobHandlers>,
    options: { pollIntervalMs?: number; backoffBaseMs?: number; backoffMaxMs?: number } = {},
  ): JobRunner {
    return new JobRunner({
      db: harness.db,
      logger: harness.logger,
      handlers,
      now: harness.clock.now,
      backoffBaseMs: options.backoffBaseMs ?? 1000,
      ...(options.pollIntervalMs === undefined ? {} : { pollIntervalMs: options.pollIntervalMs }),
      ...(options.backoffMaxMs === undefined ? {} : { backoffMaxMs: options.backoffMaxMs }),
    });
  }

  it('claims a queued job, runs the typed handler and stores its result', async () => {
    const calls: { payload: unknown; attempt: number; now: Date }[] = [];
    const handler = defineJobHandler(PayloadSchema, (payload, context) => {
      calls.push({ payload, attempt: context.attempt, now: context.now });
      return Promise.resolve({ doubled: payload.value * 2 });
    });
    const runner = makeRunner(createJobHandlers({ double: handler }));
    const jobId = await enqueueJob(
      harness.db,
      { kind: 'double', payload: { value: 21 } },
      harness.clock.now(),
    );

    const row = await runner.processNext();
    expect(row?.id).toBe(jobId);
    expect(row?.status).toBe('succeeded');
    expect(row?.attempts).toBe(1);
    expect(row?.result).toEqual({ doubled: 42 });
    expect(row?.startedAt?.toISOString()).toBe('2026-12-21T00:00:00.000Z');
    expect(row?.finishedAt?.toISOString()).toBe('2026-12-21T00:00:00.000Z');
    expect(calls).toEqual([
      { payload: { value: 21 }, attempt: 1, now: new Date('2026-12-21T00:00:00.000Z') },
    ]);
    await expect(runner.processNext()).resolves.toBeNull();
  });

  it('handles a handler that returns nothing', async () => {
    const handler = defineJobHandler(z.strictObject({}), () => Promise.resolve(undefined));
    const runner = makeRunner(createJobHandlers({ noop: handler }));
    await enqueueJob(harness.db, { kind: 'noop', payload: {} }, harness.clock.now());
    const row = await runner.processNext();
    expect(row?.status).toBe('succeeded');
    expect(row?.result).toBeNull();
  });

  it('retries failures with exponential backoff and then fails the job', async () => {
    let attempts = 0;
    const handler = defineJobHandler(PayloadSchema, () => {
      attempts += 1;
      return Promise.reject(new ApiError('upstream_error', 'Try again later'));
    });
    const runner = makeRunner(createJobHandlers({ flaky: handler }), {
      backoffBaseMs: 1000,
      backoffMaxMs: 1500,
    });
    const jobId = await enqueueJob(
      harness.db,
      { kind: 'flaky', payload: { value: 1 }, maxAttempts: 3 },
      harness.clock.now(),
    );

    const first = await runner.processNext();
    expect(first?.status).toBe('queued');
    expect(first?.attempts).toBe(1);
    expect(first?.error).toEqual({ code: 'upstream_error', message: 'Try again later' });
    expect(first?.runAt.toISOString()).toBe('2026-12-21T00:00:01.000Z');
    await expect(runner.processNext()).resolves.toBeNull();

    harness.clock.advance(1000);
    const second = await runner.processNext();
    expect(second?.status).toBe('queued');
    expect(second?.attempts).toBe(2);
    expect(second?.runAt.toISOString()).toBe('2026-12-21T00:00:02.500Z');

    harness.clock.advance(1500);
    const third = await runner.processNext();
    expect(third?.id).toBe(jobId);
    expect(third?.status).toBe('failed');
    expect(third?.attempts).toBe(3);
    expect(third?.finishedAt).not.toBeNull();
    expect(third?.error).toEqual({ code: 'upstream_error', message: 'Try again later' });
    expect(attempts).toBe(3);
    await expect(runner.processNext()).resolves.toBeNull();
  });

  it('treats an invalid payload and an unknown kind as failures', async () => {
    const handler = defineJobHandler(PayloadSchema, () => Promise.resolve(null));
    const runner = makeRunner(createJobHandlers({ typed: handler }));
    await enqueueJob(
      harness.db,
      { kind: 'typed', payload: { value: -1 }, maxAttempts: 1 },
      harness.clock.now(),
    );
    harness.clock.advance(1000);
    await enqueueJob(
      harness.db,
      { kind: 'unknown', payload: {}, maxAttempts: 1 },
      harness.clock.now(),
    );

    const invalid = await runner.processNext();
    expect(invalid?.status).toBe('failed');
    expect(invalid?.error?.code).toBe('internal_error');
    const unknown = await runner.processNext();
    expect(unknown?.status).toBe('failed');
    expect(unknown?.error?.message).toBe('Something went wrong. Try again.');
  });

  it('does not claim the same job twice while its handler is running', async () => {
    let release: (() => void) | undefined;
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    let markStarted: (() => void) | undefined;
    const started = new Promise<void>((resolve) => {
      markStarted = resolve;
    });
    const handler = defineJobHandler(PayloadSchema, async () => {
      markStarted?.();
      await gate;
      return Promise.resolve({ done: true });
    });
    const runner = makeRunner(createJobHandlers({ slow: handler }));
    await enqueueJob(harness.db, { kind: 'slow', payload: { value: 1 } }, harness.clock.now());

    const firstRun = runner.processNext();
    await started;
    await expect(runner.processNext()).resolves.toBeNull();
    release?.();
    const finished = await firstRun;
    expect(finished?.status).toBe('succeeded');
  });

  it('keeps the text of an unexpected error away from the apps', async () => {
    const handler = defineJobHandler(z.strictObject({}), async () => {
      await Promise.resolve();
      throw new Error('Failed query: insert into "profiles" params: 1992-05-14');
    });
    const runner = makeRunner(createJobHandlers({ broken: handler }));
    await enqueueJob(
      harness.db,
      { kind: 'broken', payload: {}, maxAttempts: 1 },
      harness.clock.now(),
    );
    const row = await runner.processNext();
    expect(row?.error).toEqual({
      code: 'internal_error',
      message: 'Something went wrong. Try again.',
    });
  });

  it('maps a non-error throw to a generic failure message', async () => {
    const nonError: unknown = 'plain failure';
    const handler = defineJobHandler(z.strictObject({}), async () => {
      await Promise.resolve();
      throw nonError;
    });
    const runner = makeRunner(createJobHandlers({ bad: handler }));
    await enqueueJob(harness.db, { kind: 'bad', payload: {}, maxAttempts: 1 }, harness.clock.now());
    const row = await runner.processNext();
    expect(row?.status).toBe('failed');
    expect(row?.error).toEqual({
      code: 'internal_error',
      message: 'Something went wrong. Try again.',
    });
  });

  it('rejects a non-positive maxAttempts', async () => {
    await expect(
      enqueueJob(harness.db, { kind: 'x', payload: {}, maxAttempts: 0 }, harness.clock.now()),
    ).rejects.toThrow(RangeError);
  });

  it('runs queued jobs in the background until stopped', async () => {
    let processed = 0;
    const handler = defineJobHandler(PayloadSchema, () => {
      processed += 1;
      return Promise.resolve({ ok: true });
    });
    const runner = makeRunner(createJobHandlers({ work: handler }), { pollIntervalMs: 1 });
    const jobId = await enqueueJob(
      harness.db,
      { kind: 'work', payload: { value: 7 } },
      harness.clock.now(),
    );
    runner.start();
    runner.start();
    for (let i = 0; i < 100; i += 1) {
      const rows = await harness.db.select().from(jobs).where(eq(jobs.id, jobId));
      if (rows[0]?.status === 'succeeded') break;
      await wait(5);
    }
    await runner.stop();
    await runner.stop();
    const rows = await harness.db.select().from(jobs).where(eq(jobs.id, jobId));
    expect(rows[0]?.status).toBe('succeeded');
    expect(processed).toBe(1);
  });

  it('logs and survives a failed poll', async () => {
    const runner = makeRunner(createJobHandlers({}), { pollIntervalMs: 1 });
    await harness.destroy();
    runner.start();
    await wait(20);
    await runner.stop();
    expect(harness.logs.some((entry) => entry.msg === 'job runner poll failed')).toBe(true);
  });
});

describe('GET /v1/jobs/:id', () => {
  let harness: TestHarness;
  let user: SignedUpUser;

  beforeEach(async () => {
    harness = await createHarness();
    user = await signUp(harness);
  });

  afterEach(async () => {
    await harness.close();
  });

  it('returns a queued job and a finished job with error or result', async () => {
    const queuedId = await enqueueJob(
      harness.db,
      { kind: 'receipt_reading', payload: { receiptId: 'r1' }, userId: user.userId },
      harness.clock.now(),
    );
    const queued = await apiRequest(harness.app, `/v1/jobs/${queuedId}`, {
      token: user.accessToken,
    });
    expect(queued.status).toBe(200);
    await expect(readJson<JobBody>(queued)).resolves.toEqual({
      id: queuedId,
      kind: 'receipt_reading',
      status: 'queued',
      createdAt: '2026-12-21T00:00:00.000Z',
    });

    await harness.db
      .update(jobs)
      .set({
        status: 'failed',
        startedAt: harness.clock.now(),
        finishedAt: harness.clock.now(),
        error: { code: 'conflict', message: 'Already done', details: { reason: 'stale' } },
      })
      .where(eq(jobs.id, queuedId));
    const failed = await apiRequest(harness.app, `/v1/jobs/${queuedId}`, {
      token: user.accessToken,
    });
    const failedBody = await readJson<JobBody>(failed);
    expect(failedBody).toMatchObject({
      status: 'failed',
      startedAt: '2026-12-21T00:00:00.000Z',
      finishedAt: '2026-12-21T00:00:00.000Z',
      error: { code: 'conflict', message: 'Already done', details: { reason: 'stale' } },
    });

    await harness.db
      .update(jobs)
      .set({ status: 'succeeded', error: null, result: { observations: 1 } })
      .where(eq(jobs.id, queuedId));
    const succeeded = await apiRequest(harness.app, `/v1/jobs/${queuedId}`, {
      token: user.accessToken,
    });
    const succeededBody = await readJson<JobBody>(succeeded);
    expect(succeededBody.status).toBe('succeeded');
    expect(succeededBody.result).toEqual({ observations: 1 });
  });

  it('returns 404 for a missing job or another user job', async () => {
    const missing = await apiRequest(harness.app, `/v1/jobs/${uuidv7()}`, {
      token: user.accessToken,
    });
    expect(missing.status).toBe(404);
    const missingBody = await readJson<ErrorBody>(missing);
    expect(missingBody.error.code).toBe('not_found');

    const other = await signUp(harness, 'other@example.test');
    const jobId = await enqueueJob(
      harness.db,
      { kind: 'x', payload: {}, userId: user.userId },
      harness.clock.now(),
    );
    const forbidden = await apiRequest(harness.app, `/v1/jobs/${jobId}`, {
      token: other.accessToken,
    });
    expect(forbidden.status).toBe(404);
  });

  it('returns 400 for an invalid job id', async () => {
    const response = await apiRequest(harness.app, '/v1/jobs/not-a-uuid', {
      token: user.accessToken,
    });
    expect(response.status).toBe(400);
    const body = await readJson<ErrorBody>(response);
    expect(body.error.code).toBe('validation_error');
  });

  it('requires auth and rate limits per user', async () => {
    const noAuth = await apiRequest(harness.app, `/v1/jobs/${uuidv7()}`);
    expect(noAuth.status).toBe(401);

    const other = await createHarness({ rateLimits: { userMax: 1, ipMax: 100 } });
    try {
      const otherUser = await signUp(other);
      const jobId = await enqueueJob(
        other.db,
        { kind: 'x', payload: {}, userId: otherUser.userId },
        other.clock.now(),
      );
      const first = await apiRequest(other.app, `/v1/jobs/${jobId}`, {
        token: otherUser.accessToken,
      });
      expect(first.status).toBe(200);
      const second = await apiRequest(other.app, `/v1/jobs/${jobId}`, {
        token: otherUser.accessToken,
      });
      expect(second.status).toBe(429);
    } finally {
      await other.close();
    }
  });

  it('returns the internal_error shape when the job response breaks its contract', async () => {
    const jobId = await enqueueJob(
      harness.db,
      { kind: 'x', payload: {}, userId: user.userId },
      harness.clock.now(),
    );
    await harness.db
      .update(jobs)
      .set({ status: 'failed', error: { code: 'not_a_code' as never, message: '' } })
      .where(eq(jobs.id, jobId));
    const response = await apiRequest(harness.app, `/v1/jobs/${jobId}`, {
      token: user.accessToken,
    });
    expect(response.status).toBe(500);
    const body = await readJson<ErrorBody>(response);
    expect(body.error.code).toBe('internal_error');
  });
});
