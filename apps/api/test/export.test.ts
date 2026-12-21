import { AccountExportResponseSchema, type TrainingPlan } from '@fuelstride/core';
import { eq } from 'drizzle-orm';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { z } from 'zod';

import { uuidv7 } from '../src/crypto.js';
import {
  accessTokens,
  consents,
  goals,
  groceryItems,
  groceryLists,
  ingestIdempotencyKeys,
  jobs,
  mealPlans,
  metricSamples,
  otpCodes,
  pantryItems,
  plannedWorkouts,
  priceObservations,
  profiles,
  proposals,
  receiptScans,
  recipes,
  refreshTokens,
  sleepSessions,
  trainingPlans,
  users,
  workouts,
} from '../src/db/schema.js';
import { insertTrainingPlan } from '../src/jobs/plans/store.js';
import {
  apiRequest,
  createHarness,
  GOAL_BODY,
  readJson,
  signUp,
  type SignedUpUser,
  type TestHarness,
} from './harness.js';
import { ingestOk, makeSample, makeSleep, makeWorkout } from './health-fixtures.js';

type AccountExportResponse = z.infer<typeof AccountExportResponseSchema>;

interface ErrorBody {
  error: { code: string; message: string; details?: unknown };
}

interface SeededAccount {
  planId: string;
  recipeId: string;
  mealPlanId: string;
  groceryListId: string;
  groceryItemId: string;
  pantryItemId: string;
  priceId: string;
  proposalId: string;
  tokenId: string;
  tokenSecret: string;
  receiptScanId: string;
  jobId: string;
}

function testRecipe(recipeId: string, at: Date) {
  return {
    id: recipeId,
    title: 'Test overnight oats',
    servings: 2,
    timeMin: 10,
    ingredients: [
      {
        name: 'Rolled oats',
        quantity: 80,
        unit: 'g' as const,
        grams: 80,
        category: 'pantry' as const,
      },
    ],
    steps: ['Mix oats and milk.', 'Chill overnight.'],
    perServing: { energyKJ: 1850, proteinG: 24, carbsG: 68, fatG: 18, fibreG: 9 },
    tags: ['breakfast'],
    origin: 'library' as const,
    createdAt: at,
    updatedAt: at,
  };
}

