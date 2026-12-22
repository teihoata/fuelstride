import { createHash, timingSafeEqual } from 'node:crypto';

import {
  CompleteGoogleSignInBodySchema,
  StartGoogleSignInBodySchema,
  type SignInMethods,
} from '@fuelstride/core';
import { eq } from 'drizzle-orm';
import type { Hono } from 'hono';
import type { z } from 'zod';

import { isEmailAllowed, normalizeEmail } from '../auth/allowList.js';
import { createGoogleClient, GoogleSignInError, type GoogleIdentity } from '../auth/google.js';
import {
  attachOneTimeCode,
  consumeOneTimeCode,
  consumeState,
  createAttempt,
  deleteExpiredAttempts,
} from '../auth/googleAttempts.js';
import { startSession } from '../auth/session.js';
import { generateOpaqueToken } from '../crypto.js';
import { createAccount } from '../data/accounts.js';
import { users, type UserRow } from '../db/schema.js';
import { ApiError, errorName } from '../errors.js';
import type { AppEnv } from '../http/app-env.js';
import type { AppDeps } from '../http/deps.js';
import { defineRoute } from '../http/route.js';
import { toUser } from './mappers.js';

export type StartGoogleSignInBody = z.infer<typeof StartGoogleSignInBodySchema>;
export type CompleteGoogleSignInBody = z.infer<typeof CompleteGoogleSignInBodySchema>;

export const GOOGLE_CALLBACK_PATH = '/v1/auth/google/callback';

export type CallbackError = 'cancelled' | 'not_allowed' | 'expired' | 'failed';

export function appCallbackUrl(
  result: { code: string } | { error: CallbackError },
  state?: string,
) {
  const query = new URLSearchParams(result);
  if (state !== undefined) query.set('state', state);
  return `fuelstride://auth/callback?${query.toString()}`;
}

function pkceChallenge(codeVerifier: string): string {
  return createHash('sha256').update(codeVerifier).digest('base64url');
}

function sameText(a: string, b: string): boolean {
  const left = Buffer.from(a);
  const right = Buffer.from(b);
  return left.length === right.length && timingSafeEqual(left, right);
}

