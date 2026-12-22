/**
 * Google sign-in attempts. Only hashes of the state and one-time code are stored, the Google PKCE
 * verifier is encrypted, and each of state and code is consumed by a single conditional update.
 */
import { and, eq, gt, isNull, lte, or } from 'drizzle-orm';

import { hashToken, uuidv7 } from '../crypto.js';
import type { Database } from '../db/client.js';
import { googleSignInAttempts } from '../db/schema.js';
import { decryptSecret, encryptSecret } from '../jobs/sync/tokens.js';

export const ATTEMPT_TTL_MS = 10 * 60 * 1000;
export const ONE_TIME_CODE_TTL_MS = 2 * 60 * 1000;

function verifierAad(stateHash: string): string {
  return `google_sign_in:${stateHash}`;
}

export async function createAttempt(
  db: Database,
  input: {
    state: string;
    codeChallenge: string;
    codeVerifier: string;
    nonce: string;
    key: Buffer;
    now: Date;
  },
): Promise<void> {
  const stateHash = hashToken(input.state);
  const encrypted = encryptSecret(input.codeVerifier, input.key, verifierAad(stateHash));
  await db.insert(googleSignInAttempts).values({
    id: uuidv7(input.now.getTime()),
    stateHash,
    codeChallenge: input.codeChallenge,
    tokenKeyId: encrypted.keyId,
    encryptedCodeVerifier: encrypted.encrypted,
    nonce: input.nonce,
    expiresAt: new Date(input.now.getTime() + ATTEMPT_TTL_MS),
    createdAt: input.now,
  });
}

export type ConsumedState =
  | { kind: 'ok'; id: string; codeVerifier: string; nonce: string }
  /** We issued this state, but it has expired or has been used. */
  | { kind: 'spent' }
  | { kind: 'unknown' };

export async function consumeState(
  db: Database,
  state: string,
  key: Buffer,
  now: Date,
): Promise<ConsumedState> {
  const stateHash = hashToken(state);
  const consumed = await db
    .update(googleSignInAttempts)
    .set({ stateConsumedAt: now })
    .where(
      and(
        eq(googleSignInAttempts.stateHash, stateHash),
        isNull(googleSignInAttempts.stateConsumedAt),
        gt(googleSignInAttempts.expiresAt, now),
      ),
    )
    .returning();
  const row = consumed[0];
  if (row !== undefined) {
    const codeVerifier = decryptSecret(
      row.encryptedCodeVerifier,
      row.tokenKeyId,
      key,
      verifierAad(stateHash),
    );
    return { kind: 'ok', id: row.id, codeVerifier, nonce: row.nonce };
  }
  const known = await db
    .select({ id: googleSignInAttempts.id })
    .from(googleSignInAttempts)
    .where(eq(googleSignInAttempts.stateHash, stateHash))
    .limit(1);
  return { kind: known.length > 0 ? 'spent' : 'unknown' };
}

export async function attachOneTimeCode(
  db: Database,
  input: { attemptId: string; code: string; userId: string; now: Date },
): Promise<void> {
  await db
    .update(googleSignInAttempts)
    .set({
      codeHash: hashToken(input.code),
      userId: input.userId,
      codeExpiresAt: new Date(input.now.getTime() + ONE_TIME_CODE_TTL_MS),
    })
    .where(eq(googleSignInAttempts.id, input.attemptId));
}

/** Spends a one-time code, whether or not the caller then proves it started the attempt. */
export async function consumeOneTimeCode(
  db: Database,
  code: string,
  now: Date,
): Promise<{ userId: string; codeChallenge: string } | null> {
  const rows = await db
    .update(googleSignInAttempts)
    .set({ codeConsumedAt: now })
    .where(
      and(
        eq(googleSignInAttempts.codeHash, hashToken(code)),
        isNull(googleSignInAttempts.codeConsumedAt),
        gt(googleSignInAttempts.codeExpiresAt, now),
      ),
    )
    .returning({
      userId: googleSignInAttempts.userId,
      codeChallenge: googleSignInAttempts.codeChallenge,
    });
  const row = rows[0];
  if (row === undefined || row.userId === null) return null;
  return { userId: row.userId, codeChallenge: row.codeChallenge };
}

/** Removes attempts whose state and one-time code have both expired. */
export async function deleteExpiredAttempts(db: Database, now: Date): Promise<void> {
  await db
    .delete(googleSignInAttempts)
    .where(
      and(
        lte(googleSignInAttempts.expiresAt, now),
        or(
          isNull(googleSignInAttempts.codeExpiresAt),
          lte(googleSignInAttempts.codeExpiresAt, now),
        ),
      ),
    );
}
