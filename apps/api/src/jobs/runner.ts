import { and, asc, eq, lte } from 'drizzle-orm';
import type { Logger } from 'pino';
import type { z } from 'zod';

import { uuidv7 } from '../crypto.js';
import type { Database } from '../db/client.js';
import { jobs, type JobErrorRow, type JobRow } from '../db/schema.js';
import { ApiError, errorName } from '../errors.js';

export interface JobContext {
  jobId: string;
  attempt: number;
  now: Date;
}

/** A job handler receives its validated payload and the job's context. */
export type JobHandler = (payload: unknown, context: JobContext) => Promise<unknown>;

export type JobHandlers = ReadonlyMap<string, JobHandler>;

/** Wraps a typed handler so the payload is validated with its Zod schema before it runs. */
export function defineJobHandler<T>(
  schema: z.ZodType<T>,
  run: (payload: T, context: JobContext) => Promise<unknown>,
): JobHandler {
  return async (payload, context) => run(schema.parse(payload), context);
}

export function createJobHandlers(entries: Record<string, JobHandler>): JobHandlers {
  return new Map(Object.entries(entries));
}

export interface EnqueueJobInput {
  kind: string;
  payload: unknown;
  userId?: string | null;
  maxAttempts?: number;
  runAt?: Date;
}

export async function enqueueJob(
  db: Database,
  input: EnqueueJobInput,
  now: Date = new Date(),
): Promise<string> {
  const maxAttempts = input.maxAttempts ?? 3;
  if (!Number.isInteger(maxAttempts) || maxAttempts < 1) {
    throw new RangeError('maxAttempts must be a positive integer');
  }
  const id = uuidv7(now.getTime());
  await db.insert(jobs).values({
    id,
    userId: input.userId ?? null,
    kind: input.kind,
    payload: input.payload,
    status: 'queued',
    attempts: 0,
    maxAttempts,
    runAt: input.runAt ?? now,
    createdAt: now,
  });
  return id;
}

export interface JobRunnerOptions {
  db: Database;
  logger: Logger;
  handlers: JobHandlers;
  now?: () => Date;
  pollIntervalMs?: number;
  backoffBaseMs?: number;
  backoffMaxMs?: number;
}

/**
 * Claims due jobs from the `jobs` table with `FOR UPDATE SKIP LOCKED`, runs the typed handler and
 * retries failures with exponential backoff until `maxAttempts` is reached.
 */
export class JobRunner {
  private readonly db: Database;
  private readonly logger: Logger;
  private readonly handlers: JobHandlers;
  private readonly now: () => Date;
  private readonly pollIntervalMs: number;
  private readonly backoffBaseMs: number;
  private readonly backoffMaxMs: number;
  private timer: NodeJS.Timeout | undefined;
  private inFlight: Promise<void> | undefined;
  private running = false;

  constructor(options: JobRunnerOptions) {
    this.db = options.db;
    this.logger = options.logger;
    this.handlers = options.handlers;
    this.now = options.now ?? (() => new Date());
    this.pollIntervalMs = options.pollIntervalMs ?? 1_000;
    this.backoffBaseMs = options.backoffBaseMs ?? 30_000;
    this.backoffMaxMs = options.backoffMaxMs ?? 60 * 60 * 1000;
  }

  /** Claims and runs one due job. Returns the updated row, or null when no job is due. */
  async processNext(): Promise<JobRow | null> {
    const at = this.now();
    const claimed = await this.db.transaction(async (tx) => {
      const rows = await tx
        .select()
        .from(jobs)
        .where(and(eq(jobs.status, 'queued'), lte(jobs.runAt, at)))
        .orderBy(asc(jobs.runAt), asc(jobs.createdAt), asc(jobs.id))
        .limit(1)
        .for('update', { skipLocked: true });
      const job = rows[0];
      if (job === undefined) return null;
      await tx
        .update(jobs)
        .set({
          status: 'running',
          startedAt: at,
          finishedAt: null,
          attempts: job.attempts + 1,
          error: null,
        })
        .where(eq(jobs.id, job.id));
      return {
        ...job,
        status: 'running' as const,
        startedAt: at,
        finishedAt: null,
        attempts: job.attempts + 1,
        error: null,
      };
    });
    if (claimed === null) return null;

    const handler = this.handlers.get(claimed.kind);
    try {
      if (handler === undefined) {
        throw new Error(`No job handler is registered for kind "${claimed.kind}"`);
      }
      const result = await handler(claimed.payload, {
        jobId: claimed.id,
        attempt: claimed.attempts,
        now: at,
      });
      const finished = this.now();
      const storedResult = result ?? null;
      await this.db
        .update(jobs)
        .set({
          status: 'succeeded',
          finishedAt: finished,
          result: storedResult,
          error: null,
        })
        .where(eq(jobs.id, claimed.id));
      return {
        ...claimed,
        status: 'succeeded' as const,
        finishedAt: finished,
        result: storedResult,
        error: null,
      };
    } catch (error) {
      // The apps show this message, so an unexpected error's own text stays in the log.
      const jobError: JobErrorRow =
        error instanceof ApiError
          ? { code: error.code, message: error.message }
          : { code: 'internal_error', message: 'Something went wrong. Try again.' };
      if (!(error instanceof ApiError)) {
        // The name only: an error's text can carry the data it failed on.
        this.logger.error({ jobKind: claimed.kind, errorName: errorName(error) }, 'job failed');
      }
      const finished = this.now();
      if (claimed.attempts >= claimed.maxAttempts) {
        await this.db
          .update(jobs)
          .set({ status: 'failed', finishedAt: finished, error: jobError })
          .where(eq(jobs.id, claimed.id));
        return { ...claimed, status: 'failed' as const, finishedAt: finished, error: jobError };
      }
      const delay = Math.min(
        this.backoffMaxMs,
        this.backoffBaseMs * 2 ** Math.max(0, claimed.attempts - 1),
      );
      const runAt = new Date(finished.getTime() + delay);
      await this.db
        .update(jobs)
        .set({
          status: 'queued',
          finishedAt: null,
          runAt,
          error: jobError,
        })
        .where(eq(jobs.id, claimed.id));
      return { ...claimed, status: 'queued' as const, finishedAt: null, runAt, error: jobError };
    }
  }

  start(): void {
    if (this.running) return;
    this.running = true;
    this.schedule(0);
  }

  async stop(): Promise<void> {
    this.running = false;
    if (this.timer !== undefined) {
      clearTimeout(this.timer);
      this.timer = undefined;
    }
    if (this.inFlight !== undefined) {
      await this.inFlight;
    }
  }

  private schedule(delayMs: number): void {
    this.timer = setTimeout(() => {
      void this.tick();
    }, delayMs);
    this.timer.unref();
  }

  private async tick(): Promise<void> {
    this.timer = undefined;
    const work = (async () => {
      let ranJob = false;
      try {
        ranJob = (await this.processNext()) !== null;
      } catch (error) {
        this.logger.error({ errorName: errorName(error) }, 'job runner poll failed');
      }
      return ranJob;
    })();
    this.inFlight = work.then(() => undefined);
    const ranJob = await work;
    this.inFlight = undefined;
    if (!this.running) return;
    this.schedule(ranJob ? 0 : this.pollIntervalMs);
  }
}
