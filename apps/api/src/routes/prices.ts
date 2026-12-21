import { PriceObservationCreateBodySchema } from '@fuelstride/core';
import type { Hono, MiddlewareHandler } from 'hono';
import type { z } from 'zod';

import { uuidv7 } from '../crypto.js';
import { priceObservations } from '../db/schema.js';
import type { AppEnv } from '../http/app-env.js';
import type { AppDeps } from '../http/deps.js';
import { defineRoute } from '../http/route.js';
import { sessionUser } from '../http/session.js';
import { toPriceObservation } from './mappers.js';

export type PriceObservationCreateBody = z.infer<typeof PriceObservationCreateBodySchema>;

export function registerPriceRoutes(
  app: Hono<AppEnv>,
  deps: AppDeps,
  guard: MiddlewareHandler<AppEnv>,
): void {
  const { db, now } = deps;

  app.post(
    '/v1/prices',
    guard,
    defineRoute<undefined, undefined, PriceObservationCreateBody>(
      'create-price',
      async ({ c, body }) => {
        const user = sessionUser(c);
        const at = now();
        const [row] = await db
          .insert(priceObservations)
          .values({
            id: uuidv7(at.getTime()),
            userId: user.id,
            name: body.name,
            brand: body.brand ?? null,
            barcode: body.barcode ?? null,
            retailer: body.retailer,
            storeName: body.storeName ?? null,
            packSize: body.packSize,
            packUnit: body.packUnit,
            priceCents: body.priceCents,
            unitPriceCents: body.unitPriceCents,
            unitPriceBasis: body.unitPriceBasis,
            memberPriceCents: body.memberPriceCents ?? null,
            multiBuy: body.multiBuy ?? null,
            isSpecial: body.isSpecial,
            validFrom: body.validFrom ?? null,
            validTo: body.validTo ?? null,
            observedAt: body.observedAt === undefined ? at : new Date(body.observedAt),
            origin: body.origin ?? 'manual',
            createdAt: at,
          })
          .returning();
        if (row === undefined) throw new Error('Price observation was not stored');
        return { status: 201, body: toPriceObservation(row) };
      },
    ),
  );
}
