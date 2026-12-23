import type { OAuthTokens, ProviderId } from '@fuelstride/connectors';
import { and, eq, gt, isNull } from 'drizzle-orm';

import { hashToken, uuidv7 } from '../../crypto.js';
import type { Database } from '../../db/client.js';
import {
  connections,
  metricSamples,
  oauthStates,
  sleepSessions,
  workouts,
  type ConnectionRow,
} from '../../db/schema.js';
import {
  decryptCodeVerifier,
  decryptTokens,
  encryptCodeVerifier,
  encryptTokens,
  oauthStateAad,
  tokensAad,
} from './tokens.js';

export const OAUTH_STATE_TTL_MS = 10 * 60 * 1000;

export interface SaveConnectionInput {
  userId: string;
  provider: ProviderId;
  tokens: OAuthTokens;
  key: Buffer;
  now: Date;
  /** Keep the sync position on reconnect, so a replaced key does not read all history again. */
  keepCursor?: boolean;
}

export interface CreateOAuthStateInput {
  userId: string;
  provider: ProviderId;
  state: string;
  codeVerifier: string;
  key: Buffer;
  now: Date;
  ttlMs?: number;
}

/** Stores or reconnects the one connection for a user and provider. */
export async function saveConnection(
  db: Database,
  input: SaveConnectionInput,
): Promise<ConnectionRow> {
  const { userId, provider, tokens, key, now } = input;
  const encrypted = encryptTokens(tokens, key, tokensAad(userId, provider));
  const rows = await db
    .insert(connections)
    .values({
      id: uuidv7(now.getTime()),
      userId,
      provider,
      status: 'connected',
      providerUserId: tokens.providerUserId ?? null,
      tokenKeyId: encrypted.keyId,
      encryptedTokens: encrypted.encrypted,
      cursor: null,
      connectedAt: now,
      lastSyncedAt: null,
      createdAt: now,
      updatedAt: now,
    })
    .onConflictDoUpdate({
      target: [connections.userId, connections.provider],
      set: {
        status: 'connected',
        providerUserId: tokens.providerUserId ?? null,
        tokenKeyId: encrypted.keyId,
        encryptedTokens: encrypted.encrypted,
        ...(input.keepCursor === true ? {} : { cursor: null }),
        nextSyncAt: null,
        syncFailures: 0,
        connectedAt: now,
        updatedAt: now,
      },
    })
    .returning();
  const row = rows[0];
  if (row === undefined) throw new Error('Failed to save the provider connection');
  return row;
}

export async function getConnectionById(db: Database, id: string): Promise<ConnectionRow | null> {
  const rows = await db.select().from(connections).where(eq(connections.id, id)).limit(1);
  return rows[0] ?? null;
}

export async function getConnectionForUser(
  db: Database,
  userId: string,
  provider: ProviderId,
): Promise<ConnectionRow | null> {
  const rows = await db
    .select()
    .from(connections)
    .where(and(eq(connections.userId, userId), eq(connections.provider, provider)))
    .limit(1);
  return rows[0] ?? null;
}

export async function listConnectionsForUser(
  db: Database,
  userId: string,
): Promise<ConnectionRow[]> {
  return db.select().from(connections).where(eq(connections.userId, userId));
}

export async function findConnectionsForWebhook(
  db: Database,
  provider: ProviderId,
  providerUserId: string,
): Promise<ConnectionRow[]> {
  return db
    .select()
    .from(connections)
    .where(and(eq(connections.provider, provider), eq(connections.providerUserId, providerUserId)));
}

export function loadConnectionTokens(row: ConnectionRow, key: Buffer): OAuthTokens {
  return decryptTokens(
    row.encryptedTokens,
    row.tokenKeyId,
    key,
    tokensAad(row.userId, row.provider),
  );
}