async function seedAccount(
  harness: TestHarness,
  user: SignedUpUser,
  suffix: string,
): Promise<SeededAccount> {
  const profile = await apiRequest(harness.app, '/v1/me', {
    method: 'PATCH',
    token: user.accessToken,
    body: {
      displayName: `Person ${suffix}`,
      birthYear: 1990,
      sex: 'female',
      heightCm: 168,
      weightKg: 65,
      householdSize: 2,
      weeklyGroceryBudgetCents: 18000,
    },
  });
  expect(profile.status).toBe(200);
  const consent = await apiRequest(harness.app, '/v1/me/consent', {
    method: 'PUT',
    token: user.accessToken,
    body: {
      aiProcessing: true,
      aiSources: ['apple_health', 'oura', 'garmin', 'strava'],
    },
  });
  expect(consent.status).toBe(200);
  const goalResponse = await apiRequest(harness.app, '/v1/goals', {
    method: 'POST',
    token: user.accessToken,
    body: GOAL_BODY,
  });
  expect(goalResponse.status).toBe(201);
  const goal = await readJson<{ id: string }>(goalResponse);

  await ingestOk(
    harness,
    user.accessToken,
    {
      workouts: [
        makeWorkout(user.userId, {
          n: suffix === 'a' ? 1 : 501,
          source: 'apple_health',
          sourceRecordId: `${suffix}-apple-workout`,
          startTime: '2026-12-20T06:00:00Z',
          endTime: '2026-12-20T06:45:00Z',
          durationS: 2700,
          load: 85,
          notes: `Apple run ${suffix}`,
        }),
        makeWorkout(user.userId, {
          n: suffix === 'a' ? 2 : 502,
          source: 'garmin',
          sourceRecordId: `${suffix}-garmin-workout`,
          startTime: '2026-12-20T07:00:00Z',
          endTime: '2026-12-20T08:00:00Z',
          durationS: 3600,
          sport: 'ride',
          load: 60,
        }),
        makeWorkout(user.userId, {
          n: suffix === 'a' ? 3 : 503,
          source: 'strava',
          sourceRecordId: `${suffix}-strava-workout`,
          startTime: '2026-12-20T09:00:00Z',
          endTime: '2026-12-20T09:30:00Z',
          durationS: 1800,
          sport: 'swim',
          load: 40,
        }),
        makeWorkout(user.userId, {
          n: suffix === 'a' ? 4 : 504,
          source: 'strava',
          sourceRecordId: `${suffix}-strava-old-workout`,
          startTime: '2026-12-10T06:00:00Z',
          endTime: '2026-12-10T06:45:00Z',
          durationS: 2700,
          load: 70,
        }),
      ],
      samples: [
        makeSample(user.userId, {
          n: suffix === 'a' ? 101 : 601,
          source: 'oura',
          sourceRecordId: `${suffix}-oura-steps`,
          type: 'steps',
          value: 5000,
        }),
        makeSample(user.userId, {
          n: suffix === 'a' ? 102 : 602,
          source: 'garmin',
          sourceRecordId: `${suffix}-garmin-resting-hr`,
          type: 'resting_hr',
          value: 48,
        }),
      ],
      sleep: [
        makeSleep(user.userId, {
          n: suffix === 'a' ? 201 : 701,
          source: 'oura',
          sourceRecordId: `${suffix}-oura-sleep`,
          startTime: '2026-12-19T12:00:00Z',
          endTime: '2026-12-19T20:00:00Z',
        }),
      ],
    },
    { 'Idempotency-Key': `erase-key-${suffix}` },
  );

  const at = harness.clock.now();
  const planId = uuidv7(at.getTime());
  const plan: TrainingPlan = {
    id: planId,
    userId: user.userId,
    goalId: goal.id,
    status: 'active',
    startDate: '2026-12-21',
    weeks: [
      {
        index: 1,
        focus: 'Base building',
        plannedLoad: 320,
        days: [
          {
            id: uuidv7(at.getTime()),
            date: '2026-12-22',
            sport: 'run',
            title: 'Easy aerobic run',
            purpose: 'Build an aerobic base',
            durationMin: 40,
            intensity: 'easy',
            steps: [{ description: 'Easy running', durationMin: 40 }],
            status: 'planned',
          },
        ],
      },
    ],
    rationale: 'A steady base block with rest days.',
    generatedBy: { model: 'claude-opus-5-5', at: '2026-12-20T09:00:00.000Z' },
  };
  await insertTrainingPlan(harness.db, plan, 'active', at);

  const recipeId = uuidv7(at.getTime());
  await harness.db.insert(recipes).values(testRecipe(recipeId, at));
  const mealPlanId = uuidv7(at.getTime());
  await harness.db.insert(mealPlans).values({
    id: mealPlanId,
    userId: user.userId,
    weekStart: '2026-12-21',
    status: 'active',
    days: [
      {
        date: '2026-12-21',
        meals: [{ slot: 'breakfast', recipeId, servings: 1 }],
      },
    ],
    createdAt: at,
    updatedAt: at,
  });

  const groceryListId = uuidv7(at.getTime());
  const groceryItemId = uuidv7(at.getTime());
  await harness.db.insert(groceryLists).values({
    id: groceryListId,
    userId: user.userId,
    mealPlanId,
    title: `Shop ${suffix}`,
    retailer: 'paknsave',
    createdAt: at,
    updatedAt: at,
  });
  await harness.db.insert(groceryItems).values({
    id: groceryItemId,
    listId: groceryListId,
    position: 0,
    name: 'Rolled oats',
    quantity: 500,
    unit: 'g',
    grams: 500,
    aisle: 'pantry',
    checked: false,
    fromRecipeIds: [recipeId],
    version: 1,
    createdAt: at,
    updatedAt: at,
  });

  const pantryItemId = uuidv7(at.getTime());
  await harness.db.insert(pantryItems).values({
    id: pantryItemId,
    userId: user.userId,
    name: 'Rice',
    quantity: 1,
    unit: 'g',
    expiresOn: '2027-03-01',
    createdAt: at,
    updatedAt: at,
  });

  const priceId = uuidv7(at.getTime());
  await harness.db.insert(priceObservations).values({
    id: priceId,
    userId: user.userId,
    name: 'Rolled oats',
    brand: 'Harraways',
    retailer: 'new_world',
    packSize: 1000,
    packUnit: 'g',
    priceCents: 549,
    unitPriceCents: 549,
    unitPriceBasis: 'kg',
    isSpecial: false,
    observedAt: at,
    origin: 'manual',
    createdAt: at,
  });

  const proposalId = uuidv7(at.getTime());
  await harness.db.insert(proposals).values({
    id: proposalId,
    userId: user.userId,
    kind: 'plan_adjustment',
    payload: { planId, changes: [] },
    summary: 'Move Thursday run to Friday',
    status: 'pending',
    createdBy: 'coach',
    createdAt: at,
    updatedAt: at,
  });

  const tokenResponse = await apiRequest(harness.app, '/v1/access-tokens', {
    method: 'POST',
    token: user.accessToken,
    body: { name: `Agent ${suffix}`, scopes: ['read:training'] },
  });
  expect(tokenResponse.status).toBe(201);
  const tokenBody = await readJson<{ token: { id: string }; secret: string }>(tokenResponse);

  const receiptScanId = uuidv7(at.getTime());
  await harness.db.insert(receiptScans).values({
    id: receiptScanId,
    userId: user.userId,
    jobId: null,
    mediaType: 'image/png',
    imageBase64: 'AA==',
    retailer: 'new_world',
    storeName: null,
    createdAt: at,
  });
  const jobId = uuidv7(at.getTime());
  await harness.db.insert(jobs).values({
    id: jobId,
    userId: user.userId,
    kind: 'receipt_reading',
    payload: {},
    status: 'queued',
    attempts: 0,
    maxAttempts: 3,
    runAt: at,
    createdAt: at,
  });

  return {
    planId,
    recipeId,
    mealPlanId,
    groceryListId,
    groceryItemId,
    pantryItemId,
    priceId,
    proposalId,
    tokenId: tokenBody.token.id,
    tokenSecret: tokenBody.secret,
    receiptScanId,
    jobId,
  };
}

