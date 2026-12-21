import { Uuid } from '@fuelstride/core';
import { z } from 'zod';

import { ApiError } from '../../errors.js';
import type { AppDeps } from '../../http/deps.js';
import { createJobHandlers, defineJobHandler, type JobHandlers } from '../runner.js';
import { syncConnection } from './service.js';
import { getConnectionById } from './store.js';

export const SYNC_CONNECTION_JOB = 'provider_sync';

export const SyncConnectionJobPayloadSchema = z.strictObject({
  connectionId: Uuid,
});

export type SyncConnectionJobPayload = z.infer<typeof SyncConnectionJobPayloadSchema>;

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
      const result = await syncConnection(deps.db, {
        connectionId: connection.id,
        adapter,
        key: deps.config.tokenEncryptionKey,
        now: context.now,
      });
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
