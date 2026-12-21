import {
  LogoutBodySchema,
  RefreshTokenBodySchema,
  RequestOtpBodySchema,
  VerifyOtpBodySchema,
} from '@fuelstride/core';
import { and, desc, eq, isNull } from 'drizzle-orm';
import type { Hono } from 'hono';
import type { z } from 'zod';

import { issueAccessToken } from '../auth/tokens.js';
import {
  generateOpaqueToken,
  generateOtpCode,
  hashOtpCode,
  hashToken,
  otpCodeMatches,
  uuidv7,
} from '../crypto.js';
import { consents, otpCodes, profiles, refreshTokens, users } from '../db/schema.js';
import type { EmailSender } from '../email.js';
import { ApiError, errorName } from '../errors.js';
import type { AppEnv } from '../http/app-env.js';
import type { AppDeps } from '../http/deps.js';
import { defineRoute } from '../http/route.js';
import { DEFAULT_DIETARY, toUser } from './mappers.js';

export type RequestOtpBody = z.infer<typeof RequestOtpBodySchema>;
export type VerifyOtpBody = z.infer<typeof VerifyOtpBodySchema>;
export type RefreshTokenBody = z.infer<typeof RefreshTokenBodySchema>;
export type LogoutBody = z.infer<typeof LogoutBodySchema>;

const DAY_MS = 24 * 60 * 60 * 1000;

export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

type VerifyOutcome = { kind: 'invalid' } | { kind: 'ok'; user: typeof users.$inferSelect };