export function registerGoogleSignInRoutes(app: Hono<AppEnv>, deps: AppDeps): void {
  const { config, db, now, logger } = deps;
  const google =
    config.googleSignIn === null ? null : createGoogleClient(config.googleSignIn, deps.googleFetch);

  function requireGoogle() {
    if (google === null) {
      throw new ApiError('feature_unavailable', 'Google sign-in is not configured.');
    }
    return google;
  }

  /**
   * The account for a verified Google identity: by Google's id first, then by email (which links
   * it), else a new one. Returns null when this person may not sign in.
   */
  async function findOrCreateUser(identity: GoogleIdentity, at: Date): Promise<UserRow | null> {
    const email = normalizeEmail(identity.email);
    const allowed = (address: string) => isEmailAllowed(config.allowedEmails, address);
    const attempt = () =>
      db.transaction(async (tx) => {
        const bySub = await tx
          .select()
          .from(users)
          .where(eq(users.googleSub, identity.sub))
          .limit(1);
        const linked = bySub[0];
        // Session checks use the stored address, so that is the one that has to be on the list.
        if (linked !== undefined) return allowed(linked.email) ? linked : null;
        if (!allowed(email)) return null;
        const byEmail = await tx.select().from(users).where(eq(users.email, email)).for('update');
        const existing = byEmail[0];
        if (existing === undefined) {
          return createAccount(tx, { email, googleSub: identity.sub, at });
        }
        // Linked already, perhaps by a sign-in that finished while this one waited for the row.
        if (existing.googleSub !== null)
          return existing.googleSub === identity.sub ? existing : null;
        await tx.update(users).set({ googleSub: identity.sub }).where(eq(users.id, existing.id));
        return { ...existing, googleSub: identity.sub };
      });
    // Two first sign-ins at once: the one that loses the insert finds the account the next time.
    return attempt().catch(attempt);
  }

  app.get(
    '/v1/auth/methods',
    defineRoute('get-sign-in-methods', () => {
      const methods: SignInMethods = {
        google: google !== null,
        emailCode: config.email !== null && deps.emailSender !== null,
      };
      return { status: 200, body: methods };
    }),
  );

  app.post(
    '/v1/auth/google/start',
    defineRoute<undefined, undefined, StartGoogleSignInBody>(
      'start-google-sign-in',
      async ({ body }) => {
        const client = requireGoogle();
        const at = now();
        const state = generateOpaqueToken();
        const nonce = generateOpaqueToken();
        const codeVerifier = generateOpaqueToken();
        await deleteExpiredAttempts(db, at);
        await createAttempt(db, {
          state,
          nonce,
          codeVerifier,
          codeChallenge: body.codeChallenge,
          key: config.tokenEncryptionKey,
          now: at,
        });
        const authorizationUrl = client.authorizationUrl({
          state,
          nonce,
          codeChallenge: pkceChallenge(codeVerifier),
        });
        return { status: 200, body: { authorizationUrl, state } };
      },
    ),
  );

  // Not in the contract's route table: the browser calls it, and it only ever redirects to the app.
  app.get(GOOGLE_CALLBACK_PATH, async (c) => {
    c.header('Cache-Control', 'no-store');
    const fail = (error: CallbackError, state?: string) =>
      c.redirect(appCallbackUrl({ error }, state), 302);
    const state = c.req.query('state');
    if (google === null || state === undefined) return fail('failed');

    let recognised: string | undefined;
    try {
      const attempt = await consumeState(db, state, config.tokenEncryptionKey, now());
      if (attempt.kind === 'unknown') return fail('failed');
      recognised = state;
      if (attempt.kind === 'spent') return fail('expired', state);

      const providerError = c.req.query('error');
      if (providerError !== undefined) {
        return fail(providerError === 'access_denied' ? 'cancelled' : 'failed', state);
      }
      const code = c.req.query('code');
      if (code === undefined) return fail('failed', state);

      const identity = await google.identify({
        code,
        codeVerifier: attempt.codeVerifier,
        nonce: attempt.nonce,
        now: now(),
      });
      if (!identity.emailVerified) return fail('not_allowed', state);
      const user = await findOrCreateUser(identity, now());
      if (user === null) {
        c.get('logger').warn('Google sign-in refused: the account may not sign in');
        return fail('not_allowed', state);
      }
      const oneTimeCode = generateOpaqueToken();
      await attachOneTimeCode(db, {
        attemptId: attempt.id,
        code: oneTimeCode,
        userId: user.id,
        now: now(),
      });
      return c.redirect(appCallbackUrl({ code: oneTimeCode }, state), 302);
    } catch (error) {
      logger.warn(
        {
          requestId: c.get('requestId'),
          errorName: errorName(error),
          ...(error instanceof GoogleSignInError ? { reason: error.reason } : {}),
        },
        'Google sign-in failed',
      );
      return fail('failed', recognised);
    }
  });

  app.post(
    '/v1/auth/google/complete',
    defineRoute<undefined, undefined, CompleteGoogleSignInBody>(
      'complete-google-sign-in',
      async ({ body }) => {
        requireGoogle();
        const at = now();
        const refused = () =>
          new ApiError('unauthorized', 'That sign-in is not valid or has expired. Try again.');
        const attempt = await consumeOneTimeCode(db, body.code, at);
        if (attempt === null) throw refused();
        if (!sameText(pkceChallenge(body.codeVerifier), attempt.codeChallenge)) throw refused();
        const rows = await db.select().from(users).where(eq(users.id, attempt.userId)).limit(1);
        const user = rows[0];
        if (user === undefined || !isEmailAllowed(config.allowedEmails, user.email)) {
          throw refused();
        }
        const tokens = await startSession(db, config, user.id, at);
        return { status: 200, body: { ...tokens, user: toUser(user) } };
      },
    ),
  );
}
