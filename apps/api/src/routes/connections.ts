import {
  createPkcePair,
  generateState,
  generateWhoopState,
  isConnectorError,
  type OAuthTokens,
  type ProviderAdapter,
  type ProviderId,
} from '@fuelstride/connectors';
import {
  ConnectionCallbackQuerySchema,
  ConnectionKeyBodySchema,
  ConnectionListQuerySchema,
  ProviderParamsSchema,
  SOURCE_IDS,
  SourceIdSchema,
  policyFor,
  type ConnectMethod,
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
import {
  policyNoteFor,
  providerIdFor,
  type ProviderAdapterRegistry,
} from '../jobs/sync/providers.js';
import { enqueueDueSyncs } from '../jobs/sync/schedule.js';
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
export type ConnectionKeyBody = z.infer<typeof ConnectionKeyBodySchema>;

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

function toConnection(
  source: SourceId,
  row: ConnectionRow | undefined,
  adapters: ProviderAdapterRegistry,
) {
  const provider = providerIdFor(source);
  const adapter = provider === null ? null : adapters.get(provider);
  const available = provider === null || adapter !== null;
  let connectMethod: ConnectMethod = 'none';
  if (provider !== null) {
    connectMethod = adapter?.connectWithKey === undefined ? 'oauth' : 'api_key';
  }
  const policy = policyFor(source);
  const status: ConnectionStatus = row?.status ?? 'disconnected';
  const connection: {
    provider: SourceId;
    status: ConnectionStatus;
    available: boolean;
    connectMethod: ConnectMethod;
    attribution: string | null;
    policyNote: string | null;
    connectedAt?: string;
    lastSyncedAt?: string;
  } = {
    provider: source,
    status,
    available,
    connectMethod,
    attribution: policy.attribution,
    policyNote: policyNoteFor(source, adapter),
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
      const all = SOURCE_IDS.slice(startIndex).map((source) =>
        toConnection(source, byProvider.get(source), adapters),
      );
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
      if (adapter === null || adapter.connectWithKey !== undefined) {
        throw new ApiError(
          'feature_unavailable',
          adapter === null
            ? 'This provider is not configured on this server.'
            : 'This provider connects with your own key, not by signing in.',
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
    if (adapter === null || adapter.connectWithKey !== undefined) {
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
      const body = toConnection(provider, row, adapters);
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

  app.put(
    '/v1/connections/:provider/key',
    guard,
    defineRoute<ProviderParams, undefined, ConnectionKeyBody>(
      'set-connection-key',
      async ({ c, params, body }) => {
        const user = sessionUser(c);
        const provider = providerIdFor(params.provider);
        const adapter: ProviderAdapter | null = provider === null ? null : adapters.get(provider);
        if (provider === null || adapter?.connectWithKey === undefined) {
          throw new ApiError(
            'feature_unavailable',
            'This source cannot be connected with a key on this server.',
          );
        }
        let tokens: OAuthTokens;
        try {
          tokens = await adapter.connectWithKey(body.apiKey);
        } catch (error) {
          if (!isConnectorError(error)) throw error;
          logger.warn({ provider, connectorCode: error.code }, 'provider key check failed');
          if (error.code === 'auth_expired') {
            throw new ApiError(
              'validation_error',
              `${adapter.displayName} did not accept that key. Check it has not expired, or make a new one.`,
              [
                {
                  source: 'body',
                  path: 'apiKey',
                  code: 'invalid_value',
                  message: 'Key not accepted',
                },
              ],
            );
          }
          throw new ApiError(
            'upstream_error',
            `${adapter.displayName} could not check the key just now. Try again later.`,
          );
        }
        const at = now();
        const row = await saveConnection(db, {
          userId: user.id,
          provider,
          tokens,
          key,
          now: at,
          keepCursor: true,
        });
        await enqueueDueSyncs(db, [provider], at);
        return { status: 200, body: toConnection(provider, row, adapters) };
      },
    ),
  );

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
