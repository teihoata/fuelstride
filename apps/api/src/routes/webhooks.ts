import { isConnectorError, type WebhookRequest } from '@fuelstride/connectors';
import { ProviderParamsSchema } from '@fuelstride/core';
import type { Hono } from 'hono';
import type { z } from 'zod';

import { ApiError } from '../errors.js';
import type { AppEnv } from '../http/app-env.js';
import type { AppDeps } from '../http/deps.js';
import { checkResponse, parseParams, routeDefinition } from '../http/route.js';
import { enqueueJob } from '../jobs/runner.js';
import { SYNC_CONNECTION_JOB } from '../jobs/sync/index.js';
import { providerIdFor } from '../jobs/sync/providers.js';
import { findConnectionsForWebhook } from '../jobs/sync/store.js';

export type ProviderParams = z.infer<typeof ProviderParamsSchema>;

function parseWebhookBody(rawBody: string): Record<string, unknown> {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawBody) as unknown;
  } catch {
    throw new ApiError('validation_error', 'Request body must be valid JSON', [
      { source: 'body', path: '(root)', code: 'invalid_json', message: 'Body is not valid JSON' },
    ]);
  }
  if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
    throw new ApiError('validation_error', 'Request body must be a JSON object', [
      {
        source: 'body',
        path: '(root)',
        code: 'invalid_type',
        message: 'Body must be a JSON object',
      },
    ]);
  }
  return parsed as Record<string, unknown>;
}

export function registerWebhookRoutes(app: Hono<AppEnv>, deps: AppDeps): void {
  const { db, now, adapters, logger } = deps;

  app.post('/v1/webhooks/:provider', async (c) => {
    const route = routeDefinition('provider-webhook');
    const params = parseParams(ProviderParamsSchema, c.req.param()) as ProviderParams;
    const provider = providerIdFor(params.provider);
    if (provider === null) {
      throw new ApiError('validation_error', 'This source does not deliver webhooks.', [
        {
          source: 'params',
          path: 'provider',
          code: 'invalid_value',
          message: 'Not a cloud provider',
        },
      ]);
    }
    const adapter = adapters.get(provider);
    if (adapter === null) {
      throw new ApiError('feature_unavailable', 'This provider is not configured on this server.');
    }
    if (adapter.verifyWebhook === undefined || adapter.parseWebhook === undefined) {
      throw new ApiError('feature_unavailable', 'This provider does not support webhooks.');
    }
    const rawBody = await c.req.text();
    const query: Record<string, string | undefined> = {};
    for (const [key, value] of new URL(c.req.url).searchParams) {
      query[key] = value;
    }
    const request: WebhookRequest = {
      method: c.req.method,
      headers: c.req.raw.headers,
      rawBody,
      query,
    };
    let verified: boolean;
    try {
      verified = adapter.verifyWebhook(request);
    } catch {
      verified = false;
    }
    if (!verified) {
      throw new ApiError('unauthorized', 'Invalid webhook signature.');
    }
    parseWebhookBody(rawBody);
    let event;
    try {
      event = adapter.parseWebhook(request);
    } catch (error) {
      if (isConnectorError(error) && error.code === 'invalid_webhook') {
        throw new ApiError('unauthorized', 'Invalid webhook signature.');
      }
      throw error;
    }
    if (event.kind === 'data_change') {
      if (event.providerUserId === undefined) {
        logger.warn(
          { provider },
          'verified webhook omitted the provider user id; no sync was enqueued',
        );
      } else {
        const connections = await findConnectionsForWebhook(db, provider, event.providerUserId);
        const at = now();
        for (const connection of connections) {
          await enqueueJob(
            db,
            {
              kind: SYNC_CONNECTION_JOB,
              payload: { connectionId: connection.id },
              userId: connection.userId,
            },
            at,
          );
        }
      }
    }
    const checked = checkResponse(route, { status: 200, body: { ok: true } });
    return c.json(checked.body as object, checked.status as 200);
  });
}
