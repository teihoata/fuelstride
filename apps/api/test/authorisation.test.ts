import { createFakeCoachClient, createFakeAiClient } from '@fuelstride/ai/testing';
import { ConnectorError, type ProviderAdapter } from '@fuelstride/connectors';
import { ROUTES, type RouteDefinition, type TrainingPlan } from '@fuelstride/core';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { createCoachAgentFromModel } from '../src/ai/index.js';
import { uuidv7 } from '../src/crypto.js';
import { groceryItems, groceryLists, mealPlans, proposals } from '../src/db/schema.js';
import { insertTrainingPlan } from '../src/jobs/plans/store.js';
import { enqueueJob } from '../src/jobs/runner.js';
import { saveConnection } from '../src/jobs/sync/store.js';
import { RECEIPT_MAX_IMAGE_BYTES } from '../src/routes/receipts.js';
import {
  apiRequest,
  createHarness,
  GOAL_BODY,
  readJson,
  signUp,
  type SignedUpUser,
  type TestHarness,
} from './harness.js';
import { id, ingestOk, makeWorkout } from './health-fixtures.js';

interface ErrorBody {
  error: { code: string; message: string; details?: unknown };
}

interface AuditRequest {
  label: string;
  path: string;
  method?: string;
  body?: unknown;
}

interface Resources {
  goalId: string;
  workoutId: string;
  planId: string;
  plannedWorkoutId: string;
  mealPlanId: string;
  groceryListId: string;
  groceryItemId: string;
  pantryItemId: string;
  threadId: string;
  proposalId: string;
  accessTokenId: string;
  accessTokenSecret: string;
  ownerToken: string;
  jobId: string;
}

interface RouteAuditCase {
  /** A concrete path for this route. */
  path: (resources: Resources) => string;
  /** A valid body for routes whose contract has one. */
  body?: (resources: Resources) => unknown;
  /** For public routes: the status a normal anonymous request should return. */
  anonymous?: { status: number; code?: string };
  /** Requests as user B against user A's owned resources; each must return 404. */
  crossUser?: (resources: Resources) => AuditRequest[];
  /** Optional route-specific oversized body probe (for example the 8 MB receipt image). */
  oversized?: (resources: Resources) => {
    rawBody: string;
    expectedStatus: number;
    expectedCode: string;
  };
}

const PLACEHOLDER_RECIPE_ID = id(9002);

function auditCaseFor(name: string): RouteAuditCase {
  const audit = AUDIT_CASES[name];
  if (audit === undefined) throw new Error(`No audit case for contract route ${name}`);
  return audit;
}

