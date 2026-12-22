import { randomBytes } from 'node:crypto';

import {
  AccessTokenCreateBodySchema,
  AccessTokenListQuerySchema,
  AccessTokenParamsSchema,
  AccessTokenSchema,
  Uuid,
  type AccessTokenScope,
} from '@fuelstride/core';
import { and, asc, eq, gt } from 'drizzle-orm';
import type { Hono, MiddlewareHandler } from 'hono';
import type { z } from 'zod';

import { isEmailAllowed, type AllowedEmails } from '../auth/allowList.js';
import { hashToken, uuidv7 } from '../crypto.js';
import type { Database } from '../db/client.js';
import { accessTokens, users, type AccessTokenRow } from '../db/schema.js';
import { ApiError } from '../errors.js';
import type { AppEnv } from '../http/app-env.js';
import type { AppDeps } from '../http/deps.js';
import { defineRoute } from '../http/route.js';
import { sessionUser } from '../http/session.js';

type AccessToken = z.infer<typeof AccessTokenSchema>;

export type AccessTokenListQuery = z.infer<typeof AccessTokenListQuerySchema>;
export type AccessTokenCreateBody = z.infer<typeof AccessTokenCreateBodySchema>;
export type AccessTokenParams = z.infer<typeof AccessTokenParamsSchema>;

export const ACCESS_TOKEN_SECRET_PREFIX = 'fsk_';
const DEFAULT_PAGE_SIZE = 50;

/** Generates a 256-bit opaque personal access token secret shown once at creation. */
export function generateAccessTokenSecret(): string {
  return `${ACCESS_TOKEN_SECRET_PREFIX}${randomBytes(32).toString('base64url')}`;
}

export function toAccessToken(row: AccessTokenRow): AccessToken {
  const token: AccessToken = {
    id: row.id,
    name: row.name,
    scopes: row.scopes,
    createdAt: row.createdAt.toISOString(),
  };
  if (row.lastUsedAt !== null) token.lastUsedAt = row.lastUsedAt.toISOString();
  return token;
}

export interface AccessTokenIdentity {
  id: string;
  userId: string;
  scopes: AccessTokenScope[];
}

/**
 * Resolves a bearer secret to a personal access token and records its last-used time. Returns
 * null for unknown or malformed secrets so callers answer one generic unauthorized error.
 */
export async function authenticateAccessToken(
  db: Database,
  secret: string,
  now: Date,
  allowedEmails: AllowedEmails,
): Promise<AccessTokenIdentity | null> {
  const rows = await db
    .select()
    .from(accessTokens)
    .where(eq(accessTokens.tokenHash, hashToken(secret)))
    .limit(1);
  const row = rows[0];
  if (row === undefined) return null;
  const owners = await db
    .select({ email: users.email })
    .from(users)
    .where(eq(users.id, row.userId))
    .limit(1);
  const owner = owners[0];
  if (owner === undefined || !isEmailAllowed(allowedEmails, owner.email)) return null;
  const updated = await db
    .update(accessTokens)
    .set({ lastUsedAt: now })
    .where(eq(accessTokens.id, row.id))
    .returning();
  const current = updated[0] ?? row;
  return { id: current.id, userId: current.userId, scopes: current.scopes };
}

function invalidCursor(message: string): ApiError {
  return new ApiError('validation_error', 'Invalid request', [
    { source: 'query', path: 'cursor', code: 'invalid_value', message },
  ]);
}

export function registerAccessTokenRoutes(
  app: Hono<AppEnv>,
  deps: AppDeps,
  guard: MiddlewareHandler<AppEnv>,
): void {
  const { db, now } = deps;

  app.get(
    '/v1/access-tokens',
    guard,
    defineRoute<undefined, AccessTokenListQuery>('list-access-tokens', async ({ c, query }) => {
      const user = sessionUser(c);
      if (query.cursor !== undefined && !Uuid.safeParse(query.cursor).success) {
        throw invalidCursor('Cursor must be a valid UUID');
      }
      const limit = query.limit ?? DEFAULT_PAGE_SIZE;
      const filters = [eq(accessTokens.userId, user.id)];
      if (query.cursor !== undefined) filters.push(gt(accessTokens.id, query.cursor));
      const rows = await db
        .select()
        .from(accessTokens)
        .where(and(...filters))
        .orderBy(asc(accessTokens.id))
        .limit(limit + 1);
      const hasMore = rows.length > limit;
      const items = rows.slice(0, limit).map(toAccessToken);
      const last = items[items.length - 1];
      return {
        status: 200,
        body: { items, nextCursor: hasMore && last !== undefined ? last.id : null },
      };
    }),
  );

  app.post(
    '/v1/access-tokens',
    guard,
    defineRoute<undefined, undefined, AccessTokenCreateBody>(
      'create-access-token',
      async ({ c, body }) => {
        const user = sessionUser(c);
        const at = now();
        const secret = generateAccessTokenSecret();
        const scopes = [...new Set(body.scopes)];
        const row: AccessTokenRow = {
          id: uuidv7(at.getTime()),
          userId: user.id,
          name: body.name,
          tokenHash: hashToken(secret),
          scopes,
          createdAt: at,
          lastUsedAt: null,
        };
        await db.insert(accessTokens).values(row);
        return { status: 201, body: { token: toAccessToken(row), secret } };
      },
    ),
  );

  app.delete(
    '/v1/access-tokens/:id',
    guard,
    defineRoute<AccessTokenParams>('delete-access-token', async ({ c, params }) => {
      const user = sessionUser(c);
      const removed = await db
        .delete(accessTokens)
        .where(and(eq(accessTokens.id, params.id), eq(accessTokens.userId, user.id)))
        .returning({ id: accessTokens.id });
      if (removed[0] === undefined) {
        throw new ApiError('not_found', 'Access token not found.');
      }
      return { status: 204 };
    }),
  );
}
