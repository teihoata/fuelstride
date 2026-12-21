import { createHash, createHmac, randomBytes, randomInt, timingSafeEqual } from 'node:crypto';

/** Generates a UUID v7 (time-ordered) identifier. */
export function uuidv7(nowMs: number = Date.now()): string {
  const timestampHex = Math.max(0, Math.trunc(nowMs)).toString(16).padStart(12, '0').slice(-12);
  const randomHex = randomBytes(10).toString('hex');
  const variantNibble = ((Number.parseInt(randomHex.slice(3, 4), 16) & 0x3) | 0x8).toString(16);
  const third = `7${randomHex.slice(0, 3)}`;
  const fourth = `${variantNibble}${randomHex.slice(4, 7)}`;
  const fifth = randomHex.slice(7, 19);
  return `${timestampHex.slice(0, 8)}-${timestampHex.slice(8, 12)}-${third}-${fourth}-${fifth}`;
}

/** Generates a uniformly random six-digit one-time code. */
export function generateOtpCode(): string {
  return randomInt(0, 1_000_000).toString().padStart(6, '0');
}

/** HMAC-SHA256 of a one-time code bound to its email, so a database dump cannot guess codes. */
export function hashOtpCode(email: string, code: string, pepper: string): string {
  return createHmac('sha256', pepper).update(`${email}:${code}`).digest('hex');
}

export function otpCodeMatches(
  expectedHash: string,
  email: string,
  code: string,
  pepper: string,
): boolean {
  const actual = Buffer.from(hashOtpCode(email, code, pepper), 'hex');
  const expected = Buffer.from(expectedHash, 'hex');
  return actual.length === expected.length && timingSafeEqual(actual, expected);
}

/** Generates an opaque refresh token (256 bits, base64url). */
export function generateOpaqueToken(): string {
  return randomBytes(32).toString('base64url');
}

/** Hashes an opaque token for storage. */
export function hashToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}