const AUDIT_CASES: Record<string, RouteAuditCase> = {
  // Auth
  'request-otp': {
    path: () => '/v1/auth/otp/request',
    body: () => ({ email: 'audit.signin@example.test' }),
    anonymous: { status: 202 },
  },
  'verify-otp': {
    path: () => '/v1/auth/otp/verify',
    body: () => ({ email: 'audit.unknown@example.test', code: '000000' }),
    anonymous: { status: 401, code: 'unauthorized' },
  },
  'get-sign-in-methods': {
    path: () => '/v1/auth/methods',
    anonymous: { status: 200 },
  },
  'start-google-sign-in': {
    path: () => '/v1/auth/google/start',
    body: () => ({ codeChallenge: 'a'.repeat(43) }),
    anonymous: { status: 503, code: 'feature_unavailable' },
  },
  'complete-google-sign-in': {
    path: () => '/v1/auth/google/complete',
    body: () => ({ code: 'unknown-code', codeVerifier: 'a'.repeat(43) }),
    anonymous: { status: 503, code: 'feature_unavailable' },
  },
  'refresh-token': {
    path: () => '/v1/auth/refresh',
    body: () => ({ refreshToken: 'audit-invalid-refresh-token' }),
    anonymous: { status: 401, code: 'unauthorized' },
  },
  logout: {
    path: () => '/v1/auth/logout',
    body: () => ({ refreshToken: 'audit-invalid-refresh-token' }),
    anonymous: { status: 401, code: 'unauthorized' },
  },

  // Account
  'get-me': { path: () => '/v1/me' },
  'update-me': { path: () => '/v1/me', body: () => ({ displayName: 'Audit user' }) },
  'get-consent': { path: () => '/v1/me/consent' },
  'update-consent': {
    path: () => '/v1/me/consent',
    body: () => ({ aiProcessing: true, aiSources: ['apple_health'] }),
  },
  'export-account': { path: () => '/v1/me/export' },
  'delete-account': { path: () => '/v1/me' },

  // AI settings
  'get-ai-settings': { path: () => '/v1/settings/ai' },
  'update-ai-settings': {
    path: () => '/v1/settings/ai',
    body: () => ({ provider: 'gemini', apiKey: 'audit-invented-key-WXYZ' }),
  },
  'delete-ai-settings': { path: () => '/v1/settings/ai' },

  // Goals
  'list-goals': { path: () => '/v1/goals' },
  'current-goal': { path: () => '/v1/goals/current' },
  'create-goal': { path: () => '/v1/goals', body: () => GOAL_BODY },
  'update-goal': {
    path: (r) => `/v1/goals/${r.goalId}`,
    body: () => ({ title: 'Changed by audit' }),
    crossUser: (r) => [
      { label: 'change', path: `/v1/goals/${r.goalId}`, body: { title: 'Changed by user B' } },
    ],
  },
  'delete-goal': {
    path: (r) => `/v1/goals/${r.goalId}`,
    crossUser: (r) => [{ label: 'delete', path: `/v1/goals/${r.goalId}` }],
  },

  // Ingest
  'ingest-batch': {
    path: () => '/v1/ingest/batch',
    body: () => ({ deletions: [{ kind: 'workout', sourceRecordId: 'audit-missing' }] }),
  },
  'import-file': {
    path: () => '/v1/imports/file',
    body: () => ({ filename: 'audit.gpx', format: 'gpx', contentBase64: 'AA==' }),
  },

  // Data
  'list-workouts': { path: () => '/v1/workouts' },
  'get-workout': {
    path: (r) => `/v1/workouts/${r.workoutId}`,
    crossUser: (r) => [{ label: 'read', path: `/v1/workouts/${r.workoutId}` }],
  },
  'get-daily': { path: () => '/v1/daily?from=2026-12-01&to=2026-12-21' },
  'get-training-insights': { path: () => '/v1/insights/training' },
  'get-fitness-trend': { path: () => '/v1/insights/fitness?from=2026-12-01&to=2026-12-21' },

  // Connections
  'list-connections': { path: () => '/v1/connections' },
  'start-connection': { path: () => '/v1/connections/oura/start' },
  'set-connection-key': {
    path: () => '/v1/connections/garmin/key',
    body: () => ({ apiKey: 'audit-invented-garmin-key' }),
  },
  'connection-callback': {
    path: () => '/v1/connections/oura/callback?state=not-a-state&code=not-a-code',
    anonymous: { status: 400, code: 'validation_error' },
  },
  'delete-connection': {
    path: () => '/v1/connections/oura',
    crossUser: () => [{ label: 'delete', path: '/v1/connections/oura' }],
  },
  'provider-webhook': {
    path: () => '/v1/webhooks/oura',
    body: () => ({ events: [] }),
  },

  // Training
  'generate-training-plan': {
    path: () => '/v1/plans/generate',
    body: (r) => ({ goalId: r.goalId }),
    crossUser: (r) => [
      { label: 'generate from goal', path: '/v1/plans/generate', body: { goalId: r.goalId } },
    ],
  },
  'get-active-plan': { path: () => '/v1/plans/active' },
  'get-training-plan': {
    path: (r) => `/v1/plans/${r.planId}`,
    crossUser: (r) => [{ label: 'read', path: `/v1/plans/${r.planId}` }],
  },
  'stop-training-plan': {
    path: (r) => `/v1/plans/${r.planId}/stop`,
    crossUser: (r) => [{ label: 'stop', path: `/v1/plans/${r.planId}/stop` }],
  },
  'get-planned-workout-move-options': {
    path: (r) => `/v1/plans/${r.planId}/workouts/${r.plannedWorkoutId}/move-options`,
    crossUser: (r) => [
      { label: 'read', path: `/v1/plans/${r.planId}/workouts/${r.plannedWorkoutId}/move-options` },
    ],
  },
  'update-planned-workout': {
    path: (r) => `/v1/plans/${r.planId}/workouts/${r.plannedWorkoutId}`,
    body: () => ({ status: 'skipped' }),
    crossUser: (r) => [
      {
        label: 'change',
        path: `/v1/plans/${r.planId}/workouts/${r.plannedWorkoutId}`,
        body: { status: 'skipped' },
      },
    ],
  },

  // Nutrition
  'get-weekly-review': { path: () => '/v1/insights/weekly-review' },
  'get-nutrition-targets': {
    path: () => '/v1/nutrition/targets?from=2026-12-21&to=2026-12-22',
  },
  'generate-meal-plan': {
    path: () => '/v1/meal-plans/generate',
    body: () => ({ weekStart: '2026-12-21' }),
  },
  'get-current-meal-plan': { path: () => '/v1/meal-plans/current' },
  'get-refuel': { path: () => '/v1/nutrition/refuel' },
  'get-next-meal-plan': { path: () => '/v1/meal-plans/next' },
  'update-meal-plan': {
    path: (r) => `/v1/meal-plans/${r.mealPlanId}/meals`,
    body: () => ({ date: '2026-12-21', slot: 'breakfast', servings: 2 }),
    crossUser: (r) => [
      {
        label: 'change',
        path: `/v1/meal-plans/${r.mealPlanId}/meals`,
        body: { date: '2026-12-21', slot: 'breakfast', servings: 2 },
      },
    ],
  },
  'get-recipe': { path: () => `/v1/recipes/${PLACEHOLDER_RECIPE_ID}` },
  'list-recipes': { path: () => '/v1/recipes' },

  // Grocery
  'list-grocery-lists': { path: () => '/v1/grocery-lists' },
  'create-grocery-list': { path: () => '/v1/grocery-lists', body: () => ({ title: 'Audit list' }) },
  'get-grocery-list': {
    path: (r) => `/v1/grocery-lists/${r.groceryListId}`,
    crossUser: (r) => [{ label: 'read', path: `/v1/grocery-lists/${r.groceryListId}` }],
  },
  'update-grocery-list': {
    path: (r) => `/v1/grocery-lists/${r.groceryListId}`,
    body: () => ({ title: 'Changed by audit' }),
    crossUser: (r) => [
      {
        label: 'change',
        path: `/v1/grocery-lists/${r.groceryListId}`,
        body: { title: 'Changed by user B' },
      },
    ],
  },
  'update-grocery-item': {
    path: (r) => `/v1/grocery-lists/${r.groceryListId}/items/${r.groceryItemId}`,
    body: () => ({ version: 1, checked: true }),
    crossUser: (r) => [
      {
        label: 'change',
        path: `/v1/grocery-lists/${r.groceryListId}/items/${r.groceryItemId}`,
        body: { version: 1, checked: true },
      },
    ],
  },
  'get-grocery-estimate': {
    path: (r) => `/v1/grocery-lists/${r.groceryListId}/estimate`,
    crossUser: (r) => [{ label: 'read', path: `/v1/grocery-lists/${r.groceryListId}/estimate` }],
  },
  'list-pantry': { path: () => '/v1/pantry' },
  'create-pantry-item': {
    path: () => '/v1/pantry',
    body: () => ({ name: 'Audit oats', quantity: 500, unit: 'g' }),
  },
  'update-pantry-item': {
    path: (r) => `/v1/pantry/${r.pantryItemId}`,
    body: () => ({ name: 'Changed by audit' }),
    crossUser: (r) => [
      {
        label: 'change',
        path: `/v1/pantry/${r.pantryItemId}`,
        body: { name: 'Changed by user B' },
      },
    ],
  },
  'delete-pantry-item': {
    path: (r) => `/v1/pantry/${r.pantryItemId}`,
    crossUser: (r) => [{ label: 'delete', path: `/v1/pantry/${r.pantryItemId}` }],
  },
  'create-price': {
    path: () => '/v1/prices',
    body: () => ({
      name: 'Audit oats',
      retailer: 'paknsave',
      packSize: 500,
      packUnit: 'g',
      priceCents: 199,
      unitPriceCents: 40,
      unitPriceBasis: '100g',
      isSpecial: false,
    }),
  },
  'scan-receipt': {
    path: () => '/v1/receipts',
    body: () => ({ imageBase64: 'iVBORw0KGgo=', mediaType: 'image/png' }),
    oversized: () => {
      const huge = Buffer.alloc(RECEIPT_MAX_IMAGE_BYTES + 1);
      huge.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
      return {
        rawBody: JSON.stringify({ imageBase64: huge.toString('base64'), mediaType: 'image/png' }),
        expectedStatus: 413,
        expectedCode: 'payload_too_large',
      };
    },
  },
  'list-retailers': { path: () => '/v1/retailers' },

  // Coach
  'list-coach-threads': { path: () => '/v1/coach/threads' },
  'create-coach-thread': {
    path: () => '/v1/coach/threads',
    body: () => ({ title: 'Audit thread' }),
  },
  'get-coach-thread': {
    path: (r) => `/v1/coach/threads/${r.threadId}`,
    crossUser: (r) => [{ label: 'read', path: `/v1/coach/threads/${r.threadId}` }],
  },
  'send-coach-message': {
    path: (r) => `/v1/coach/threads/${r.threadId}/messages`,
    body: () => ({ content: 'Hello coach' }),
    crossUser: (r) => [
      {
        label: 'send message',
        path: `/v1/coach/threads/${r.threadId}/messages`,
        body: { content: 'Hello from user B' },
      },
    ],
  },
  'list-proposals': { path: () => '/v1/proposals' },
  'accept-proposal': {
    path: (r) => `/v1/proposals/${r.proposalId}/accept`,
    crossUser: (r) => [{ label: 'accept', path: `/v1/proposals/${r.proposalId}/accept` }],
  },
  'reject-proposal': {
    path: (r) => `/v1/proposals/${r.proposalId}/reject`,
    body: () => ({}),
    crossUser: (r) => [{ label: 'reject', path: `/v1/proposals/${r.proposalId}/reject`, body: {} }],
  },

  // Agents
  'list-access-tokens': { path: () => '/v1/access-tokens' },
  'create-access-token': {
    path: () => '/v1/access-tokens',
    body: () => ({ name: 'Audit token', scopes: ['read:training'] }),
  },
  'delete-access-token': {
    path: (r) => `/v1/access-tokens/${r.accessTokenId}`,
    crossUser: (r) => [{ label: 'delete', path: `/v1/access-tokens/${r.accessTokenId}` }],
  },
  mcp: {
    path: () => '/mcp',
    body: () => ({ jsonrpc: '2.0', id: 1, method: 'tools/list', params: {} }),
  },

  // System
  healthz: { path: () => '/healthz', anonymous: { status: 200 } },
  readyz: { path: () => '/readyz', anonymous: { status: 200 } },
  openapi: { path: () => '/v1/openapi.json', anonymous: { status: 200 } },
  'get-job': {
    path: (r) => `/v1/jobs/${r.jobId}`,
    crossUser: (r) => [{ label: 'read', path: `/v1/jobs/${r.jobId}` }],
  },
};

