import { SignJWT } from 'jose';
import { describe, expect, it } from 'vitest';

import {
  issueAccessToken,
  JWT_AUDIENCE,
  JWT_ISSUER,
  verifyAccessToken,
} from '../src/auth/tokens.js';
import {
  generateOpaqueToken,
  generateOtpCode,
  hashOtpCode,
  hashToken,
  otpCodeMatches,
  uuidv7,
} from '../src/crypto.js';
import { errorMessage, errorName } from '../src/errors.js';
import { FixedWindowRateLimiter } from '../src/http/rateLimit.js';
import { MutableClock } from './harness.js';

const UUID_V7 = /^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

describe('crypto helpers', () => {
  it('generates time-ordered UUID v7 identifiers', () => {
    const earlier = uuidv7(Date.parse('2026-12-21T00:00:00.000Z'));
    const later = uuidv7(Date.parse('2026-12-21T00:00:01.000Z'));
    expect(earlier).toMatch(UUID_V7);
    expect(later).toMatch(UUID_V7);
    expect(earlier < later).toBe(true);
    expect(uuidv7()).toMatch(UUID_V7);
    expect(uuidv7(0)).toMatch(UUID_V7);
  });

  it('generates six-digit one-time codes', () => {
    for (let i = 0; i < 20; i += 1) {
      expect(generateOtpCode()).toMatch(/^\d{6}$/);
    }
  });

  it('hashes one-time codes with the email and pepper and compares safely', () => {
    const hash = hashOtpCode('alex@example.test', '123456', 'pepper');
    expect(hash).toBe(hashOtpCode('alex@example.test', '123456', 'pepper'));
    expect(hash).not.toBe(hashOtpCode('other@example.test', '123456', 'pepper'));
    expect(hash).not.toBe(hashOtpCode('alex@example.test', '123456', 'other-pepper'));
    expect(otpCodeMatches(hash, 'alex@example.test', '123456', 'pepper')).toBe(true);
    expect(otpCodeMatches(hash, 'alex@example.test', '654321', 'pepper')).toBe(false);
    expect(otpCodeMatches('abcd', 'alex@example.test', '123456', 'pepper')).toBe(false);
  });

  it('generates opaque tokens and stores only their hash', () => {
    const token = generateOpaqueToken();
    expect(token).toMatch(/^[A-Za-z0-9_-]{40,}$/);
    expect(token).not.toBe(generateOpaqueToken());
    expect(hashToken(token)).toHaveLength(64);
    expect(hashToken(token)).toBe(hashToken(token));
  });
});

describe('access tokens', () => {
  const secret = 'test-jwt-secret-that-is-at-least-32-characters-long';
  const start = new Date('2026-12-21T00:00:00.000Z');

  it('issues a 15-minute HS256 token that verifies to the user id', async () => {
    const token = await issueAccessToken('user-123', {
      secret,
      ttlSeconds: 900,
      now: start,
    });
    await expect(verifyAccessToken(token, { secret, now: start })).resolves.toBe('user-123');
    await expect(
      verifyAccessToken(token, { secret, now: new Date(start.getTime() + 899_000) }),
    ).resolves.toBe('user-123');
    await expect(
      verifyAccessToken(token, { secret, now: new Date(start.getTime() + 900_000) }),
    ).resolves.toBeNull();
  });

  it('uses the current clock when no date is passed', async () => {
    const token = await issueAccessToken('user-123', { secret, ttlSeconds: 900 });
    await expect(verifyAccessToken(token, { secret })).resolves.toBe('user-123');
  });

  it('rejects tokens with a wrong secret, bad format or missing subject', async () => {
    const token = await issueAccessToken('user-123', { secret, ttlSeconds: 900, now: start });
    await expect(
      verifyAccessToken(token, { secret: `${secret}-other`, now: start }),
    ).resolves.toBeNull();
    await expect(verifyAccessToken('not-a-token', { secret, now: start })).resolves.toBeNull();

    const noSubject = await new SignJWT({})
      .setProtectedHeader({ alg: 'HS256' })
      .setIssuer(JWT_ISSUER)
      .setAudience(JWT_AUDIENCE)
      .setIssuedAt(Math.floor(start.getTime() / 1000))
      .setExpirationTime(Math.floor(start.getTime() / 1000) + 900)
      .sign(new TextEncoder().encode(secret));
    await expect(verifyAccessToken(noSubject, { secret, now: start })).resolves.toBeNull();
  });
});

describe('FixedWindowRateLimiter', () => {
  it('counts hits within a window and resets after it', () => {
    const clock = new MutableClock('2026-12-21T00:00:00.000Z');
    const limiter = new FixedWindowRateLimiter(clock.now);
    const first = limiter.hit('ip:1', 1000, 2);
    expect(first).toMatchObject({ allowed: true, limit: 2, remaining: 1, retryAfterSeconds: 1 });
    const second = limiter.hit('ip:1', 1000, 2);
    expect(second).toMatchObject({ allowed: true, remaining: 0 });
    const third = limiter.hit('ip:1', 1000, 2);
    expect(third).toMatchObject({ allowed: false, remaining: 0 });
    clock.advance(1000);
    const nextWindow = limiter.hit('ip:1', 1000, 2);
    expect(nextWindow.allowed).toBe(true);
    limiter.reset();
    expect(limiter.hit('ip:1', 1000, 2).remaining).toBe(1);
  });

  it('uses the system clock by default', () => {
    const limiter = new FixedWindowRateLimiter();
    expect(limiter.hit('ip:now', 1000, 1).allowed).toBe(true);
    expect(limiter.hit('ip:now', 1000, 1).allowed).toBe(false);
  });

  it('prunes expired buckets when it grows too large and keeps live ones', () => {
    const clock = new MutableClock('2026-12-21T00:00:00.000Z');
    const limiter = new FixedWindowRateLimiter(clock.now);
    limiter.hit('ip:long', 1_000_000, 100);
    for (let i = 0; i < 10_001; i += 1) {
      limiter.hit(`ip:${String(i)}`, 1000, 1);
    }
    clock.advance(1000);
    const decision = limiter.hit('ip:fresh', 1000, 1);
    expect(decision.allowed).toBe(true);
    const second = limiter.hit('ip:fresh', 1000, 1);
    expect(second.allowed).toBe(false);
  });
});

describe('error helpers', () => {
  it('reads the name and message from errors and falls back for non-errors', () => {
    expect(errorName(new TypeError('bad'))).toBe('TypeError');
    expect(errorName('bad')).toBe('UnknownError');
    expect(errorMessage(new Error('broken'), 'fallback')).toBe('broken');
    expect(errorMessage('broken', 'fallback')).toBe('fallback');
  });
});
