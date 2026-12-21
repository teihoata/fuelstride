import { describe, expect, it } from 'vitest';

import { computeHmacSha256, verifyHmacSha256 } from '../src/index.js';

describe('HMAC-SHA256 helpers', () => {
  it('computes digests in hex, base64 and base64url', () => {
    const hex = computeHmacSha256('secret', 'payload');
    expect(hex).toMatch(/^[0-9a-f]{64}$/);
    expect(computeHmacSha256('secret', 'payload', 'base64')).not.toBe(hex);
    expect(computeHmacSha256('secret', 'payload', 'base64url')).not.toContain('=');
    expect(computeHmacSha256(Buffer.from('secret'), Buffer.from('payload'))).toBe(hex);
  });

  it('verifies a valid signature case-insensitively for hex', () => {
    const signature = computeHmacSha256('secret', 'payload');
    expect(verifyHmacSha256({ secret: 'secret', payload: 'payload', signature })).toBe(true);
    expect(
      verifyHmacSha256({
        secret: 'secret',
        payload: 'payload',
        signature: signature.toUpperCase(),
      }),
    ).toBe(true);
  });

  it('rejects tampered payloads, wrong secrets and malformed signatures', () => {
    const signature = computeHmacSha256('secret', 'payload');
    expect(verifyHmacSha256({ secret: 'secret', payload: 'payload!', signature })).toBe(false);
    expect(verifyHmacSha256({ secret: 'other', payload: 'payload', signature })).toBe(false);
    expect(verifyHmacSha256({ secret: 'secret', payload: 'payload', signature: 'abcd' })).toBe(
      false,
    );
    expect(verifyHmacSha256({ secret: 'secret', payload: 'payload', signature: '' })).toBe(false);
    expect(verifyHmacSha256({ secret: '', payload: 'payload', signature })).toBe(false);
  });

  it('supports scheme prefixes and other encodings', () => {
    const base64 = computeHmacSha256('secret', 'payload', 'base64');
    expect(
      verifyHmacSha256({
        secret: 'secret',
        payload: 'payload',
        signature: `sha256=${base64}`,
        encoding: 'base64',
        prefix: 'sha256=',
      }),
    ).toBe(true);
    expect(
      verifyHmacSha256({
        secret: 'secret',
        payload: 'payload',
        signature: `md5=${base64}`,
        encoding: 'base64',
        prefix: 'sha256=',
      }),
    ).toBe(false);
    expect(
      verifyHmacSha256({
        secret: 'secret',
        payload: 'payload',
        signature: 'sha256=',
        encoding: 'base64',
        prefix: 'sha256=',
      }),
    ).toBe(false);
  });
});
