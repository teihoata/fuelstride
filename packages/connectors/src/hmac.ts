import { createHmac, timingSafeEqual } from 'node:crypto';

export type HmacEncoding = 'hex' | 'base64' | 'base64url';

export type HmacPayload = string | Uint8Array;
export type HmacSecret = string | Uint8Array;

function digest(secret: HmacSecret, payload: HmacPayload): Buffer {
  return createHmac('sha256', secret).update(payload).digest();
}

/** HMAC-SHA256 digest in the requested encoding. */
export function computeHmacSha256(
  secret: HmacSecret,
  payload: HmacPayload,
  encoding: HmacEncoding = 'hex',
): string {
  return digest(secret, payload).toString(encoding);
}

export interface VerifyHmacInput {
  secret: HmacSecret;
  payload: HmacPayload;
  signature: string;
  encoding?: HmacEncoding;
  /** Optional scheme prefix such as `sha256=`. */
  prefix?: string;
}

function safeEqualText(left: string, right: string): boolean {
  const leftBytes = Buffer.from(left, 'utf8');
  const rightBytes = Buffer.from(right, 'utf8');
  if (leftBytes.length !== rightBytes.length) return false;
  return timingSafeEqual(leftBytes, rightBytes);
}

/**
 * Constant-time HMAC-SHA256 verification. Hex signatures are compared
 * case-insensitively because providers differ on case; other encodings are
 * compared exactly.
 */
export function verifyHmacSha256(input: VerifyHmacInput): boolean {
  if (input.secret.length === 0 || input.signature.length === 0) return false;
  const encoding = input.encoding ?? 'hex';
  let candidate = input.signature.trim();
  if (input.prefix !== undefined && input.prefix.length > 0) {
    if (!candidate.toLowerCase().startsWith(input.prefix.toLowerCase())) return false;
    candidate = candidate.slice(input.prefix.length);
  }
  if (candidate.length === 0) return false;
  const expected = computeHmacSha256(input.secret, input.payload, encoding);
  if (encoding === 'hex') {
    return safeEqualText(candidate.toLowerCase(), expected.toLowerCase());
  }
  return safeEqualText(candidate, expected);
}