describe('account export and erasure', () => {
  let harness: TestHarness;
  let user: SignedUpUser;

  beforeEach(async () => {
    harness = await createHarness();
    user = await signUp(harness);
  });

  afterEach(async () => {
    await harness.close();
  });

  it('exports every record the signed-in account holds and only that account', async () => {
    const seeded = await seedAccount(harness, user, 'a');
    const other = await signUp(harness, 'other.person@example.test');
    const otherSeeded = await seedAccount(harness, other, 'b');

    const response = await apiRequest(harness.app, '/v1/me/export', { token: user.accessToken });
    expect(response.status).toBe(200);
    const body: AccountExportResponse = AccountExportResponseSchema.parse(await readJson(response));

    expect(body.exportedAt).toBe('2026-12-21T00:00:00.000Z');
    expect(body.user).toEqual({
      id: user.userId,
      email: user.email,
      createdAt: '2026-12-21T00:00:00.000Z',
    });
    expect(body.profile).toMatchObject({
      userId: user.userId,
      displayName: 'Person a',
      birthYear: 1990,
      householdSize: 2,
      weeklyGroceryBudgetCents: 18000,
    });
    expect(body.consent).toMatchObject({
      userId: user.userId,
      aiProcessing: true,
      aiSources: ['apple_health', 'oura', 'garmin', 'strava'],
    });
    expect(body.goals).toHaveLength(1);
    expect(body.goals[0]).toMatchObject({ userId: user.userId, title: GOAL_BODY.title });

    expect(body.workouts.map((workout) => workout.sourceRecordId).sort()).toEqual([
      'a-apple-workout',
      'a-garmin-workout',
      'a-strava-workout',
    ]);
    expect(JSON.stringify(body.workouts)).not.toContain('strava-old-workout');
    expect(body.samples.map((sample) => sample.sourceRecordId).sort()).toEqual([
      'a-garmin-resting-hr',
      'a-oura-steps',
    ]);
    expect(body.sleepSessions.map((session) => session.sourceRecordId)).toEqual(['a-oura-sleep']);
    const day = body.dailySummaries.find((summary) => summary.date === '2026-12-20');
    expect(day).toBeDefined();
    expect(day?.load).toBeGreaterThan(0);

    expect(body.trainingPlans).toHaveLength(1);
    expect(body.trainingPlans[0]?.id).toBe(seeded.planId);
    expect(body.trainingPlans[0]?.weeks[0]?.days[0]?.title).toBe('Easy aerobic run');
    expect(body.mealPlans).toHaveLength(1);
    expect(body.mealPlans[0]?.id).toBe(seeded.mealPlanId);
    expect(body.recipes).toHaveLength(1);
    expect(body.recipes[0]).toMatchObject({ id: seeded.recipeId, title: 'Test overnight oats' });
    expect(body.groceryLists).toHaveLength(1);
    expect(body.groceryLists[0]?.id).toBe(seeded.groceryListId);
    expect(body.groceryLists[0]?.items.map((item) => item.id)).toEqual([seeded.groceryItemId]);
    expect(body.pantryItems.map((item) => item.id)).toEqual([seeded.pantryItemId]);
    expect(body.priceObservations.map((item) => item.id)).toEqual([seeded.priceId]);
    expect(body.proposals.map((item) => item.id)).toEqual([seeded.proposalId]);

    const serialized = JSON.stringify(body);
    expect(serialized).not.toContain(other.userId);
    expect(serialized).not.toContain('Person b');
    expect(serialized).not.toContain(otherSeeded.planId);
  });

  it('returns an empty archive for a new account with valid defaults', async () => {
    const response = await apiRequest(harness.app, '/v1/me/export', { token: user.accessToken });
    expect(response.status).toBe(200);
    const body = AccountExportResponseSchema.parse(await readJson(response));
    expect(body.goals).toEqual([]);
    expect(body.workouts).toEqual([]);
    expect(body.samples).toEqual([]);
    expect(body.sleepSessions).toEqual([]);
    expect(body.dailySummaries).toEqual([]);
    expect(body.trainingPlans).toEqual([]);
    expect(body.mealPlans).toEqual([]);
    expect(body.recipes).toEqual([]);
    expect(body.groceryLists).toEqual([]);
    expect(body.pantryItems).toEqual([]);
    expect(body.priceObservations).toEqual([]);
    expect(body.proposals).toEqual([]);
  });

  it('requires a session and fails cleanly when account rows are missing', async () => {
    const noAuth = await apiRequest(harness.app, '/v1/me/export');
    expect(noAuth.status).toBe(401);

    await harness.db.delete(profiles).where(eq(profiles.userId, user.userId));
    const missingProfile = await apiRequest(harness.app, '/v1/me/export', {
      token: user.accessToken,
    });
    expect(missingProfile.status).toBe(500);
    expect((await readJson<ErrorBody>(missingProfile)).error.code).toBe('internal_error');

    const fresh = await signUp(harness, 'still.valid@example.test');
    await harness.db.delete(consents).where(eq(consents.userId, fresh.userId));
    const missingConsent = await apiRequest(harness.app, '/v1/me/export', {
      token: fresh.accessToken,
    });
    expect(missingConsent.status).toBe(500);
  });

  it('erases the account, all its data and credentials while leaving other accounts intact', async () => {
    const seeded = await seedAccount(harness, user, 'a');
    const other = await signUp(harness, 'other.person@example.test');
    const otherSeeded = await seedAccount(harness, other, 'b');

    const noAuth = await apiRequest(harness.app, '/v1/me', { method: 'DELETE' });
    expect(noAuth.status).toBe(401);

    const deleted = await apiRequest(harness.app, '/v1/me', {
      method: 'DELETE',
      token: user.accessToken,
    });
    expect(deleted.status).toBe(204);
    expect(await deleted.text()).toBe('');

    const userId = user.userId;
    const rowsFor = async (rows: Promise<unknown[]>) => {
      expect(await rows).toHaveLength(0);
    };
    await rowsFor(harness.db.select().from(users).where(eq(users.id, userId)));
    await rowsFor(harness.db.select().from(profiles).where(eq(profiles.userId, userId)));
    await rowsFor(harness.db.select().from(consents).where(eq(consents.userId, userId)));
    await rowsFor(harness.db.select().from(goals).where(eq(goals.userId, userId)));
    await rowsFor(harness.db.select().from(workouts).where(eq(workouts.userId, userId)));
    await rowsFor(harness.db.select().from(metricSamples).where(eq(metricSamples.userId, userId)));
    await rowsFor(harness.db.select().from(sleepSessions).where(eq(sleepSessions.userId, userId)));
    await rowsFor(
      harness.db
        .select()
        .from(ingestIdempotencyKeys)
        .where(eq(ingestIdempotencyKeys.userId, userId)),
    );
    await rowsFor(harness.db.select().from(trainingPlans).where(eq(trainingPlans.userId, userId)));
    await rowsFor(
      harness.db.select().from(plannedWorkouts).where(eq(plannedWorkouts.planId, seeded.planId)),
    );
    await rowsFor(harness.db.select().from(mealPlans).where(eq(mealPlans.userId, userId)));
    await rowsFor(harness.db.select().from(proposals).where(eq(proposals.userId, userId)));
    await rowsFor(harness.db.select().from(groceryLists).where(eq(groceryLists.userId, userId)));
    await rowsFor(
      harness.db.select().from(groceryItems).where(eq(groceryItems.listId, seeded.groceryListId)),
    );
    await rowsFor(harness.db.select().from(pantryItems).where(eq(pantryItems.userId, userId)));
    await rowsFor(
      harness.db.select().from(priceObservations).where(eq(priceObservations.userId, userId)),
    );
    await rowsFor(harness.db.select().from(receiptScans).where(eq(receiptScans.userId, userId)));
    await rowsFor(harness.db.select().from(jobs).where(eq(jobs.userId, userId)));
    await rowsFor(harness.db.select().from(refreshTokens).where(eq(refreshTokens.userId, userId)));
    await rowsFor(harness.db.select().from(accessTokens).where(eq(accessTokens.userId, userId)));

    const otpRows = await harness.db.select().from(otpCodes).where(eq(otpCodes.email, user.email));
    expect(otpRows).toHaveLength(0);

    const otherUserRows = await harness.db.select().from(users).where(eq(users.id, other.userId));
    expect(otherUserRows).toHaveLength(1);
    const otherGoalRows = await harness.db
      .select()
      .from(goals)
      .where(eq(goals.userId, other.userId));
    expect(otherGoalRows).toHaveLength(1);
    const otherWorkouts = await harness.db
      .select()
      .from(workouts)
      .where(eq(workouts.userId, other.userId));
    expect(otherWorkouts).toHaveLength(4);
    const otherTokenRows = await harness.db
      .select()
      .from(accessTokens)
      .where(eq(accessTokens.id, otherSeeded.tokenId));
    expect(otherTokenRows).toHaveLength(1);

    const oldSession = await apiRequest(harness.app, '/v1/me', { token: user.accessToken });
    expect(oldSession.status).toBe(401);
    const oldTokenMcp = await apiRequest(harness.app, '/mcp', {
      method: 'POST',
      token: seeded.tokenSecret,
      headers: { accept: 'application/json, text/event-stream' },
      body: { jsonrpc: '2.0', id: 1, method: 'tools/list', params: {} },
    });
    expect(oldTokenMcp.status).toBe(401);
    const oldRefresh = await apiRequest(harness.app, '/v1/auth/refresh', {
      method: 'POST',
      body: { refreshToken: user.refreshToken },
    });
    expect(oldRefresh.status).toBe(401);

    const otherExport = await apiRequest(harness.app, '/v1/me/export', {
      token: other.accessToken,
    });
    expect(otherExport.status).toBe(200);
    const otherBody = AccountExportResponseSchema.parse(await readJson(otherExport));
    expect(otherBody.user.id).toBe(other.userId);
    expect(otherBody.groceryLists[0]?.id).toBe(otherSeeded.groceryListId);
  });

  it('deletes the account only once', async () => {
    await seedAccount(harness, user, 'a');
    const first = await apiRequest(harness.app, '/v1/me', {
      method: 'DELETE',
      token: user.accessToken,
    });
    expect(first.status).toBe(204);
    const second = await apiRequest(harness.app, '/v1/me', {
      method: 'DELETE',
      token: user.accessToken,
    });
    expect(second.status).toBe(401);
  });
});
