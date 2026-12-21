import { and, eq, isNull } from 'drizzle-orm';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { hashOtpCode } from '../src/crypto.js';
import { consents, otpCodes, profiles, refreshTokens, users } from '../src/db/schema.js';
import { apiRequest, createHarness, readJson, signUp, type TestHarness } from './harness.js';

interface ErrorBody {
  error: { code: string; message: string; details?: unknown };
}

interface TokenBody {
  accessToken: string;
  refreshToken: string;
  user?: { id: string; email: string; createdAt: string };
}

describe('auth routes', () => {
  let harness: TestHarness;

  beforeEach(async () => {
    harness = await createHarness();
  });

  afterEach(async () => {
    await harness.close();
  });

  describe('POST /v1/auth/otp/request', () => {
    it('sends a six-digit code stored hashed and returns 202', async () => {
      const response = await apiRequest(harness.app, '/v1/auth/otp/request', {
        method: 'POST',
        body: { email: 'Alex.Tane@Example.test' },
      });
      expect(response.status).toBe(202);
      await expect(readJson(response)).resolves.toEqual({ ok: true });
      expect(harness.email.messages).toHaveLength(1);
      const message = harness.email.messages[0];
      expect(message?.to).toBe('alex.tane@example.test');
      expect(message?.subject).toBe('Your Fuelstride sign-in code');
      const code = harness.email.lastCodeFor('alex.tane@example.test');
      expect(code).toMatch(/^\d{6}$/);

      const rows = await harness.db.select().from(otpCodes);
      expect(rows).toHaveLength(1);
      const row = rows[0];
      expect(row?.email).toBe('alex.tane@example.test');
      expect(row?.codeHash).toBe(
        hashOtpCode('alex.tane@example.test', code, harness.config.jwtSecret),
      );
      expect(row?.codeHash).not.toContain(code);
      expect(row?.attempts).toBe(0);
      expect(row?.expiresAt.toISOString()).toBe('2026-12-21T00:10:00.000Z');
    });

    it('replaces an earlier unconsumed code for the same email', async () => {
      await apiRequest(harness.app, '/v1/auth/otp/request', {
        method: 'POST',
        body: { email: 'alex.tane@example.test' },
      });
      harness.clock.advance(1000);
      await apiRequest(harness.app, '/v1/auth/otp/request', {
        method: 'POST',
        body: { email: 'alex.tane@example.test' },
      });
      const active = await harness.db
        .select()
        .from(otpCodes)
        .where(and(eq(otpCodes.email, 'alex.tane@example.test'), isNull(otpCodes.consumedAt)));
      expect(active).toHaveLength(1);
      const all = await harness.db.select().from(otpCodes);
      expect(all).toHaveLength(2);
    });

    it('returns 400 for an invalid body', async () => {
      const response = await apiRequest(harness.app, '/v1/auth/otp/request', {
        method: 'POST',
        body: { email: 'not-an-email' },
      });
      expect(response.status).toBe(400);
      const body = await readJson<ErrorBody>(response);
      expect(body.error.code).toBe('validation_error');
      expect(body.error.details).toEqual([
        expect.objectContaining({ source: 'body', path: 'email' }),
      ]);
    });

    it('returns validation_error for malformed JSON and missing fields', async () => {
      const malformed = await apiRequest(harness.app, '/v1/auth/otp/request', {
        method: 'POST',
        rawBody: '{"email":',
      });
      expect(malformed.status).toBe(400);
      const malformedBody = await readJson<ErrorBody>(malformed);
      expect(malformedBody.error.details).toEqual([
        expect.objectContaining({ code: 'invalid_json' }),
      ]);

      const missing = await apiRequest(harness.app, '/v1/auth/otp/request', {
        method: 'POST',
        body: {},
      });
      expect(missing.status).toBe(400);
      const empty = await apiRequest(harness.app, '/v1/auth/otp/request', {
        method: 'POST',
      });
      expect(empty.status).toBe(400);
    });

    it('returns 429 when the auth rate limit is exceeded', async () => {
      const other = await createHarness({ rateLimits: { authMax: 1, ipMax: 100 } });
      try {
        const first = await apiRequest(other.app, '/v1/auth/otp/request', {
          method: 'POST',
          body: { email: 'alex.tane@example.test' },
        });
        expect(first.status).toBe(202);
        const second = await apiRequest(other.app, '/v1/auth/otp/request', {
          method: 'POST',
          body: { email: 'alex.tane@example.test' },
        });
        expect(second.status).toBe(429);
        const body = await readJson<ErrorBody>(second);
        expect(body.error.code).toBe('rate_limited');
      } finally {
        await other.close();
      }
    });

    it('returns 503 feature_unavailable when email is not configured', async () => {
      const other = await createHarness({
        env: { NODE_ENV: 'production', EMAIL_PROVIDER: undefined },
      });
      try {
        expect(other.config.email).toBeNull();
        const response = await apiRequest(other.app, '/v1/auth/otp/request', {
          method: 'POST',
          body: { email: 'alex.tane@example.test' },
        });
        expect(response.status).toBe(503);
        const body = await readJson<ErrorBody>(response);
        expect(body.error.code).toBe('feature_unavailable');
      } finally {
        await other.close();
      }
    });

    it('keeps the previous code valid when sending a new code fails', async () => {
      const messages: string[] = [];
      let failNext = false;
      const sender = {
        send: (message: { to: string; subject: string; text: string }) => {
          if (failNext) return Promise.reject(new Error('email service down'));
          messages.push(message.text);
          return Promise.resolve();
        },
      };
      const other = await createHarness({ emailSender: sender });
      try {
        const first = await apiRequest(other.app, '/v1/auth/otp/request', {
          method: 'POST',
          body: { email: 'alex.tane@example.test' },
        });
        expect(first.status).toBe(202);
        const firstCode = /(\d{6})/.exec(messages[0] ?? '')?.[1] ?? '';
        expect(firstCode).toMatch(/^\d{6}$/);

        failNext = true;
        const failed = await apiRequest(other.app, '/v1/auth/otp/request', {
          method: 'POST',
          body: { email: 'alex.tane@example.test' },
        });
        expect(failed.status).toBe(502);
        const active = await other.db
          .select()
          .from(otpCodes)
          .where(and(eq(otpCodes.email, 'alex.tane@example.test'), isNull(otpCodes.consumedAt)));
        expect(active).toHaveLength(1);

        const verify = await apiRequest(other.app, '/v1/auth/otp/verify', {
          method: 'POST',
          body: { email: 'alex.tane@example.test', code: firstCode },
        });
        expect(verify.status).toBe(200);
      } finally {
        await other.close();
      }
    });

    it('returns 502 upstream_error when the email sender fails', async () => {
      const other = await createHarness({
        emailSender: {
          send: () => Promise.reject(new Error('email service down')),
        },
      });
      try {
        const response = await apiRequest(other.app, '/v1/auth/otp/request', {
          method: 'POST',
          body: { email: 'alex.tane@example.test' },
        });
        expect(response.status).toBe(502);
        const body = await readJson<ErrorBody>(response);
        expect(body.error.code).toBe('upstream_error');
        expect(JSON.stringify(other.logs)).toContain('failed to send sign-in email');
      } finally {
        await other.close();
      }
    });
  });

  describe('POST /v1/auth/otp/verify', () => {
    it('creates the account, profile and consent and returns tokens', async () => {
      const user = await signUp(harness, 'alex.tane@example.test');
      expect(user.accessToken.split('.')).toHaveLength(3);
      expect(user.refreshToken.length).toBeGreaterThan(20);

      const userRows = await harness.db.select().from(users);
      expect(userRows).toHaveLength(1);
      expect(userRows[0]?.email).toBe('alex.tane@example.test');
      const profileRows = await harness.db.select().from(profiles);
      expect(profileRows[0]).toMatchObject({
        userId: user.userId,
        timeZone: 'Pacific/Auckland',
        locale: 'en-NZ',
        energyUnit: 'kJ',
        householdSize: 1,
      });
      const consentRows = await harness.db.select().from(consents);
      expect(consentRows[0]).toMatchObject({ userId: user.userId, aiProcessing: false });
      const tokenRows = await harness.db.select().from(refreshTokens);
      expect(tokenRows).toHaveLength(1);
      expect(tokenRows[0]?.tokenHash).not.toBe(user.refreshToken);
    });

    it('signs in an existing account without creating another user', async () => {
      const first = await signUp(harness, 'alex.tane@example.test');
      const second = await signUp(harness, 'alex.tane@example.test');
      expect(second.userId).toBe(first.userId);
      const userRows = await harness.db.select().from(users);
      expect(userRows).toHaveLength(1);
    });

    it('returns 401 for a wrong code and locks after five attempts', async () => {
      await apiRequest(harness.app, '/v1/auth/otp/request', {
        method: 'POST',
        body: { email: 'alex.tane@example.test' },
      });
      const code = harness.email.lastCodeFor('alex.tane@example.test');
      const wrong = code === '000000' ? '111111' : '000000';
      for (let attempt = 1; attempt <= 5; attempt += 1) {
        const response = await apiRequest(harness.app, '/v1/auth/otp/verify', {
          method: 'POST',
          body: { email: 'alex.tane@example.test', code: wrong },
        });
        expect(response.status).toBe(401);
      }
      const rows = await harness.db.select().from(otpCodes);
      expect(rows[0]?.attempts).toBe(5);
      expect(rows[0]?.consumedAt).not.toBeNull();
      const locked = await apiRequest(harness.app, '/v1/auth/otp/verify', {
        method: 'POST',
        body: { email: 'alex.tane@example.test', code },
      });
      expect(locked.status).toBe(401);
    });

    it('returns 401 when the code has expired after ten minutes', async () => {
      await apiRequest(harness.app, '/v1/auth/otp/request', {
        method: 'POST',
        body: { email: 'alex.tane@example.test' },
      });
      const code = harness.email.lastCodeFor('alex.tane@example.test');
      harness.clock.advance(10 * 60 * 1000 + 1);
      const response = await apiRequest(harness.app, '/v1/auth/otp/verify', {
        method: 'POST',
        body: { email: 'alex.tane@example.test', code },
      });
      expect(response.status).toBe(401);
    });

    it('returns 401 when no code was requested or the code was already used', async () => {
      const none = await apiRequest(harness.app, '/v1/auth/otp/verify', {
        method: 'POST',
        body: { email: 'nobody@example.test', code: '123456' },
      });
      expect(none.status).toBe(401);

      const user = await signUp(harness, 'alex.tane@example.test');
      const reused = await apiRequest(harness.app, '/v1/auth/otp/verify', {
        method: 'POST',
        body: { email: user.email, code: user.code },
      });
      expect(reused.status).toBe(401);
    });

    it('returns 400 for an invalid body', async () => {
      const badEmail = await apiRequest(harness.app, '/v1/auth/otp/verify', {
        method: 'POST',
        body: { email: 'nope', code: '123456' },
      });
      expect(badEmail.status).toBe(400);
      const badCode = await apiRequest(harness.app, '/v1/auth/otp/verify', {
        method: 'POST',
        body: { email: 'alex.tane@example.test', code: '12345' },
      });
      expect(badCode.status).toBe(400);
      const body = await readJson<ErrorBody>(badCode);
      expect(body.error.code).toBe('validation_error');
    });

    it('returns 429 when the auth rate limit is exceeded', async () => {
      const other = await createHarness({ rateLimits: { authMax: 1, ipMax: 100 } });
      try {
        const first = await apiRequest(other.app, '/v1/auth/otp/verify', {
          method: 'POST',
          body: { email: 'alex.tane@example.test', code: '123456' },
        });
        expect(first.status).toBe(401);
        const second = await apiRequest(other.app, '/v1/auth/otp/verify', {
          method: 'POST',
          body: { email: 'alex.tane@example.test', code: '123456' },
        });
        expect(second.status).toBe(429);
      } finally {
        await other.close();
      }
    });
  });

  describe('POST /v1/auth/refresh and /v1/auth/logout', () => {
    it('rotates the refresh token on every use', async () => {
      const user = await signUp(harness);
      harness.clock.advance(1000);
      const response = await apiRequest(harness.app, '/v1/auth/refresh', {
        method: 'POST',
        body: { refreshToken: user.refreshToken },
      });
      expect(response.status).toBe(200);
      const tokens = await readJson<TokenBody>(response);
      expect(tokens.refreshToken).not.toBe(user.refreshToken);
      expect(tokens.accessToken).not.toBe(user.accessToken);

      const next = await apiRequest(harness.app, '/v1/auth/refresh', {
        method: 'POST',
        body: { refreshToken: tokens.refreshToken },
      });
      expect(next.status).toBe(200);
      const rows = await harness.db.select().from(refreshTokens);
      expect(rows).toHaveLength(3);
      expect(rows.filter((row) => row.rotatedAt !== null)).toHaveLength(2);
    });

    it('revokes the whole family when a rotated token is reused', async () => {
      const user = await signUp(harness);
      harness.clock.advance(1000);
      const rotated = await apiRequest(harness.app, '/v1/auth/refresh', {
        method: 'POST',
        body: { refreshToken: user.refreshToken },
      });
      const tokens = await readJson<TokenBody>(rotated);

      harness.clock.advance(31_000);
      const reuse = await apiRequest(harness.app, '/v1/auth/refresh', {
        method: 'POST',
        body: { refreshToken: user.refreshToken },
      });
      expect(reuse.status).toBe(401);

      const next = await apiRequest(harness.app, '/v1/auth/refresh', {
        method: 'POST',
        body: { refreshToken: tokens.refreshToken },
      });
      expect(next.status).toBe(401);
      const rows = await harness.db.select().from(refreshTokens);
      expect(rows.every((row) => row.revokedAt !== null)).toBe(true);
    });

    it('allows a just-rotated token to be retried within the grace window without revoking the family', async () => {
      const user = await signUp(harness);
      harness.clock.advance(1000);
      const first = await apiRequest(harness.app, '/v1/auth/refresh', {
        method: 'POST',
        body: { refreshToken: user.refreshToken },
      });
      expect(first.status).toBe(200);
      const firstTokens = await readJson<TokenBody>(first);

      harness.clock.advance(5000);
      const retry = await apiRequest(harness.app, '/v1/auth/refresh', {
        method: 'POST',
        body: { refreshToken: user.refreshToken },
      });
      expect(retry.status).toBe(200);
      const retryTokens = await readJson<TokenBody>(retry);
      expect(retryTokens.refreshToken).not.toBe(firstTokens.refreshToken);

      const next = await apiRequest(harness.app, '/v1/auth/refresh', {
        method: 'POST',
        body: { refreshToken: firstTokens.refreshToken },
      });
      expect(next.status).toBe(200);
      const rows = await harness.db.select().from(refreshTokens);
      expect(rows.every((row) => row.revokedAt === null)).toBe(true);

      harness.clock.advance(60_000);
      const tooLate = await apiRequest(harness.app, '/v1/auth/refresh', {
        method: 'POST',
        body: { refreshToken: user.refreshToken },
      });
      expect(tooLate.status).toBe(401);
    });

    it('rejects an unknown, expired or revoked refresh token', async () => {
      const unknown = await apiRequest(harness.app, '/v1/auth/refresh', {
        method: 'POST',
        body: { refreshToken: 'not-a-real-token' },
      });
      expect(unknown.status).toBe(401);

      const user = await signUp(harness);
      await harness.db
        .update(refreshTokens)
        .set({ revokedAt: harness.clock.now() })
        .where(eq(refreshTokens.userId, user.userId));
      const revoked = await apiRequest(harness.app, '/v1/auth/refresh', {
        method: 'POST',
        body: { refreshToken: user.refreshToken },
      });
      expect(revoked.status).toBe(401);

      const expiring = await signUp(harness, 'other@example.test');
      harness.clock.advance(31 * 24 * 60 * 60 * 1000);
      const expired = await apiRequest(harness.app, '/v1/auth/refresh', {
        method: 'POST',
        body: { refreshToken: expiring.refreshToken },
      });
      expect(expired.status).toBe(401);
    });

    it('validates the refresh body', async () => {
      const response = await apiRequest(harness.app, '/v1/auth/refresh', {
        method: 'POST',
        body: { refreshToken: '' },
      });
      expect(response.status).toBe(400);
      const body = await readJson<ErrorBody>(response);
      expect(body.error.code).toBe('validation_error');
    });

    it('rate limits refresh requests', async () => {
      const other = await createHarness({ rateLimits: { authMax: 1, ipMax: 100 } });
      try {
        const first = await apiRequest(other.app, '/v1/auth/refresh', {
          method: 'POST',
          body: { refreshToken: 'unknown' },
        });
        expect(first.status).toBe(401);
        const second = await apiRequest(other.app, '/v1/auth/refresh', {
          method: 'POST',
          body: { refreshToken: 'unknown' },
        });
        expect(second.status).toBe(429);
      } finally {
        await other.close();
      }
    });

    it('logs out by revoking the token family', async () => {
      const user = await signUp(harness);
      const logout = await apiRequest(harness.app, '/v1/auth/logout', {
        method: 'POST',
        body: { refreshToken: user.refreshToken },
      });
      expect(logout.status).toBe(200);
      await expect(readJson(logout)).resolves.toEqual({ ok: true });
      const refresh = await apiRequest(harness.app, '/v1/auth/refresh', {
        method: 'POST',
        body: { refreshToken: user.refreshToken },
      });
      expect(refresh.status).toBe(401);
    });

    it('returns 401 for logging out an unknown token', async () => {
      const response = await apiRequest(harness.app, '/v1/auth/logout', {
        method: 'POST',
        body: { refreshToken: 'unknown-token' },
      });
      expect(response.status).toBe(401);
    });

    it('validates the logout body and rate limits it', async () => {
      const invalid = await apiRequest(harness.app, '/v1/auth/logout', {
        method: 'POST',
        body: { refreshToken: '' },
      });
      expect(invalid.status).toBe(400);

      const other = await createHarness({ rateLimits: { authMax: 1, ipMax: 100 } });
      try {
        const first = await apiRequest(other.app, '/v1/auth/logout', {
          method: 'POST',
          body: { refreshToken: 'unknown' },
        });
        expect(first.status).toBe(401);
        const second = await apiRequest(other.app, '/v1/auth/logout', {
          method: 'POST',
          body: { refreshToken: 'unknown' },
        });
        expect(second.status).toBe(429);
      } finally {
        await other.close();
      }
    });
  });
});