export function registerAuthRoutes(app: Hono<AppEnv>, deps: AppDeps): void {
  const { config, db, now, logger } = deps;

  async function issueTokens(
    userId: string,
    familyId: string,
  ): Promise<{ accessToken: string; refreshToken: string }> {
    const at = now();
    const accessToken = await issueAccessToken(userId, {
      secret: config.jwtSecret,
      ttlSeconds: config.tokens.accessTtlSeconds,
      now: at,
    });
    const refreshToken = generateOpaqueToken();
    await db.insert(refreshTokens).values({
      id: uuidv7(at.getTime()),
      userId,
      familyId,
      tokenHash: hashToken(refreshToken),
      expiresAt: new Date(at.getTime() + config.tokens.refreshTtlDays * DAY_MS),
      createdAt: at,
    });
    return { accessToken, refreshToken };
  }

  function emailSender(): EmailSender {
    if (config.email === null || deps.emailSender === null) {
      throw new ApiError('feature_unavailable', 'Email sign-in is not configured.');
    }
    return deps.emailSender;
  }

  app.post(
    '/v1/auth/otp/request',
    defineRoute<undefined, undefined, RequestOtpBody>('request-otp', async ({ body }) => {
      const sender = emailSender();
      const at = now();
      const email = normalizeEmail(body.email);
      const code = generateOtpCode();
      const expiresAt = new Date(at.getTime() + config.otp.ttlSeconds * 1000);
      const codeHash = hashOtpCode(email, code, config.jwtSecret);

      const minutes = Math.max(1, Math.round(config.otp.ttlSeconds / 60));
      try {
        await sender.send({
          to: email,
          subject: 'Your Fuelstride sign-in code',
          text: `Your Fuelstride sign-in code is ${code}. It expires in ${String(minutes)} minutes.`,
        });
      } catch (error) {
        logger.error({ errorName: errorName(error) }, 'failed to send sign-in email');
        throw new ApiError(
          'upstream_error',
          'Could not send the sign-in email. Try again shortly.',
        );
      }
      // Only replace the previous active code once the new email has been handed to the sender, so a
      // provider outage never consumes a code the person already received.
      await db.transaction(async (tx) => {
        await tx
          .update(otpCodes)
          .set({ consumedAt: at })
          .where(and(eq(otpCodes.email, email), isNull(otpCodes.consumedAt)));
        await tx.insert(otpCodes).values({
          id: uuidv7(at.getTime()),
          email,
          codeHash,
          expiresAt,
          attempts: 0,
          consumedAt: null,
          createdAt: at,
        });
      });
      return { status: 202, body: { ok: true } };
    }),
  );

  app.post(
    '/v1/auth/otp/verify',
    defineRoute<undefined, undefined, VerifyOtpBody>('verify-otp', async ({ body }) => {
      const at = now();
      const email = normalizeEmail(body.email);
      const outcome = await db.transaction(async (tx): Promise<VerifyOutcome> => {
        const rows = await tx
          .select()
          .from(otpCodes)
          .where(and(eq(otpCodes.email, email), isNull(otpCodes.consumedAt)))
          .orderBy(desc(otpCodes.createdAt), desc(otpCodes.id))
          .limit(1)
          .for('update');
        const otp = rows[0];
        if (otp === undefined) return { kind: 'invalid' };
        if (otp.expiresAt.getTime() <= at.getTime() || otp.attempts >= config.otp.maxAttempts) {
          return { kind: 'invalid' };
        }
        if (!otpCodeMatches(otp.codeHash, email, body.code, config.jwtSecret)) {
          const attempts = otp.attempts + 1;
          await tx
            .update(otpCodes)
            .set({
              attempts,
              consumedAt: attempts >= config.otp.maxAttempts ? at : otp.consumedAt,
            })
            .where(eq(otpCodes.id, otp.id));
          return { kind: 'invalid' };
        }
        await tx.update(otpCodes).set({ consumedAt: at }).where(eq(otpCodes.id, otp.id));

        const existing = await tx.select().from(users).where(eq(users.email, email)).limit(1);
        let user = existing[0];
        if (user === undefined) {
          const userId = uuidv7(at.getTime());
          await tx.insert(users).values({ id: userId, email, createdAt: at });
          await tx.insert(profiles).values({
            userId,
            dietary: DEFAULT_DIETARY,
            createdAt: at,
            updatedAt: at,
          });
          await tx.insert(consents).values({
            userId,
            aiProcessing: false,
            aiSources: [],
            grantedAt: at,
          });
          user = { id: userId, email, createdAt: at };
        }
        return { kind: 'ok', user };
      });

      if (outcome.kind !== 'ok') {
        throw new ApiError('unauthorized', 'That code is not valid or has expired.');
      }

      const familyId = uuidv7(at.getTime());
      const tokens = await issueTokens(outcome.user.id, familyId);
      return {
        status: 200,
        body: { ...tokens, user: toUser(outcome.user) },
      };
    }),
  );

  app.post(
    '/v1/auth/refresh',
    defineRoute<undefined, undefined, RefreshTokenBody>('refresh-token', async ({ body }) => {
      const at = now();
      const tokenHash = hashToken(body.refreshToken);
      const outcome = await db.transaction(async (tx) => {
        const rows = await tx
          .select()
          .from(refreshTokens)
          .where(eq(refreshTokens.tokenHash, tokenHash))
          .limit(1)
          .for('update');
        const existing = rows[0];
        if (existing === undefined) return null;
        if (existing.revokedAt !== null) return null;
        if (existing.rotatedAt === null) {
          if (existing.expiresAt.getTime() <= at.getTime()) return null;
          await tx
            .update(refreshTokens)
            .set({ rotatedAt: at })
            .where(eq(refreshTokens.id, existing.id));
        } else {
          const withinGrace =
            at.getTime() - existing.rotatedAt.getTime() <= config.tokens.reuseGraceSeconds * 1000;
          if (!withinGrace) {
            await tx
              .update(refreshTokens)
              .set({ revokedAt: at })
              .where(
                and(eq(refreshTokens.familyId, existing.familyId), isNull(refreshTokens.revokedAt)),
              );
            return null;
          }
        }
        const nextToken = generateOpaqueToken();
        await tx.insert(refreshTokens).values({
          id: uuidv7(at.getTime()),
          userId: existing.userId,
          familyId: existing.familyId,
          tokenHash: hashToken(nextToken),
          expiresAt: new Date(at.getTime() + config.tokens.refreshTtlDays * DAY_MS),
          createdAt: at,
        });
        return { userId: existing.userId, familyId: existing.familyId, refreshToken: nextToken };
      });

      if (outcome === null) {
        throw new ApiError('unauthorized', 'Your session has ended. Sign in again.');
      }
      const accessToken = await issueAccessToken(outcome.userId, {
        secret: config.jwtSecret,
        ttlSeconds: config.tokens.accessTtlSeconds,
        now: at,
      });
      return {
        status: 200,
        body: { accessToken, refreshToken: outcome.refreshToken },
      };
    }),
  );

  app.post(
    '/v1/auth/logout',
    defineRoute<undefined, undefined, LogoutBody>('logout', async ({ body }) => {
      const at = now();
      const rows = await db
        .select()
        .from(refreshTokens)
        .where(eq(refreshTokens.tokenHash, hashToken(body.refreshToken)))
        .limit(1);
      const existing = rows[0];
      if (existing === undefined) {
        throw new ApiError('unauthorized', 'That session is not recognised.');
      }
      await db
        .update(refreshTokens)
        .set({ revokedAt: at })
        .where(and(eq(refreshTokens.familyId, existing.familyId), isNull(refreshTokens.revokedAt)));
      return { status: 200, body: { ok: true } };
    }),
  );
}
