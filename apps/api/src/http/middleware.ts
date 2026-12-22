import { eq } from 'drizzle-orm';
import type { Context, MiddlewareHandler } from 'hono';
import { bodyLimit } from 'hono/body-limit';
import type { Logger } from 'pino';

import { isEmailAllowed } from '../auth/allowList.js';
import { verifyAccessToken } from '../auth/tokens.js';
import type { Config, RateLimits } from '../config.js';
import { uuidv7 } from '../crypto.js';
import type { Database } from '../db/client.js';
import { users } from '../db/schema.js';
import { ApiError, errorResponseBody } from '../errors.js';
import type { AppEnv } from './app-env.js';
import { FixedWindowRateLimiter, type RateLimitDecision } from './rateLimit.js';

const REQUEST_ID_PATTERN = /^[A-Za-z0-9._-]{1,128}$/;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function clientIp(c: Context<AppEnv>, trustProxy: boolean): string {
  if (trustProxy) {
    const forwarded = c.req.header('x-forwarded-for');
    if (forwarded !== undefined) {
      const first = forwarded.split(',')[0]?.trim();
      if (first !== undefined && first.length > 0) return first;
    }
  }
  const env: unknown = c.env;
  if (isRecord(env)) {
    const incoming = env.incoming;
    if (isRecord(incoming)) {
      const socket = incoming.socket;
      if (isRecord(socket) && typeof socket.remoteAddress === 'string') return socket.remoteAddress;
    }
  }
  return 'unknown';
}

export function requestContext(logger: Logger, now: () => Date): MiddlewareHandler<AppEnv> {
  return async (c, next) => {
    const incoming = c.req.header('x-request-id');
    const requestId =
      incoming !== undefined && REQUEST_ID_PATTERN.test(incoming)
        ? incoming
        : uuidv7(now().getTime());
    c.set('requestId', requestId);
    c.set('logger', logger.child({ requestId }));
    c.header('x-request-id', requestId);
    await next();
  };
}

export function requestLogger(now: () => Date): MiddlewareHandler<AppEnv> {
  return async (c, next) => {
    const startedAt = now().getTime();
    await next();
    c.get('logger').info(
      {
        requestId: c.get('requestId'),
        method: c.req.method,
        path: c.req.path,
        status: c.res.status,
        durationMs: Math.max(0, now().getTime() - startedAt),
      },
      'request completed',
    );
  };
}

export function securityHeaders(): MiddlewareHandler<AppEnv> {
  return async (c, next) => {
    c.header('X-Content-Type-Options', 'nosniff');
    c.header('X-Frame-Options', 'DENY');
    c.header('Referrer-Policy', 'no-referrer');
    c.header('Content-Security-Policy', "default-src 'none'; frame-ancestors 'none'");
    c.header('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
    c.header('Cross-Origin-Resource-Policy', 'same-origin');
    c.header('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
    await next();
  };
}

export function strictCors(allowedOrigins: readonly string[]): MiddlewareHandler<AppEnv> {
  return async (c, next) => {
    const origin = c.req.header('origin');
    if (origin !== undefined) {
      if (!allowedOrigins.includes(origin)) {
        return c.json(errorResponseBody('forbidden', 'Origin not allowed'), 403);
      }
      c.header('Access-Control-Allow-Origin', origin);
      c.header('Vary', 'Origin');
      if (c.req.method === 'OPTIONS') {
        c.header('Access-Control-Allow-Methods', 'GET,POST,PATCH,PUT,DELETE,OPTIONS');
        c.header('Access-Control-Allow-Headers', 'Authorization,Content-Type,X-Request-Id');
        c.header('Access-Control-Max-Age', '600');
        return c.body(null, 204);
      }
    }
    await next();
  };
}

/** Base64 receipt JSON needs room above the 8 MB decoded image limit. */
const RECEIPT_BODY_LIMIT_BYTES = 12 * 1024 * 1024;

export function requestBodyLimit(maxSize: number): MiddlewareHandler<AppEnv> {
  const standard = bodyLimit({
    maxSize,
    onError: (c) =>
      c.json(errorResponseBody('payload_too_large', 'Request body is too large'), 413),
  });
  const receipts = bodyLimit({
    maxSize: Math.max(maxSize, RECEIPT_BODY_LIMIT_BYTES),
    onError: (c) =>
      c.json(errorResponseBody('payload_too_large', 'Request body is too large'), 413),
  });
  return (c, next) =>
    c.req.method === 'POST' && c.req.path === '/v1/receipts'
      ? receipts(c, next)
      : standard(c, next);
}

function applyRateLimitHeaders(c: Context<AppEnv>, decision: RateLimitDecision): void {
  c.header('RateLimit-Limit', String(decision.limit));
  c.header('RateLimit-Remaining', String(decision.remaining));
  c.header('RateLimit-Reset', String(decision.retryAfterSeconds));
}

export function enforceRateLimit(
  c: Context<AppEnv>,
  limiter: FixedWindowRateLimiter,
  key: string,
  windowMs: number,
  limit: number,
): void {
  const decision = limiter.hit(key, windowMs, limit);
  applyRateLimitHeaders(c, decision);
  if (!decision.allowed) {
    c.header('Retry-After', String(decision.retryAfterSeconds));
    throw new ApiError('rate_limited', 'Too many requests. Try again shortly.');
  }
}

export interface MiddlewareOptions {
  config: Config;
  db: Database;
  logger: Logger;
  now: () => Date;
  rateLimits: RateLimits;
  limiter: FixedWindowRateLimiter;
  trustProxy: boolean;
}

export function ipRateLimit(options: MiddlewareOptions): MiddlewareHandler<AppEnv> {
  return async (c, next) => {
    const ip = clientIp(c, options.trustProxy);
    enforceRateLimit(
      c,
      options.limiter,
      `ip:${ip}`,
      options.rateLimits.windowMs,
      options.rateLimits.ipMax,
    );
    if (c.req.path.startsWith('/v1/auth/')) {
      enforceRateLimit(
        c,
        options.limiter,
        `auth-ip:${ip}`,
        options.rateLimits.windowMs,
        options.rateLimits.authMax,
      );
    }
    await next();
  };
}

export function requireAuth(options: MiddlewareOptions): MiddlewareHandler<AppEnv> {
  return async (c, next) => {
    const authorization = c.req.header('authorization');
    const match = authorization === undefined ? null : /^Bearer\s+(.+)$/i.exec(authorization);
    const token = match?.[1];
    if (token === undefined) {
      throw new ApiError('unauthorized', 'Sign in to continue.');
    }
    const userId = await verifyAccessToken(token, {
      secret: options.config.jwtSecret,
      now: options.now(),
    });
    if (userId === null) {
      throw new ApiError('unauthorized', 'Sign in to continue.');
    }
    const rows = await options.db
      .select({ id: users.id, email: users.email, createdAt: users.createdAt })
      .from(users)
      .where(eq(users.id, userId))
      .limit(1);
    const user = rows[0];
    if (user === undefined || !isEmailAllowed(options.config.allowedEmails, user.email)) {
      throw new ApiError('unauthorized', 'Sign in to continue.');
    }
    enforceRateLimit(
      c,
      options.limiter,
      `user:${user.id}`,
      options.rateLimits.windowMs,
      options.rateLimits.userMax,
    );
    c.set('user', user);
    await next();
  };
}
