import type { Hono, MiddlewareHandler } from 'hono';
import type { z } from 'zod';

import type { UpdateAiSettingsBodySchema } from '@fuelstride/core';

import type { AppEnv } from '../http/app-env.js';
import type { AppDeps } from '../http/deps.js';
import { defineRoute } from '../http/route.js';
import { sessionUser } from '../http/session.js';

export type UpdateAiSettingsBody = z.infer<typeof UpdateAiSettingsBodySchema>;

export function registerAiSettingsRoutes(
  app: Hono<AppEnv>,
  deps: AppDeps,
  guard: MiddlewareHandler<AppEnv>,
): void {
  const { ai, now } = deps;

  app.get(
    '/v1/settings/ai',
    guard,
    defineRoute('get-ai-settings', async ({ c }) => {
      const user = sessionUser(c);
      return { status: 200, body: await ai.statusForUser(user.id) };
    }),
  );

  app.put(
    '/v1/settings/ai',
    guard,
    defineRoute<undefined, undefined, UpdateAiSettingsBody>(
      'update-ai-settings',
      async ({ c, body }) => {
        const user = sessionUser(c);
        const updated = await ai.updateKey(user.id, body.provider, body.apiKey, now());
        return { status: 200, body: updated };
      },
    ),
  );

  app.delete(
    '/v1/settings/ai',
    guard,
    defineRoute('delete-ai-settings', async ({ c }) => {
      const user = sessionUser(c);
      await ai.removeKey(user.id);
      return { status: 204 };
    }),
  );
}
