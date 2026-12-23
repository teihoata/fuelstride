/**
 * Regular syncing for connections that nothing else triggers. A provider connected with a
 * person's own key sends no webhooks, so the server asks on its own, politely: one slice per
 * job, and longer waits after each failure or when the provider says to wait.
 */
import { and, eq, inArray, isNull, lte, or } from 'drizzle-orm';
import type { ProviderId } from '@fuelstride/connectors';
import type { Logger } from 'pino';

import type { Database } from '../../db/client.js';
import { connections } from '../../db/schema.js';
import { errorName } from '../../errors.js';
import { enqueueJob } from '../runner.js';
import { SYNC_CONNECTION_JOB } from './index.js';

/** How often a connection syncs: about six small requests each time. */
export const SYNC_INTERVAL_MS = 3 * 60 * 60 * 1000;
/** The gap between slices while history is still being read. */
export const BACKFILL_STEP_MS = 60 * 1000;
const FAILURE_BASE_MS = 15 * 60 * 1000;
const FAILURE_MAX_MS = 6 * 60 * 60 * 1000;

/** Doubles from 15 minutes to 6 hours, and never sooner than the provider asked. */
export function retryDelayMs(failures: number, retryAfterSeconds: number | undefined): number {
  const backoff = Math.min(FAILURE_MAX_MS, FAILURE_BASE_MS * 2 ** Math.max(0, failures - 1));
  return Math.max(backoff, (retryAfterSeconds ?? 0) * 1000);
}

export async function scheduleNextSync(db: Database, id: string, at: Date): Promise<void> {
  await db
    .update(connections)
    .set({ nextSyncAt: at, syncFailures: 0 })
    .where(eq(connections.id, id));
}

export async function recordSyncFailure(
  db: Database,
  id: string,
  now: Date,
  retryAfterSeconds: number | undefined,
): Promise<void> {
  await db.transaction(async (tx) => {
    const [row] = await tx
      .select({ failures: connections.syncFailures })
      .from(connections)
      .where(eq(connections.id, id))
      .for('update');
    if (row === undefined) return;
    const failures = row.failures + 1;
    await tx
      .update(connections)
      .set({
        syncFailures: failures,
        nextSyncAt: new Date(now.getTime() + retryDelayMs(failures, retryAfterSeconds)),
      })
      .where(eq(connections.id, id));
  });
}

/**
 * Queues a sync for every connected account that is due, and moves its due time on so it is
 * queued once. A job lost to a restart is queued again an interval later.
 */
export async function enqueueDueSyncs(
  db: Database,
  providers: readonly ProviderId[],
  now: Date,
): Promise<number> {
  if (providers.length === 0) return 0;
  return db.transaction(async (tx) => {
    const executor = tx as unknown as Database;
    const due = await executor
      .update(connections)
      .set({ nextSyncAt: new Date(now.getTime() + SYNC_INTERVAL_MS) })
      .where(
        and(
          inArray(connections.provider, [...providers]),
          eq(connections.status, 'connected'),
          or(isNull(connections.nextSyncAt), lte(connections.nextSyncAt, now)),
        ),
      )
      .returning({ id: connections.id, userId: connections.userId });
    for (const row of due) {
      await enqueueJob(
        executor,
        {
          kind: SYNC_CONNECTION_JOB,
          payload: { connectionId: row.id },
          userId: row.userId,
          // The schedule above is the retry: the job runner's own would ignore Retry-After.
          maxAttempts: 1,
        },
        now,
      );
    }
    return due.length;
  });
}

/** Checks for due connections every `intervalMs`. */
export function scheduleConnectionSyncs(options: {
  db: Database;
  logger: Logger;
  providers: readonly ProviderId[];
  intervalMs?: number;
}): () => void {
  if (options.providers.length === 0) return () => undefined;
  const timer = setInterval(() => {
    enqueueDueSyncs(options.db, options.providers, new Date()).catch((error: unknown) => {
      options.logger.error({ errorName: errorName(error) }, 'failed to queue provider syncs');
    });
  }, options.intervalMs ?? 30_000);
  timer.unref();
  return () => {
    clearInterval(timer);
  };
}
