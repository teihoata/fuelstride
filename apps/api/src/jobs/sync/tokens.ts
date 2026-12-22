import { createCipheriv, createDecipheriv, createHash, randomBytes } from 'node:crypto';

import { IsoDateTime } from '@fuelstride/core';
import type { OAuthTokens, ProviderTokens } from '@fuelstride/connectors';
import { z } from 'zod';

/** How early an access token is refreshed before its reported expiry. */
export const TOKEN_REFRESH_SKEW_MS = 60_000;

const ALGORITHM = 'aes-256-gcm';
const IV_BYTES = 12;
const AUTH_TAG_BYTES = 16;

const OAuthTokensSchema = z.strictObject({
  accessToken: z.string().min(1),
  refreshToken: z.string().min(1).optional(),
  providerUserId: z.string().min(1).optional(),
  tokenType: z.string().min(1),
  expiresAt: IsoDateTime.optional(),
  scope: z.string().optional(),
});

export interface EncryptedTokens {
  encrypted: string;
  keyId: string;
}

/**
 * Short, non-secret id of an encryption key, stored beside every ciphertext so a future key
 * rotation can pick the right key.
 */
export function encryptionKeyId(key: Buffer): string {
  if (key.length !== 32) {
    throw new RangeError('Token encryption key must be 32 bytes');
  }
  return createHash('sha256').update(key).digest('hex').slice(0, 16);
}

/** Additional authenticated data binding a ciphertext to its owner and provider. */
export function tokensAad(userId: string, provider: string): string {
  return `connection:${userId}:${provider}`;
}

export function oauthStateAad(userId: string, provider: string): string {
  return `oauth_state:${userId}:${provider}`;
}

function encryptText(plaintext: string, key: Buffer, aad: string): EncryptedTokens {
  const keyId = encryptionKeyId(key);
  const iv = randomBytes(IV_BYTES);
  const cipher = createCipheriv(ALGORITHM, key, iv);
  cipher.setAAD(Buffer.from(aad, 'utf8'));
  const ciphertext = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return {
    encrypted: [
      iv.toString('base64url'),
      tag.toString('base64url'),
      ciphertext.toString('base64url'),
    ].join('.'),
    keyId,
  };
}

function decryptText(encrypted: string, keyId: string, key: Buffer, aad: string): string {
  const expectedKeyId = encryptionKeyId(key);
  if (keyId !== expectedKeyId) {
    throw new Error('Stored value was encrypted with a different key id');
  }
  const parts = encrypted.split('.');
  if (parts.length !== 3) {
    throw new Error('Stored ciphertext is malformed');
  }
  const [ivPart, tagPart, ciphertextPart] = parts;
  if (ivPart === undefined || tagPart === undefined || ciphertextPart === undefined) {
    throw new Error('Stored ciphertext is malformed');
  }
  const iv = Buffer.from(ivPart, 'base64url');
  const tag = Buffer.from(tagPart, 'base64url');
  const ciphertext = Buffer.from(ciphertextPart, 'base64url');
  if (iv.length !== IV_BYTES || tag.length !== AUTH_TAG_BYTES) {
    throw new Error('Stored ciphertext is malformed');
  }
  try {
    const decipher = createDecipheriv(ALGORITHM, key, iv);
    decipher.setAAD(Buffer.from(aad, 'utf8'));
    decipher.setAuthTag(tag);
    return Buffer.concat([decipher.update(ciphertext), decipher.final()]).toString('utf8');
  } catch {
    throw new Error('Stored ciphertext could not be decrypted');
  }
}

/** Encrypt an arbitrary secret with the shared AES-256-GCM scheme and return its key id. */
export function encryptSecret(plaintext: string, key: Buffer, aad: string): EncryptedTokens {
  return encryptText(plaintext, key, aad);
}

/** Decrypt a value written by {@link encryptSecret}. */
export function decryptSecret(encrypted: string, keyId: string, key: Buffer, aad: string): string {
  return decryptText(encrypted, keyId, key, aad);
}

/** Copies only the token fields that are stored at rest (never the Fuelstride user id). */
export function stripProviderUserId(tokens: OAuthTokens | ProviderTokens): OAuthTokens {
  const stored: OAuthTokens = {
    accessToken: tokens.accessToken,
    tokenType: tokens.tokenType,
  };
  if (tokens.refreshToken !== undefined) stored.refreshToken = tokens.refreshToken;
  if (tokens.providerUserId !== undefined) stored.providerUserId = tokens.providerUserId;
  if (tokens.expiresAt !== undefined) stored.expiresAt = tokens.expiresAt;
  if (tokens.scope !== undefined) stored.scope = tokens.scope;
  return stored;
}

/** Encrypts an OAuth token set with AES-256-GCM, returning the ciphertext and key id. */
export function encryptTokens(tokens: OAuthTokens, key: Buffer, aad: string): EncryptedTokens {
  const stored = stripProviderUserId(tokens);
  return encryptText(JSON.stringify(stored), key, aad);
}

/** Decrypts and validates a stored OAuth token set. */
export function decryptTokens(
  encrypted: string,
  keyId: string,
  key: Buffer,
  aad: string,
): OAuthTokens {
  const plaintext = decryptText(encrypted, keyId, key, aad);
  let parsed: unknown;
  try {
    parsed = JSON.parse(plaintext) as unknown;
  } catch {
    throw new Error('Stored tokens are not valid JSON');
  }
  const result = OAuthTokensSchema.safeParse(parsed);
  if (!result.success) {
    throw new Error('Stored tokens are invalid');
  }
  return result.data;
}

export function encryptCodeVerifier(verifier: string, key: Buffer, aad: string): EncryptedTokens {
  return encryptText(verifier, key, aad);
}

export function decryptCodeVerifier(
  encrypted: string,
  keyId: string,
  key: Buffer,
  aad: string,
): string {
  const verifier = decryptText(encrypted, keyId, key, aad);
  if (verifier.length === 0) {
    throw new Error('Stored code verifier is empty');
  }
  return verifier;
}

/** True when the access token is expired or expires inside the refresh skew window. */
export function tokenNeedsRefresh(
  tokens: OAuthTokens,
  now: Date,
  skewMs: number = TOKEN_REFRESH_SKEW_MS,
): boolean {
  if (tokens.expiresAt === undefined) return false;
  const expiresMs = Date.parse(tokens.expiresAt);
  if (Number.isNaN(expiresMs)) return true;
  return expiresMs - now.getTime() <= skewMs;
}
