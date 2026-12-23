import { Uuid } from '@fuelstride/core';
import { z } from 'zod';

import { ApiError } from '../../errors.js';
import type { AppDeps } from '../../http/deps.js';
import { createJobHandlers, defineJobHandler, type JobHandlers } from '../runner.js';
import {
  BACKFILL_STEP_MS,
  recordSyncFailure,
  scheduleNextSync,
  SYNC_INTERVAL_MS,
} from './schedule.js';
import { syncConnection, type SyncConnectionResult } from './service.js';
import { getConnectionById } from './store.js';

export const SYNC_CONNECTION_JOB = 'provider_sync';

export const SyncConnectionJobPayloadSchema = z.strictObject({
  connectionId: Uuid,
});

export type SyncConnectionJobPayload = z.infer<typeof SyncConnectionJobPayloadSchema>;

function retryAfterOf(error: unknown): number | undefined {
  if (!(error instanceof ApiError)) return undefined;
  const details = RetryAfterSchema.safeParse(error.details);
  return details.success ? details.data.retryAfterSeconds : undefined;
}

const RetryAfterSchema = z.object({ retryAfterSeconds: z.number() });

export function createSyncJobHandlers(deps: AppDeps): JobHandlers {
  const handler = defineJobHandler(
    SyncConnectionJobPayloadSchema,
    async (payload: SyncConnectionJobPayload, context) => {
      const connection = await getConnectionById(deps.db, payload.connectionId);
      if (connection === null) return { status: 'skipped' };
      if (connection.status === 'needs_reauth') {
        deps.logger.info(
          { provider: connection.provider, connectionId: connection.id },
          'provider sync skipped: connection needs re-authentication',
        );
        return { status: 'needs_reauth' };
      }
      const adapter = deps.adapters.get(connection.provider);
      if (adapter === null) {
        throw new ApiError(
          'feature_unavailable',
          `${connection.provider} is not configured on this server.`,
        );
      }
      // Providers connected with a key are synced on this server's own schedule.
      const scheduled = adapter.connectWithKey !== undefined;
      let result: SyncConnectionResult;
      try {
        result = await syncConnection(deps.db, {
          connectionId: connection.id,
          adapter,
          key: deps.config.tokenEncryptionKey,
          now: context.now,
        });
      } catch (error) {
        if (scheduled) {
          await recordSyncFailure(deps.db, connection.id, context.now, retryAfterOf(error));
        }
        throw error;
      }
      if (scheduled && result.status === 'synced') {
        const wait = result.hasMore ? BACKFILL_STEP_MS : SYNC_INTERVAL_MS;
        await scheduleNextSync(deps.db, connection.id, new Date(context.now.getTime() + wait));
      }
      if (result.status === 'synced') {
        deps.logger.info(
          {
            provider: connection.provider,
            connectionId: connection.id,
            workouts: result.workouts,
            samples: result.samples,
            sleep: result.sleep,
          },
          'provider sync completed',
        );
      } else if (result.status === 'needs_reauth') {
        deps.logger.warn(
          { provider: connection.provider, connectionId: connection.id },
          'provider sync stopped: connection needs re-authentication',
        );
      }
      return result;
    },
  );

  return createJobHandlers({
    [SYNC_CONNECTION_JOB]: handler,
  });
}
