import {
  createPkcePair,
  generateState,
  generateWhoopState,
  isConnectorError,
  type ProviderId,
} from '@fuelstride/connectors';
import {
  ConnectionCallbackQuerySchema,
  ConnectionListQuerySchema,
  ProviderParamsSchema,
  SOURCE_IDS,
  SourceIdSchema,
  policyFor,
  type ConnectionStatus,
  type ErrorCode,
  type SourceId,
} from '@fuelstride/core';
import type { Context, Hono, MiddlewareHandler } from 'hono';
import type { z } from 'zod';

import type { ConnectionRow } from '../db/schema.js';
import { ApiError, errorName } from '../errors.js';
import type { AppEnv } from '../http/app-env.js';
import type { AppDeps } from '../http/deps.js';
import {
  checkResponse,
  defineRoute,
  parseParams,
  parseQuery,
  routeDefinition,
} from '../http/route.js';
import { sessionUser } from '../http/session.js';
import { enqueueJob } from '../jobs/runner.js';
import { SYNC_CONNECTION_JOB } from '../jobs/sync/index.js';
import { policyNoteFor, providerIdFor } from '../jobs/sync/providers.js';
import {
  consumeOAuthState,
  createOAuthState,
  deleteConnectionAndData,
  getConnectionForUser,
  listConnectionsForUser,
  loadConnectionTokens,
  saveConnection,
} from '../jobs/sync/store.js';

export type ProviderParams = z.infer<typeof ProviderParamsSchema>;
export type ConnectionListQuery = z.infer<typeof ConnectionListQuerySchema>;
export type ConnectionCallbackQuery = z.infer<typeof ConnectionCallbackQuerySchema>;

const DEFAULT_PAGE_SIZE = 50;

export function callbackRedirectUrl(provider: string, status: 'connected' | 'error'): string {
  const query = new URLSearchParams({ provider, status });
  return `fuelstride://connections/callback?${query.toString()}`;
}

/** `publicUrl` wins: behind a TLS-terminating proxy the request's own origin says `http://`. */
function requestCallbackUrl(
  c: Context<AppEnv>,
  provider: ProviderId,
  publicUrl: string | null,
): string {
  const origin = publicUrl ?? new URL(c.req.url).origin;
  return `${origin}/v1/connections/${provider}/callback`;
}

function wantsBrowserRedirect(c: Context<AppEnv>): boolean {
  return (c.req.header('accept') ?? '').toLowerCase().includes('text/html');
}

function requireProviderId(source: SourceId): ProviderId {
  const provider = providerIdFor(source);
  if (provider === null) {
    throw new ApiError('validation_error', 'This source cannot be connected.', [
      {
        source: 'params',
        path: 'provider',
        code: 'invalid_value',
        message: 'Not a cloud provider',
      },
    ]);
  }
  return provider;
}

function toConnection(source: SourceId, row: ConnectionRow | undefined, available: boolean) {
  const policy = policyFor(source);
  const status: ConnectionStatus = row?.status ?? 'disconnected';
  const connection: {
    provider: SourceId;
    status: ConnectionStatus;
    available: boolean;
    attribution: string | null;
    policyNote: string | null;
    connectedAt?: string;
    lastSyncedAt?: string;
  } = {
    provider: source,
    status,
    available,
    attribution: policy.attribution,
    policyNote: policyNoteFor(source),
  };
  if (row !== undefined) {
    connection.connectedAt = row.connectedAt.toISOString();
    if (row.lastSyncedAt !== null) connection.lastSyncedAt = row.lastSyncedAt.toISOString();
  }
  return connection;
}

function failCallback(
  c: Context<AppEnv>,
  provider: SourceId,
  browser: boolean,
  code: ErrorCode,
  message: string,
): Response {
  if (browser) return c.redirect(callbackRedirectUrl(provider, 'error'), 302);
  throw new ApiError(code, message);
}

