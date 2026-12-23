import {
  isConnectorError,
  type OAuthTokens,
  type ProviderAdapter,
  type ProviderFetchResult,
  type ProviderTokens,
} from '@fuelstride/connectors';
import { and, eq, gte, lt, notInArray } from 'drizzle-orm';

import { ingestBatch, type IngestBatchCounts } from '../../data/ingest.js';
import type { Database } from '../../db/client.js';
import { connections, profiles, workouts, type ConnectionRow } from '../../db/schema.js';
import { ApiError } from '../../errors.js';
import {
  getConnectionById,
  loadConnectionTokens,
  markConnectionNeedsReauth,
  updateConnectionAfterSync,
} from './store.js';
import { encryptTokens, stripProviderUserId, tokenNeedsRefresh, tokensAad } from './tokens.js';

const refreshLocks = new Map<string, Promise<void>>();

/**
 * Serialises token refreshes for one connection inside this process; the database row lock inside
 * `refreshConnectionTokensWithLock` also serialises them across processes.
 */
export async function withConnectionLock<T>(
  connectionId: string,
  run: () => Promise<T>,
): Promise<T> {
  const previous = refreshLocks.get(connectionId) ?? Promise.resolve();
  let release: (() => void) | undefined;
  const current = new Promise<void>((resolve) => {
    release = resolve;
  });
  const tail = previous.then(() => current);
  refreshLocks.set(connectionId, tail);
  await previous;
  try {
    return await run();
  } finally {
    release?.();
    if (refreshLocks.get(connectionId) === tail) refreshLocks.delete(connectionId);
  }
}

export type RefreshOutcome =
  | { kind: 'missing' }
  | { kind: 'needs_reauth'; row: ConnectionRow }
  | { kind: 'ready'; row: ConnectionRow; tokens: OAuthTokens };

/**
 * Refreshes an expired (or forced) access token under a per-connection lock. An `auth_expired`
 * refresh failure marks the connection `needs_reauth`; transient failures propagate for backoff.
 */