function headerValue(
  headers: Headers | Readonly<Record<string, string | undefined>>,
  name: string,
): string | undefined {
  if (headers instanceof Headers) return headers.get(name) ?? undefined;
  const target = name.toLowerCase();
  for (const [key, value] of Object.entries(headers)) {
    if (key.toLowerCase() === target) return value;
  }
  return undefined;
}

function createAuditProviderAdapter(): ProviderAdapter {
  return {
    id: 'oura',
    displayName: 'Oura',
    authorizeUrl: (params) =>
      `https://provider.example.test/authorize?state=${encodeURIComponent(params.state)}`,
    exchangeCode: () => Promise.reject(new Error('Audit adapter does not exchange codes')),
    refreshTokens: (tokens) => Promise.resolve({ ...tokens }),
    revoke: () => Promise.resolve(),
    fetchSince: () =>
      Promise.resolve({ workouts: [], samples: [], sleepSessions: [], nextCursor: null }),
    verifyWebhook: (request) => headerValue(request.headers, 'x-oura-signature') === 'sig-good',
    parseWebhook: (request) => {
      if (headerValue(request.headers, 'x-oura-signature') !== 'sig-good') {
        throw new ConnectorError('invalid_webhook', 'Bad signature', { provider: 'oura' });
      }
      const raw =
        typeof request.rawBody === 'string'
          ? request.rawBody
          : Buffer.from(request.rawBody).toString('utf8');
      const parsed = JSON.parse(raw) as { challenge?: string; user_id?: string };
      if (parsed.challenge !== undefined) {
        return { provider: 'oura', kind: 'challenge', challenge: parsed.challenge };
      }
      return {
        provider: 'oura',
        kind: 'data_change',
        eventType: 'update',
        dataType: 'sleep',
        objectId: 'audit-object',
        eventTime: '2026-12-21T00:00:00.000Z',
        ...(parsed.user_id === undefined ? {} : { providerUserId: parsed.user_id }),
      };
    },
  };
}

