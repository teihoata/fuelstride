import { UpdateConsentBodySchema, UpdateMeBodySchema } from '@fuelstride/core';
import { eq } from 'drizzle-orm';
import type { Hono, MiddlewareHandler } from 'hono';
import type { z } from 'zod';

import { consents, profiles } from '../db/schema.js';
import type { AppEnv } from '../http/app-env.js';
import type { AppDeps } from '../http/deps.js';
import { defineRoute } from '../http/route.js';
import { sessionUser } from '../http/session.js';
import { toConsent, toProfile, toUser } from './mappers.js';

export type UpdateMeBody = z.infer<typeof UpdateMeBodySchema>;
export type UpdateConsentBody = z.infer<typeof UpdateConsentBodySchema>;

export function registerAccountRoutes(
  app: Hono<AppEnv>,
  deps: AppDeps,
  guard: MiddlewareHandler<AppEnv>,
): void {
  const { db, now } = deps;

  async function loadMe(c: Parameters<typeof sessionUser>[0]) {
    const session = sessionUser(c);
    const profileRows = await db
      .select()
      .from(profiles)
      .where(eq(profiles.userId, session.id))
      .limit(1);
    const profile = profileRows[0];
    if (profile === undefined) throw new Error('Profile is missing for the signed-in user');
    return { user: toUser(session), profile: toProfile(profile) };
  }

  app.get(
    '/v1/me',
    guard,
    defineRoute('get-me', async ({ c }) => ({ status: 200, body: await loadMe(c) })),
  );

  app.patch(
    '/v1/me',
    guard,
    defineRoute<undefined, undefined, UpdateMeBody>('update-me', async ({ c, body }) => {
      const user = sessionUser(c);
      const at = now();
      const updates: Partial<typeof profiles.$inferInsert> = { updatedAt: at };
      if (body.displayName !== undefined) updates.displayName = body.displayName;
      if (body.birthYear !== undefined) updates.birthYear = body.birthYear;
      if (body.sex !== undefined) updates.sex = body.sex;
      if (body.heightCm !== undefined) updates.heightCm = body.heightCm;
      if (body.weightKg !== undefined) updates.weightKg = body.weightKg;
      if (body.timeZone !== undefined) updates.timeZone = body.timeZone;
      if (body.locale !== undefined) updates.locale = body.locale;
      if (body.energyUnit !== undefined) updates.energyUnit = body.energyUnit;
      if (body.dietary !== undefined) updates.dietary = body.dietary;
      if (body.householdSize !== undefined) updates.householdSize = body.householdSize;
      if (body.weeklyGroceryBudgetCents !== undefined) {
        updates.weeklyGroceryBudgetCents = body.weeklyGroceryBudgetCents;
      }
      await db.update(profiles).set(updates).where(eq(profiles.userId, user.id));
      return { status: 200, body: await loadMe(c) };
    }),
  );

  app.get(
    '/v1/me/consent',
    guard,
    defineRoute('get-consent', async ({ c }) => {
      const user = sessionUser(c);
      const rows = await db.select().from(consents).where(eq(consents.userId, user.id)).limit(1);
      const consent = rows[0];
      if (consent === undefined) throw new Error('Consent is missing for the signed-in user');
      return { status: 200, body: toConsent(consent) };
    }),
  );

  app.put(
    '/v1/me/consent',
    guard,
    defineRoute<undefined, undefined, UpdateConsentBody>('update-consent', async ({ c, body }) => {
      const user = sessionUser(c);
      const at = now();
      const aiSources = [...new Set(body.aiSources)];
      await db
        .insert(consents)
        .values({
          userId: user.id,
          aiProcessing: body.aiProcessing,
          aiSources,
          grantedAt: at,
        })
        .onConflictDoUpdate({
          target: consents.userId,
          set: { aiProcessing: body.aiProcessing, aiSources, grantedAt: at },
        });
      return {
        status: 200,
        body: {
          userId: user.id,
          aiProcessing: body.aiProcessing,
          aiSources,
          grantedAt: at.toISOString(),
        },
      };
    }),
  );
}