export function refreshConnectionTokensWithLock(
  db: Database,
  connectionId: string,
  adapter: ProviderAdapter,
  key: Buffer,
  now: Date,
  options: { force?: boolean } = {},
): Promise<RefreshOutcome> {
  return withConnectionLock(connectionId, async () => {
    type RefreshPlan =
      | { kind: 'missing' }
      | { kind: 'needs_reauth'; row: ConnectionRow }
      | { kind: 'ready'; row: ConnectionRow; tokens: OAuthTokens }
      | { kind: 'refresh'; row: ConnectionRow; tokens: OAuthTokens };

    const plan = await db.transaction(async (tx): Promise<RefreshPlan> => {
      const rows = await tx
        .select()
        .from(connections)
        .where(eq(connections.id, connectionId))
        .limit(1)
        .for('update');
      const row = rows[0];
      if (row === undefined) return { kind: 'missing' };
      if (row.status === 'needs_reauth') return { kind: 'needs_reauth', row };

      let current: OAuthTokens;
      try {
        current = loadConnectionTokens(row, key);
      } catch {
        const updated = await tx
          .update(connections)
          .set({ status: 'needs_reauth', updatedAt: now })
          .where(eq(connections.id, row.id))
          .returning();
        return { kind: 'needs_reauth', row: updated[0] ?? row };
      }
      if (options.force !== true && !tokenNeedsRefresh(current, now)) {
        return { kind: 'ready', row, tokens: current };
      }
      return { kind: 'refresh', row, tokens: current };
    });
    if (plan.kind !== 'refresh') return plan;

    const providerTokens: ProviderTokens = { ...plan.tokens, userId: plan.row.userId };
    let refreshed: ProviderTokens;
    try {
      // The provider HTTP call runs outside any transaction; only the row checks and writes lock.
      refreshed = await adapter.refreshTokens(providerTokens);
    } catch (error) {
      if (isConnectorError(error) && error.code === 'auth_expired') {
        const updatedRow = await db.transaction(async (tx) => {
          const rows = await tx
            .select()
            .from(connections)
            .where(eq(connections.id, connectionId))
            .limit(1)
            .for('update');
          const row = rows[0];
          if (row === undefined) return null;
          if (row.status === 'needs_reauth') return row;
          // A new key or grant saved while this one was being refused stays connected.
          if (row.encryptedTokens !== plan.row.encryptedTokens) return row;
          const updated = await tx
            .update(connections)
            .set({ status: 'needs_reauth', updatedAt: now })
            .where(eq(connections.id, row.id))
            .returning();
          return updated[0] ?? row;
        });
        if (updatedRow === null) return { kind: 'missing' };
        if (updatedRow.status === 'needs_reauth') return { kind: 'needs_reauth', row: updatedRow };
        return { kind: 'ready', row: updatedRow, tokens: loadConnectionTokens(updatedRow, key) };
      }
      throw error;
    }

    const stored = stripProviderUserId(refreshed);
    return db.transaction(async (tx): Promise<RefreshOutcome> => {
      const rows = await tx
        .select()
        .from(connections)
        .where(eq(connections.id, connectionId))
        .limit(1)
        .for('update');
      const row = rows[0];
      if (row === undefined) return { kind: 'missing' };
      if (row.status === 'needs_reauth') return { kind: 'needs_reauth', row };
      // Never write over a key or grant that was saved while this one was being renewed.
      if (row.encryptedTokens !== plan.row.encryptedTokens) {
        return { kind: 'ready', row, tokens: loadConnectionTokens(row, key) };
      }
      const encrypted = encryptTokens(stored, key, tokensAad(row.userId, row.provider));
      const updated = await tx
        .update(connections)
        .set({
          encryptedTokens: encrypted.encrypted,
          tokenKeyId: encrypted.keyId,
          providerUserId: stored.providerUserId ?? row.providerUserId,
          updatedAt: now,
        })
        .where(eq(connections.id, row.id))
        .returning();
      return { kind: 'ready', row: updated[0] ?? row, tokens: stored };
    });
  });
}

export interface SyncConnectionInput {
  connectionId: string;
  adapter: ProviderAdapter;
  key: Buffer;
  now: Date;
}

export type SyncConnectionResult =
  | { status: 'skipped' }
  | { status: 'needs_reauth' }
  | ({ status: 'synced'; nextCursor: string | null; hasMore: boolean } & IngestBatchCounts);

function toSyncApiError(error: unknown): never {
  if (isConnectorError(error)) {
    if (error.code === 'rate_limited') {
      throw new ApiError(
        'rate_limited',
        'The provider rate limit was reached; the sync will retry with backoff.',
        error.retryAfterSeconds === undefined
          ? undefined
          : { retryAfterSeconds: error.retryAfterSeconds },
      );
    }
    if (error.code === 'provider_down' || error.code === 'invalid_response') {
      throw new ApiError(
        'upstream_error',
        'The provider could not be reached; the sync will retry with backoff.',
      );
    }
    throw new ApiError('upstream_error', `The provider rejected the sync (${error.code}).`);
  }
  throw error;
}

async function fetchWithRefresh(
  db: Database,
  adapter: ProviderAdapter,
  key: Buffer,
  now: Date,
  connectionId: string,
  row: ConnectionRow,
  tokens: OAuthTokens,
): Promise<
  | { kind: 'needs_reauth' }
  | { kind: 'missing' }
  | { kind: 'ok'; row: ConnectionRow; result: ProviderFetchResult }
