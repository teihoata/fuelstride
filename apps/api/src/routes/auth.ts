import {
  LogoutBodySchema,
  RefreshTokenBodySchema,
  RequestOtpBodySchema,
  VerifyOtpBodySchema,
} from '@fuelstride/core';
import { and, desc, eq, isNull } from 'drizzle-orm';
import type { Hono } from 'hono';
import type { z } from 'zod';

import { isEmailAllowed, normalizeEmail } from '../auth/allowList.js';
import { startSession } from '../auth/session.js';
import { issueAccessToken } from '../auth/tokens.js';
import {
  generateOpaqueToken,
  generateOtpCode,
  hashOtpCode,
  hashToken,
  otpCodeMatches,
  uuidv7,
} from '../crypto.js';
import { createAccount } from '../data/accounts.js';
import { otpCodes, refreshTokens, users } from '../db/schema.js';
import type { EmailSender } from '../email.js';
import { ApiError, errorName } from '../errors.js';
import type { AppEnv } from '../http/app-env.js';
import type { AppDeps } from '../http/deps.js';
import { defineRoute } from '../http/route.js';
import { toUser } from './mappers.js';

export type RequestOtpBody = z.infer<typeof RequestOtpBodySchema>;
export type VerifyOtpBody = z.infer<typeof VerifyOtpBodySchema>;
export type RefreshTokenBody = z.infer<typeof RefreshTokenBodySchema>;
export type LogoutBody = z.infer<typeof LogoutBodySchema>;

const DAY_MS = 24 * 60 * 60 * 1000;

type VerifyOutcome = { kind: 'invalid' } | { kind: 'ok'; user: typeof users.$inferSelect };

export function registerAuthRoutes(app: Hono<AppEnv>, deps: AppDeps): void {
  const { config, db, now, logger } = deps;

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
      // Answer as usual and send nothing, so the response does not say who is on the list.
      if (!isEmailAllowed(config.allowedEmails, email)) {
        return { status: 202, body: { ok: true } };
      }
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
      const invalid = () => new ApiError('unauthorized', 'That code is not valid or has expired.');
      if (!isEmailAllowed(config.allowedEmails, email)) throw invalid();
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
        const user = existing[0] ?? (await createAccount(tx, { email, at }));
        return { kind: 'ok', user };
      });

      if (outcome.kind !== 'ok') throw invalid();

      const tokens = await startSession(db, config, outcome.user.id, at);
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
        // An address taken off the allowed list ends that person's sessions.
        const owners = await tx
          .select({ email: users.email })
          .from(users)
          .where(eq(users.id, existing.userId))
          .limit(1);
        const owner = owners[0];
        if (owner === undefined || !isEmailAllowed(config.allowedEmails, owner.email)) {
          await tx
            .update(refreshTokens)
            .set({ revokedAt: at })
            .where(
              and(eq(refreshTokens.familyId, existing.familyId), isNull(refreshTokens.revokedAt)),
            );
          return null;
        }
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