export function registerConnectionRoutes(
  app: Hono<AppEnv>,
  deps: AppDeps,
  guard: MiddlewareHandler<AppEnv>,
): void {
  const { db, now, config, logger, adapters } = deps;
  const key = config.tokenEncryptionKey;

  app.get(
    '/v1/connections',
    guard,
    defineRoute<undefined, ConnectionListQuery>('list-connections', async ({ c, query }) => {
      const user = sessionUser(c);
      if (query.cursor !== undefined && !SourceIdSchema.safeParse(query.cursor).success) {
        throw new ApiError('validation_error', 'Invalid request', [
          {
            source: 'query',
            path: 'cursor',
            code: 'invalid_value',
            message: 'Cursor must be a source id',
          },
        ]);
      }
      const rows = await listConnectionsForUser(db, user.id);
      const byProvider = new Map<string, ConnectionRow>();
      for (const row of rows) byProvider.set(row.provider, row);
      const limit = query.limit ?? DEFAULT_PAGE_SIZE;
      const startIndex =
        query.cursor === undefined
          ? 0
          : SOURCE_IDS.findIndex((source) => source === query.cursor) + 1;
      const all = SOURCE_IDS.slice(startIndex).map((source) => {
        const provider = providerIdFor(source);
        const available = provider === null ? true : adapters.has(provider);
        return toConnection(source, byProvider.get(source), available);
      });
      const items = all.slice(0, limit);
      const last = items[items.length - 1];
      const nextCursor = all.length > limit && last !== undefined ? last.provider : null;
      return { status: 200, body: { items, nextCursor } };
    }),
  );

  app.post(
    '/v1/connections/:provider/start',
    guard,
    defineRoute<ProviderParams>('start-connection', async ({ c, params }) => {
      const user = sessionUser(c);
      const provider = requireProviderId(params.provider);
      const adapter = adapters.get(provider);
      if (adapter === null) {
        throw new ApiError(
          'feature_unavailable',
          'This provider is not configured on this server.',
        );
      }
      const state = provider === 'whoop' ? generateWhoopState() : generateState();
      const pkce = createPkcePair();
      const authorizationUrl = adapter.authorizeUrl({
        state,
        codeChallenge: pkce.codeChallenge,
        redirectUri: requestCallbackUrl(c, provider, config.publicUrl),
      });
      await createOAuthState(db, {
        userId: user.id,
        provider,
        state,
        codeVerifier: pkce.codeVerifier,
        key,
        now: now(),
      });
      return { status: 200, body: { authorizationUrl, state } };
    }),
  );

  app.get('/v1/connections/:provider/callback', async (c) => {
    const route = routeDefinition('connection-callback');
    const paramsSchema = route.request.params;
    const querySchema = route.request.query;
    if (paramsSchema === undefined || querySchema === undefined) {
      throw new Error('connection-callback route is missing its request schemas');
    }
    const browser = wantsBrowserRedirect(c);
    const params = parseParams(paramsSchema, c.req.param()) as ProviderParams;
    let query: ConnectionCallbackQuery;
    try {
      query = parseQuery(querySchema, new URL(c.req.url)) as ConnectionCallbackQuery;
    } catch (error) {
      if (browser && error instanceof ApiError) {
        return failCallback(c, params.provider, true, error.code, error.message);
      }
      throw error;
    }
    const provider = providerIdFor(params.provider);
    if (provider === null) {
      return failCallback(
        c,
        params.provider,
        browser,
        'validation_error',
        'This source cannot be connected.',
      );
    }
    const adapter = adapters.get(provider);
    if (adapter === null) {
      return failCallback(
        c,
        provider,
        browser,
        'feature_unavailable',
        'This provider is not configured on this server.',
      );
    }
    const at = now();
    if (query.error !== undefined) {
      await consumeOAuthState(db, query.state, provider, key, at);
      return failCallback(
        c,
        provider,
        browser,
        'validation_error',
        'The provider did not authorise the connection.',
      );
    }
    if (query.code === undefined) {
      return failCallback(
        c,
        provider,
        browser,
        'validation_error',
        'The authorization code is missing.',
      );
    }
    const consumed = await consumeOAuthState(db, query.state, provider, key, at);
    if (consumed === null) {
      return failCallback(
        c,
        provider,
        browser,
        'validation_error',
        'The authorization link is invalid or has expired.',
      );
    }
    try {
      const tokens = await adapter.exchangeCode({
        code: query.code,
        codeVerifier: consumed.codeVerifier,
        redirectUri: requestCallbackUrl(c, provider, config.publicUrl),
      });
      const row = await saveConnection(db, {
        userId: consumed.userId,
        provider,
        tokens,
        key,
        now: at,
      });
      await enqueueJob(
        db,
        { kind: SYNC_CONNECTION_JOB, payload: { connectionId: row.id }, userId: consumed.userId },
        at,
      );
      if (browser) {
        return c.redirect(callbackRedirectUrl(provider, 'connected'), 302);
      }
      const body = toConnection(provider, row, true);
      const checked = checkResponse(route, { status: 200, body });
      return c.json(checked.body as object, checked.status as 200);
    } catch (error) {
      if (isConnectorError(error)) {
        logger.warn(
          { provider, errorName: errorName(error), connectorCode: error.code },
          'provider connection callback failed',
        );
        return failCallback(
          c,
          provider,
          browser,
          'upstream_error',
          'The provider connection could not be completed.',
        );
      }
      throw error;
    }
  });

  app.delete(
    '/v1/connections/:provider',
    guard,
    defineRoute<ProviderParams>('delete-connection', async ({ c, params }) => {
      const user = sessionUser(c);
      const provider = providerIdFor(params.provider);
      if (provider === null) throw new ApiError('not_found', 'Connection not found.');
      const row = await getConnectionForUser(db, user.id, provider);
      if (row === null) throw new ApiError('not_found', 'Connection not found.');
      const adapter = adapters.get(provider);
      if (adapter !== null) {
        try {
          const tokens = loadConnectionTokens(row, key);
          await adapter.revoke({ ...tokens, userId: user.id });
        } catch (error) {
          if (
            isConnectorError(error) &&
            (error.code === 'rate_limited' ||
              error.code === 'provider_down' ||
              error.code === 'invalid_response')
          ) {
            throw new ApiError(
              'upstream_error',
              'The provider could not be reached to revoke the connection. Try again.',
            );
          }
          if (error instanceof Error && !isConnectorError(error)) {
            logger.warn(
              { provider, errorName: errorName(error) },
              'provider revocation failed; deleting local data',
            );
          } else if (
            isConnectorError(error) &&
            error.code !== 'auth_expired' &&
            error.code !== 'provider_rejected'
          ) {
            logger.warn(
              { provider, errorName: errorName(error), connectorCode: error.code },
              'provider rejected revocation; deleting local data',
            );
          }
        }
      }
      await deleteConnectionAndData(db, user.id, provider);
      return { status: 204 };
    }),
  );
}