/** Headers that specific routes need before auth and body handling run. */
function auditHeaders(routeName: string, signature?: 'valid' | 'invalid'): Record<string, string> {
  const headers: Record<string, string> = {};
  if (routeName === 'mcp') headers.accept = 'application/json, text/event-stream';
  if (routeName === 'provider-webhook') {
    if (signature === 'valid') headers['x-oura-signature'] = 'sig-good';
    if (signature === 'invalid') headers['x-oura-signature'] = 'sig-bad';
  }
  return headers;
}

function tokenForRoute(route: RouteDefinition, resources: Resources): string | undefined {
  if (route.auth === 'session') return resources.ownerToken;
  if (route.auth === 'access_token') return resources.accessTokenSecret;
  return undefined;
}

describe('API authorisation audit', () => {
  let harness: TestHarness;
  let userA: SignedUpUser;
  let userB: SignedUpUser;
  let resources: Resources;

  beforeAll(async () => {
    harness = await createHarness({
      env: { BODY_LIMIT_BYTES: '4096' },
      rateLimits: { ipMax: 100_000, userMax: 100_000, authMax: 100_000 },
      adapters: { oura: createAuditProviderAdapter() },
      aiClient: createFakeAiClient(),
      coachAgent: createCoachAgentFromModel(createFakeCoachClient()),
    });
    userA = await signUp(harness, 'audit.owner@example.test');
    userB = await signUp(harness, 'audit.other@example.test');

    for (const user of [userA, userB]) {
      const consent = await apiRequest(harness.app, '/v1/me/consent', {
        method: 'PUT',
        token: user.accessToken,
        body: { aiProcessing: true, aiSources: ['apple_health'] },
      });
      expect(consent.status).toBe(200);
    }

    const now = harness.clock.now();

    const goalResponse = await apiRequest(harness.app, '/v1/goals', {
      method: 'POST',
      token: userA.accessToken,
      body: GOAL_BODY,
    });
    expect(goalResponse.status).toBe(201);
    const goalId = (await readJson<{ id: string }>(goalResponse)).id;

    const workoutId = id(9001);
    await ingestOk(harness, userA.accessToken, {
      workouts: [
        makeWorkout(userA.userId, {
          n: 9001,
          source: 'apple_health',
          sourceRecordId: 'audit-workout-a',
          startTime: '2026-12-20T06:00:00Z',
          endTime: '2026-12-20T07:00:00Z',
          durationS: 3600,
        }),
      ],
    });

    const planId = uuidv7(now.getTime());
    const plannedWorkoutId = uuidv7(now.getTime());
    const plan: TrainingPlan = {
      id: planId,
      userId: userA.userId,
      goalId,
      status: 'proposed',
      startDate: '2026-12-21',
      weeks: [
        {
          index: 0,
          focus: 'Aerobic base',
          plannedLoad: 40,
          days: [
            {
              id: plannedWorkoutId,
              date: '2026-12-21',
              sport: 'run',
              title: 'Easy run',
              purpose: 'Build an aerobic base',
              durationMin: 30,
              intensity: 'easy',
              steps: [{ description: 'Easy running', durationMin: 30 }],
              status: 'planned',
            },
          ],
        },
      ],
      rationale: 'One easy run to start the audit week.',
      generatedBy: { model: 'audit-model', at: now.toISOString() },
    };
    await insertTrainingPlan(harness.db, plan, 'active', now);

    const mealPlanId = uuidv7(now.getTime());
    await harness.db.insert(mealPlans).values({
      id: mealPlanId,
      userId: userA.userId,
      weekStart: '2026-12-21',
      status: 'active',
      days: [
        {
          date: '2026-12-21',
          meals: [{ slot: 'breakfast', recipeId: id(9002), servings: 1 }],
        },
      ],
      createdAt: now,
      updatedAt: now,
    });

    const groceryListId = uuidv7(now.getTime());
    const groceryItemId = uuidv7(now.getTime());
    await harness.db.insert(groceryLists).values({
      id: groceryListId,
      userId: userA.userId,
      mealPlanId,
      title: 'Audit grocery list',
      retailer: 'paknsave',
      createdAt: now,
      updatedAt: now,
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
      fromRecipeIds: [],
      version: 1,
      createdAt: now,
      updatedAt: now,
    });

    const pantryResponse = await apiRequest(harness.app, '/v1/pantry', {
      method: 'POST',
      token: userA.accessToken,
      body: { name: 'Audit pantry oats', quantity: 750, unit: 'g' },
    });
    expect(pantryResponse.status).toBe(201);
    const pantryItemId = (await readJson<{ id: string }>(pantryResponse)).id;

    const threadResponse = await apiRequest(harness.app, '/v1/coach/threads', {
      method: 'POST',
      token: userA.accessToken,
      body: { title: 'Audit thread' },
    });
    expect(threadResponse.status).toBe(201);
    const threadId = (await readJson<{ id: string }>(threadResponse)).id;

    const proposalId = uuidv7(now.getTime());
    await harness.db.insert(proposals).values({
      id: proposalId,
      userId: userA.userId,
      kind: 'training_plan',
      payload: plan,
      summary: 'Audit proposal',
      status: 'pending',
      createdBy: 'generator',
      createdAt: now,
      updatedAt: now,
    });

    const accessTokenResponse = await apiRequest(harness.app, '/v1/access-tokens', {
      method: 'POST',
      token: userA.accessToken,
      body: {
        name: 'Audit token',
        scopes: ['read:training', 'read:recovery', 'read:nutrition', 'read:grocery'],
      },
    });
    expect(accessTokenResponse.status).toBe(201);
    const createdToken = await readJson<{ token: { id: string }; secret: string }>(
      accessTokenResponse,
    );

    await saveConnection(harness.db, {
      userId: userA.userId,
      provider: 'oura',
      tokens: {
        accessToken: 'audit-oura-access-token',
        refreshToken: 'audit-oura-refresh-token',
        providerUserId: 'audit-oura-user',
        tokenType: 'Bearer',
        expiresAt: new Date(now.getTime() + 3_600_000).toISOString(),
      },
      key: harness.config.tokenEncryptionKey,
      now,
    });

    const jobId = await enqueueJob(
      harness.db,
      { kind: 'audit_job', payload: { audit: true }, userId: userA.userId },
      now,
    );

    resources = {
      goalId,
      workoutId,
      planId,
      plannedWorkoutId,
      mealPlanId,
      groceryListId,
      groceryItemId,
      pantryItemId,
      threadId,
      proposalId,
      accessTokenId: createdToken.token.id,
      accessTokenSecret: createdToken.secret,
      ownerToken: userA.accessToken,
      jobId,
    };
  }, 60_000);

  afterAll(async () => {
    await harness.close();
  });

  it('lists every contract route in the audit table and nothing else', () => {
    expect(Object.keys(AUDIT_CASES).sort()).toEqual(ROUTES.map((route) => route.name).sort());
  });

  it('seeds user A resources that user A can read', async () => {
    const response = await apiRequest(harness.app, `/v1/workouts/${resources.workoutId}`, {
      token: userA.accessToken,
    });
    expect(response.status).toBe(200);

    const plan = await apiRequest(harness.app, `/v1/plans/${resources.planId}`, {
      token: userA.accessToken,
    });
    expect(plan.status).toBe(200);

    const grocery = await apiRequest(harness.app, `/v1/grocery-lists/${resources.groceryListId}`, {
      token: userA.accessToken,
    });
    expect(grocery.status).toBe(200);

    const thread = await apiRequest(harness.app, `/v1/coach/threads/${resources.threadId}`, {
      token: userA.accessToken,
    });
    expect(thread.status).toBe(200);

    const job = await apiRequest(harness.app, `/v1/jobs/${resources.jobId}`, {
      token: userA.accessToken,
    });
    expect(job.status).toBe(200);

    const connections = await readJson<{ items: { provider: string; status: string }[] }>(
      await apiRequest(harness.app, '/v1/connections', { token: userA.accessToken }),
    );
    expect(connections.items).toContainEqual(
      expect.objectContaining({ provider: 'oura', status: 'connected' }),
    );
  });

  it('refuses unauthenticated requests on every route that requires auth', async () => {
    for (const route of ROUTES) {
      if (route.auth === 'none') continue;
      const audit = auditCaseFor(route.name);
      const body = audit.body?.(resources);
      const path = audit.path(resources);

      if (route.auth === 'session') {
        const missing = await apiRequest(harness.app, path, {
          method: route.method,
          ...(body === undefined ? {} : { body }),
          headers: auditHeaders(route.name),
        });
        expect(missing.status, `${route.name} without a token`).toBe(401);
        expect((await readJson<ErrorBody>(missing)).error.code, route.name).toBe('unauthorized');
        expect(missing.headers.get('www-authenticate'), route.name).toBe('Bearer');

        const invalid = await apiRequest(harness.app, path, {
          method: route.method,
          ...(body === undefined ? {} : { body }),
          token: 'not.a.valid.access.token',
          headers: auditHeaders(route.name),
        });
        expect(invalid.status, `${route.name} with an invalid token`).toBe(401);
        expect((await readJson<ErrorBody>(invalid)).error.code, route.name).toBe('unauthorized');
      } else if (route.auth === 'access_token') {
        const missing = await apiRequest(harness.app, path, {
          method: route.method,
          ...(body === undefined ? {} : { body }),
          headers: auditHeaders(route.name),
        });
        expect(missing.status, `${route.name} without a personal access token`).toBe(401);
        expect((await readJson<ErrorBody>(missing)).error.code, route.name).toBe('unauthorized');

        const invalid = await apiRequest(harness.app, path, {
          method: route.method,
          ...(body === undefined ? {} : { body }),
          token: 'fsk_not-a-real-token',
          headers: auditHeaders(route.name),
        });
        expect(invalid.status, `${route.name} with an invalid personal access token`).toBe(401);
        expect((await readJson<ErrorBody>(invalid)).error.code, route.name).toBe('unauthorized');
      } else {
        const missing = await apiRequest(harness.app, path, {
          method: route.method,
          ...(body === undefined ? {} : { body }),
        });
        expect(missing.status, `${route.name} without a signature`).toBe(401);
        expect((await readJson<ErrorBody>(missing)).error.code, route.name).toBe('unauthorized');

        const invalid = await apiRequest(harness.app, path, {
          method: route.method,
          ...(body === undefined ? {} : { body }),
          headers: auditHeaders(route.name, 'invalid'),
        });
        expect(invalid.status, `${route.name} with a bad signature`).toBe(401);
        expect((await readJson<ErrorBody>(invalid)).error.code, route.name).toBe('unauthorized');
      }
    }
  });

  it('answers public routes as the contract says', async () => {
    for (const route of ROUTES) {
      if (route.auth !== 'none') continue;
      const audit = auditCaseFor(route.name);
      expect(audit.anonymous, route.name).toBeDefined();
      const body = audit.body?.(resources);
      const response = await apiRequest(harness.app, audit.path(resources), {
        method: route.method,
        ...(body === undefined ? {} : { body }),
      });
      expect(response.status, route.name).toBe(audit.anonymous?.status);
      if (audit.anonymous?.code !== undefined) {
        expect((await readJson<ErrorBody>(response)).error.code, route.name).toBe(
          audit.anonymous.code,
        );
      }
    }
  });

  it('gives user B a 404 for every resource owned by user A', async () => {
    const ownedRoutes = ROUTES.filter((route) => auditCaseFor(route.name).crossUser !== undefined);
    expect(ownedRoutes.length).toBeGreaterThanOrEqual(20);
    for (const route of ownedRoutes) {
      const audit = auditCaseFor(route.name);
      const probes = audit.crossUser?.(resources) ?? [];
      expect(probes.length, route.name).toBeGreaterThan(0);
      for (const probe of probes) {
        const response = await apiRequest(harness.app, probe.path, {
          method: probe.method ?? route.method,
          token: userB.accessToken,
          ...(probe.body === undefined ? {} : { body: probe.body }),
          headers: auditHeaders(route.name),
        });
        expect(response.status, `${route.name} (${probe.label}) as user B`).toBe(404);
        expect((await readJson<ErrorBody>(response)).error.code, route.name).toBe('not_found');
      }
    }
  });

  it('refuses malformed bodies on every route with a request body', async () => {
    const bodyRoutes = ROUTES.filter((route) => route.request.body !== undefined);
    expect(bodyRoutes.length).toBeGreaterThan(20);
    for (const route of bodyRoutes) {
      const audit = auditCaseFor(route.name);
      const token = tokenForRoute(route, resources);
      const signature = route.name === 'provider-webhook' ? 'valid' : undefined;
      const headers = auditHeaders(route.name, signature);

      for (const rawBody of ['{"broken"', '[]']) {
        const response = await apiRequest(harness.app, audit.path(resources), {
          method: route.method,
          ...(token === undefined ? {} : { token }),
          headers,
          rawBody,
        });
        expect(response.status, `${route.name} with body ${rawBody}`).toBe(400);
        expect((await readJson<ErrorBody>(response)).error.code, route.name).toBe(
          'validation_error',
        );
      }
    }
  });

  it('refuses oversized bodies on every route with a request body', async () => {
    const bodyRoutes = ROUTES.filter((route) => route.request.body !== undefined);
    const oversized = JSON.stringify({ unexpected: 'a'.repeat(5000) });
    for (const route of bodyRoutes) {
      const audit = auditCaseFor(route.name);
      const token = tokenForRoute(route, resources);
      const signature = route.name === 'provider-webhook' ? 'valid' : undefined;
      const probe = audit.oversized?.(resources);
      const response = await apiRequest(harness.app, audit.path(resources), {
        method: route.method,
        ...(token === undefined ? {} : { token }),
        headers: auditHeaders(route.name, signature),
        rawBody: probe?.rawBody ?? oversized,
      });
      expect(response.status, route.name).toBe(probe?.expectedStatus ?? 413);
      expect((await readJson<ErrorBody>(response)).error.code, route.name).toBe(
        probe?.expectedCode ?? 'payload_too_large',
      );
    }
  });

  it('applies the per-IP rate limit to every route', async () => {
    const other = await createHarness({
      rateLimits: { ipMax: 1, userMax: 100_000, authMax: 100_000 },
    });
    try {
      const ip = '203.0.113.10';
      for (const route of ROUTES) {
        const audit = auditCaseFor(route.name);
        const body = audit.body?.(resources);
        other.limiter.reset();
        const first = await apiRequest(other.app, audit.path(resources), {
          method: route.method,
          ...(body === undefined ? {} : { body }),
          headers: { ...auditHeaders(route.name, 'valid'), 'x-forwarded-for': ip },
        });
        expect(first.status, `${route.name} first request`).not.toBe(429);

        const second = await apiRequest(other.app, audit.path(resources), {
          method: route.method,
          ...(body === undefined ? {} : { body }),
          headers: { ...auditHeaders(route.name, 'valid'), 'x-forwarded-for': ip },
        });
        expect(second.status, `${route.name} second request`).toBe(429);
        expect(second.headers.get('ratelimit-limit'), route.name).toBe('1');
        expect(second.headers.get('retry-after'), route.name).toBeTruthy();
        expect((await readJson<ErrorBody>(second)).error.code, route.name).toBe('rate_limited');
      }
    } finally {
      await other.close();
    }
  });

  it('applies the stricter auth rate limit to every auth route', async () => {
    const other = await createHarness({
      rateLimits: { ipMax: 100_000, userMax: 100_000, authMax: 1 },
    });
    try {
      const ip = '203.0.113.20';
      const authRoutes = ROUTES.filter((route) => route.path.startsWith('/v1/auth/'));
      expect(authRoutes).toHaveLength(7);
      for (const route of authRoutes) {
        const audit = auditCaseFor(route.name);
        const body = audit.body?.(resources);
        other.limiter.reset();
        const first = await apiRequest(other.app, audit.path(resources), {
          method: route.method,
          ...(body === undefined ? {} : { body }),
          headers: { 'x-forwarded-for': ip },
        });
        expect(first.status, `${route.name} first request`).not.toBe(429);

        const second = await apiRequest(other.app, audit.path(resources), {
          method: route.method,
          ...(body === undefined ? {} : { body }),
          headers: { 'x-forwarded-for': ip },
        });
        expect(second.status, `${route.name} second request`).toBe(429);
        expect(second.headers.get('ratelimit-limit'), route.name).toBe('1');
        expect((await readJson<ErrorBody>(second)).error.code, route.name).toBe('rate_limited');
      }
    } finally {
      await other.close();
    }
  });

  it('applies the per-user rate limit to every session route', async () => {
    const other = await createHarness({
      rateLimits: { ipMax: 100_000, userMax: 1, authMax: 100_000 },
    });
    try {
      const user = await signUp(other, 'audit.ratelimit@example.test');
      const sessionRoutes = ROUTES.filter((route) => route.auth === 'session');
      for (const route of sessionRoutes) {
        other.limiter.reset();
        const prime = await apiRequest(other.app, '/v1/me', { token: user.accessToken });
        expect(prime.status, `prime before ${route.name}`).toBe(200);

        const audit = auditCaseFor(route.name);
        const body = audit.body?.(resources);
        const second = await apiRequest(other.app, audit.path(resources), {
          method: route.method,
          token: user.accessToken,
          ...(body === undefined ? {} : { body }),
          headers: auditHeaders(route.name),
        });
        expect(second.status, `${route.name} at the user limit`).toBe(429);
        expect(second.headers.get('ratelimit-limit'), route.name).toBe('1');
        expect((await readJson<ErrorBody>(second)).error.code, route.name).toBe('rate_limited');
      }
    } finally {
      await other.close();
    }
  });

  it('applies the per-user rate limit to personal access token requests', async () => {
    const other = await createHarness({
      rateLimits: { ipMax: 100_000, userMax: 1, authMax: 100_000 },
    });
    try {
      const user = await signUp(other, 'audit.patlimit@example.test');
      const createdResponse = await apiRequest(other.app, '/v1/access-tokens', {
        method: 'POST',
        token: user.accessToken,
        body: { name: 'Limit token', scopes: ['read:training'] },
      });
      expect(createdResponse.status).toBe(201);
      const created = await readJson<{ secret: string }>(createdResponse);
      const headers = { accept: 'application/json, text/event-stream' };
      const body = { jsonrpc: '2.0', id: 1, method: 'tools/list', params: {} };

      other.limiter.reset();
      const postFirst = await apiRequest(other.app, '/mcp', {
        method: 'POST',
        token: created.secret,
        headers,
        body,
      });
      expect(postFirst.status).not.toBe(401);
      expect(postFirst.status).not.toBe(429);
      const postSecond = await apiRequest(other.app, '/mcp', {
        method: 'POST',
        token: created.secret,
        headers,
        body,
      });
      expect(postSecond.status).toBe(429);
      expect((await readJson<ErrorBody>(postSecond)).error.code).toBe('rate_limited');

      other.limiter.reset();
      const getFirst = await apiRequest(other.app, '/mcp', { token: created.secret });
      expect(getFirst.status).toBe(405);
      const getSecond = await apiRequest(other.app, '/mcp', { token: created.secret });
      expect(getSecond.status).toBe(429);
      expect((await readJson<ErrorBody>(getSecond)).error.code).toBe('rate_limited');

      other.limiter.reset();
      const deleteFirst = await apiRequest(other.app, '/mcp', {
        method: 'DELETE',
        token: created.secret,
      });
      expect(deleteFirst.status).toBe(405);
      const deleteSecond = await apiRequest(other.app, '/mcp', {
        method: 'DELETE',
        token: created.secret,
      });
      expect(deleteSecond.status).toBe(429);
      expect((await readJson<ErrorBody>(deleteSecond)).error.code).toBe('rate_limited');
    } finally {
      await other.close();
    }
  });
});