export async function createOAuthState(db: Database, input: CreateOAuthStateInput): Promise<void> {
  const { userId, provider, state, codeVerifier, key, now } = input;
  const ttlMs = input.ttlMs ?? OAUTH_STATE_TTL_MS;
  const encrypted = encryptCodeVerifier(codeVerifier, key, oauthStateAad(userId, provider));
  await db.insert(oauthStates).values({
    id: uuidv7(now.getTime()),
    stateHash: hashToken(state),
    userId,
    provider,
    tokenKeyId: encrypted.keyId,
    encryptedCodeVerifier: encrypted.encrypted,
    expiresAt: new Date(now.getTime() + ttlMs),
    consumedAt: null,
    createdAt: now,
  });
}

/**
 * Atomically consumes a matching, unexpired OAuth state. Returns null for an unknown, expired,
 * wrong-provider or already-used state.
 */
export async function consumeOAuthState(
  db: Database,
  state: string,
  provider: ProviderId,
  key: Buffer,
  now: Date,
): Promise<{ userId: string; provider: ProviderId; codeVerifier: string } | null> {
  const stateHash = hashToken(state);
  return db.transaction(async (tx) => {
    const rows = await tx
      .select()
      .from(oauthStates)
      .where(
        and(
          eq(oauthStates.stateHash, stateHash),
          eq(oauthStates.provider, provider),
          isNull(oauthStates.consumedAt),
          gt(oauthStates.expiresAt, now),
        ),
      )
      .limit(1)
      .for('update');
    const row = rows[0];
    if (row === undefined) return null;
    await tx.update(oauthStates).set({ consumedAt: now }).where(eq(oauthStates.id, row.id));
    const codeVerifier = decryptCodeVerifier(
      row.encryptedCodeVerifier,
      row.tokenKeyId,
      key,
      oauthStateAad(row.userId, row.provider),
    );
    return {
      userId: row.userId,
      provider: row.provider,
      codeVerifier,
    };
  });
}

export async function updateConnectionAfterSync(
  db: Database,
  id: string,
  cursor: string | null,
  now: Date,
): Promise<ConnectionRow | null> {
  const rows = await db
    .update(connections)
    .set({ cursor, lastSyncedAt: now, status: 'connected', updatedAt: now })
    .where(eq(connections.id, id))
    .returning();
  return rows[0] ?? null;
}

export async function markConnectionNeedsReauth(
  db: Database,
  refused: Pick<ConnectionRow, 'id' | 'encryptedTokens'>,
  now: Date,
): Promise<ConnectionRow | null> {
  const rows = await db
    .update(connections)
    .set({ status: 'needs_reauth', updatedAt: now })
    .where(
      and(eq(connections.id, refused.id), eq(connections.encryptedTokens, refused.encryptedTokens)),
    )
    .returning();
  return rows[0] ?? null;
}

export async function deleteConnectionAndData(
  db: Database,
  userId: string,
  provider: ProviderId,
): Promise<boolean> {
  return db.transaction(async (tx) => {
    const executor = tx as unknown as Database;
    // Taken first, so a sync that is saving records finishes before they are deleted.
    await executor
      .select({ id: connections.id })
      .from(connections)
      .where(and(eq(connections.userId, userId), eq(connections.provider, provider)))
      .for('update');
    await executor
      .delete(workouts)
      .where(and(eq(workouts.userId, userId), eq(workouts.source, provider)));
    await executor
      .delete(metricSamples)
      .where(and(eq(metricSamples.userId, userId), eq(metricSamples.source, provider)));
    await executor
      .delete(sleepSessions)
      .where(and(eq(sleepSessions.userId, userId), eq(sleepSessions.source, provider)));
    await executor
      .delete(oauthStates)
      .where(and(eq(oauthStates.userId, userId), eq(oauthStates.provider, provider)));
    const removed = await executor
      .delete(connections)
      .where(and(eq(connections.userId, userId), eq(connections.provider, provider)))
      .returning({ id: connections.id });
    return removed.length > 0;
  });
}