> {
  const providerTokens: ProviderTokens = { ...tokens, userId: row.userId };
  const [profile] = await db
    .select({ timeZone: profiles.timeZone })
    .from(profiles)
    .where(eq(profiles.userId, row.userId));
  const context = { timeZone: profile?.timeZone ?? 'Pacific/Auckland' };
  try {
    const result = await adapter.fetchSince(providerTokens, row.cursor, context);
    return { kind: 'ok', row, result };
  } catch (error) {
    if (!isConnectorError(error) || error.code !== 'auth_expired') throw error;
  }

  const retry = await refreshConnectionTokensWithLock(db, connectionId, adapter, key, now, {
    force: true,
  });
  if (retry.kind === 'missing') return { kind: 'missing' };
  if (retry.kind === 'needs_reauth') return { kind: 'needs_reauth' };
  try {
    const result = await adapter.fetchSince(
      { ...retry.tokens, userId: retry.row.userId },
      retry.row.cursor,
      context,
    );
    return { kind: 'ok', row: retry.row, result };
  } catch (error) {
    if (isConnectorError(error) && error.code === 'auth_expired') {
      const marked = await markConnectionNeedsReauth(db, retry.row, now);
      // Replaced while it was being refused: the new one gets its own sync.
      return marked === null ? { kind: 'missing' } : { kind: 'needs_reauth' };
    }
    throw error;
  }
}

/**
 * Saves what was fetched, and removes workouts the provider no longer lists. Holds the connection
 * row, so records are never written back for a connection that is being removed.
 */
async function saveFetched(
  db: Database,
  row: ConnectionRow,
  result: ProviderFetchResult,
  now: Date,
): Promise<IngestBatchCounts | null> {
  return db.transaction(async (tx) => {
    const executor = tx as unknown as Database;
    const [current] = await executor
      .select({ id: connections.id })
      .from(connections)
      .where(eq(connections.id, row.id))
      .for('update');
    if (current === undefined) return null;
    const counts = await ingestBatch(executor, {
      userId: row.userId,
      body: {
        workouts: result.workouts,
        samples: result.samples,
        sleep: result.sleepSessions,
      },
      now,
    });
    const window = result.workoutWindow;
    if (window !== undefined) {
      await executor
        .delete(workouts)
        .where(
          and(
            eq(workouts.userId, row.userId),
            eq(workouts.source, row.provider),
            gte(workouts.startTime, new Date(window.from)),
            lt(workouts.startTime, new Date(window.to)),
            window.keepSourceRecordIds.length === 0
              ? undefined
              : notInArray(workouts.sourceRecordId, window.keepSourceRecordIds),
          ),
        );
    }
    await updateConnectionAfterSync(executor, row.id, result.nextCursor, now);
    return counts;
  });
}

/**
 * Runs one sync for a connection: refreshes tokens when needed, calls `fetchSince`, upserts the
 * records through the ingest layer and advances the cursor. Rate limits and transient provider
 * failures are thrown as retryable API errors so the job runner backs off.
 */
export async function syncConnection(
  db: Database,
  input: SyncConnectionInput,
): Promise<SyncConnectionResult> {
  const { connectionId, adapter, key, now } = input;
  const initial = await getConnectionById(db, connectionId);
  if (initial === null) return { status: 'skipped' };
  if (initial.status === 'needs_reauth') return { status: 'needs_reauth' };

  try {
    const refreshed = await refreshConnectionTokensWithLock(db, connectionId, adapter, key, now);
    if (refreshed.kind === 'missing') return { status: 'skipped' };
    if (refreshed.kind === 'needs_reauth') return { status: 'needs_reauth' };

    const fetched = await fetchWithRefresh(
      db,
      adapter,
      key,
      now,
      connectionId,
      refreshed.row,
      refreshed.tokens,
    );
    if (fetched.kind === 'missing') return { status: 'skipped' };
    if (fetched.kind === 'needs_reauth') return { status: 'needs_reauth' };

    const counts = await saveFetched(db, fetched.row, fetched.result, now);
    if (counts === null) return { status: 'skipped' };
    return {
      status: 'synced',
      nextCursor: fetched.result.nextCursor,
      hasMore: fetched.result.hasMore === true,
      ...counts,
    };
  } catch (error) {
    toSyncApiError(error);
  }
}
