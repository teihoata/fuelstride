import { consentExample, goalExample, profileExample, userExample } from '../examples/identity.js';
import {
  dailySummaryExample,
  metricSampleExample,
  sleepSessionExample,
  workoutExample,
} from '../examples/health.js';
import { plannedWorkoutExample, trainingPlanExample } from '../examples/training.js';
import {
  mealPlanExample,
  nutritionTargetsExample,
  recipeExample,
  refuelGuidanceExample,
} from '../examples/nutrition.js';
import {
  groceryItemExample,
  groceryListExample,
  pantryItemExample,
  priceEstimateExample,
  priceObservationExample,
} from '../examples/grocery.js';
import { proposalExample } from '../examples/proposals.js';
import { weeklyReviewExample } from '../examples/review.js';

const jobId = '01936c8e-1c2a-7000-8000-000000000030';
const threadId = '01936c8e-1c2a-7000-8000-000000000022';
const messageId = '01936c8e-1c2a-7000-8000-000000000023';
const tokenId = '01936c8e-1c2a-7000-8000-000000000024';

const ok = { ok: true };
const jobAccepted = { jobId };
const refreshToken = 'refresh-token-example';

const connectionExample = {
  provider: 'oura',
  status: 'connected',
  available: true,
  connectMethod: 'oauth',
  attribution: null,
  policyNote: 'Not sent to AI unless you allow it.',
  connectedAt: '2026-12-01T09:00:00Z',
  lastSyncedAt: '2026-12-21T05:00:00Z',
};

const coachThreadExample = {
  id: threadId,
  userId: userExample.id,
  title: 'Half marathon block',
  createdAt: '2026-12-18T08:00:00Z',
  updatedAt: '2026-12-20T09:30:00Z',
};

const coachMessageExample = {
  id: messageId,
  threadId,
  role: 'assistant',
  content: 'For race week, keep the easy runs short.',
  createdAt: '2026-12-20T09:30:00Z',
};

const accessTokenExample = {
  id: tokenId,
  name: 'Training agent',
  scopes: ['read:training', 'read:recovery'],
  createdAt: '2026-12-10T04:00:00Z',
  lastUsedAt: '2026-12-20T21:00:00Z',
};

const jobExample = {
  id: jobId,
  kind: 'receipt_reading',
  status: 'succeeded',
  createdAt: '2026-12-20T03:00:00Z',
  startedAt: '2026-12-20T03:00:02Z',
  finishedAt: '2026-12-20T03:00:12Z',
  result: { observations: 1 },
};

const updatedPlannedWorkoutExample = {
  ...plannedWorkoutExample,
  status: 'done',
  completedWorkoutId: workoutExample.id,
};

const updatedMealPlanExample = {
  ...mealPlanExample,
  days: mealPlanExample.days.map((day, index) =>
    index === 0
      ? {
          ...day,
          meals: [
            ...day.meals,
            { slot: 'dinner' as const, recipeId: recipeExample.id, servings: 1 },
          ],
        }
      : day,
  ),
};

const goalCreateBody = {
  kind: goalExample.kind,
  title: goalExample.title,
  sport: goalExample.sport,
  targetDate: goalExample.targetDate,
  availability: goalExample.availability,
  constraints: goalExample.constraints,
};

const updatedGroceryListExample = {
  ...groceryListExample,
  retailer: 'new_world',
};

const updatedGroceryItemExample = {
  ...groceryItemExample,
  checked: true,
  version: groceryItemExample.version + 1,
};

const updatedPantryItemExample = {
  ...pantryItemExample,
  quantity: 500,
};

const priceObservationCreateBody = {
  name: priceObservationExample.name,
  brand: priceObservationExample.brand,
  barcode: priceObservationExample.barcode,
  retailer: priceObservationExample.retailer,
  storeName: priceObservationExample.storeName,
  packSize: priceObservationExample.packSize,
  packUnit: priceObservationExample.packUnit,
  priceCents: priceObservationExample.priceCents,
  unitPriceCents: priceObservationExample.unitPriceCents,
  unitPriceBasis: priceObservationExample.unitPriceBasis,
  memberPriceCents: priceObservationExample.memberPriceCents,
  multiBuy: priceObservationExample.multiBuy,
  isSpecial: priceObservationExample.isSpecial,
  validFrom: priceObservationExample.validFrom,
  validTo: priceObservationExample.validTo,
};

export interface RouteExample {
  readonly request?: {
    readonly params?: unknown;
    readonly query?: unknown;
    readonly body?: unknown;
  };
  readonly response?: unknown;
}

/** One valid request and response example per route that has one. */
export const ROUTE_EXAMPLES: Record<string, RouteExample> = {
  'request-otp': {
    request: { body: { email: userExample.email } },
    response: ok,
  },
  'verify-otp': {
    request: { body: { email: userExample.email, code: '482913' } },
    response: {
      accessToken: 'access-token-example',
      refreshToken,
      user: userExample,
    },
  },
  'refresh-token': {
    request: { body: { refreshToken } },
    response: { accessToken: 'access-token-example', refreshToken },
  },
  logout: {
    request: { body: { refreshToken } },
    response: ok,
  },

  'get-sign-in-methods': {
    response: { google: true, emailCode: false },
  },
  'start-google-sign-in': {
    request: { body: { codeChallenge: 'E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM' } },
    response: {
      authorizationUrl: 'https://example.test/google/authorize?state=example-state',
      state: 'example-state',
    },
  },
  'complete-google-sign-in': {
    request: {
      body: {
        code: 'one-time-code-example',
        codeVerifier: 'dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk',
      },
    },
    response: {
      accessToken: 'access-token-example',
      refreshToken,
      user: userExample,
    },
  },

  'get-me': {
    response: { user: userExample, profile: profileExample },
  },
  'update-me': {
    request: { body: { displayName: 'Alex Tane', energyUnit: 'kJ' } },
    response: { user: userExample, profile: profileExample },
  },
  'get-consent': { response: consentExample },
  'update-consent': {
    request: { body: { aiProcessing: true, aiSources: consentExample.aiSources } },
    response: consentExample,
  },
  'export-account': {
    response: {
      exportedAt: '2026-12-21T06:00:00Z',
      user: userExample,
      profile: profileExample,
      consent: consentExample,
      goals: [goalExample],
      workouts: [workoutExample],
      samples: [metricSampleExample],
      sleepSessions: [sleepSessionExample],
      dailySummaries: [dailySummaryExample],
      trainingPlans: [trainingPlanExample],
      mealPlans: [mealPlanExample],
      recipes: [recipeExample],
      groceryLists: [groceryListExample],
      pantryItems: [pantryItemExample],
      priceObservations: [priceObservationExample],
      proposals: [proposalExample],
    },
  },

  'get-ai-settings': {
    response: {
      provider: 'gemini',
      keySet: true,
      keyHint: 'WXYZ',
      source: 'personal',
      updatedAt: '2026-12-21T00:00:00Z',
    },
  },
  'update-ai-settings': {
    request: { body: { provider: 'gemini', apiKey: 'example-gemini-key-WXYZ' } },
    response: {
      provider: 'gemini',
      keySet: true,
      keyHint: 'WXYZ',
      source: 'personal',
      updatedAt: '2026-12-21T00:00:00Z',
    },
  },

  'list-goals': {
    request: { query: { limit: 20 } },
    response: { items: [goalExample], nextCursor: null },
  },
  'current-goal': {
    request: {},
    response: { goal: goalExample },
  },
  'create-goal': {
    request: { body: goalCreateBody },
    response: goalExample,
  },
  'update-goal': {
    request: {
      params: { id: goalExample.id },
      body: { title: goalExample.title, status: 'achieved', clear: ['targetDate'] },
    },
    response: { ...goalExample, targetDate: undefined, status: 'achieved' },
  },
  'delete-goal': {
    request: { params: { id: goalExample.id } },
  },

  'ingest-batch': {
    request: {
      body: {
        workouts: [workoutExample],
        samples: [metricSampleExample],
        sleep: [sleepSessionExample],
        deletions: [{ kind: 'sample', sourceRecordId: 'oura-sleep-hrv-2026-12-19' }],
      },
    },
    response: { workouts: 1, samples: 1, sleep: 1 },
  },
  'import-file': {
    request: {
      body: {
        filename: 'garmin-export.fit',
        format: 'fit',
        contentBase64: 'AAA=',
      },
    },
    response: jobAccepted,
  },

  'list-workouts': {
    request: {
      query: { from: '2026-12-01', to: '2026-12-21', limit: 50 },
    },
    response: { items: [workoutExample], nextCursor: null },
  },
  'get-workout': {
    request: { params: { id: workoutExample.id } },
    response: workoutExample,
  },
  'get-daily': {
    request: { query: { from: '2026-12-20', to: '2026-12-20' } },
    response: {
      from: '2026-12-20',
      to: '2026-12-20',
      days: [dailySummaryExample],
    },
  },
  'get-fitness-trend': {
    request: { query: { from: '2026-12-20', to: '2026-12-20' } },
    response: {
      from: '2026-12-20',
      to: '2026-12-20',
      days: [{ date: '2026-12-20', fitness: 42.5, fatigue: 61.25, form: -18.75 }],
    },
  },
  'get-weekly-review': {
    request: { query: { weekStart: weeklyReviewExample.weekStart } },
    response: weeklyReviewExample,
  },
  'get-training-insights': {
    response: {
      generatedAt: '2026-12-21T07:00:00Z',
      averageWeeklyLoad: 310,
      weeks: [{ weekStart: '2026-12-14', load: 320, plannedLoad: 320 }],
    },
  },

  'list-connections': {
    request: { query: { limit: 20 } },
    response: { items: [connectionExample], nextCursor: null },
  },
  'start-connection': {
    request: { params: { provider: 'oura' } },
    response: {
      authorizationUrl: 'https://example.test/oauth/authorize?state=example-state',
      state: 'example-state',
    },
  },
  'connection-callback': {
    request: {
      params: { provider: 'oura' },
      query: { code: 'authorization-code-example', state: 'example-state' },
    },
    response: connectionExample,
  },
  'set-connection-key': {
    request: { params: { provider: 'garmin' }, body: { apiKey: 'garmin-personal-key-example' } },
    response: {
      provider: 'garmin',
      status: 'connected',
      available: true,
      connectMethod: 'api_key',
      attribution: 'Garmin',
      policyNote:
        'Read with your own Garmin key, for your personal use. Not sent to AI unless you allow it, and never shared with outside agents.',
      connectedAt: '2026-12-21T05:00:00Z',
    },
  },
  'delete-connection': {
    request: { params: { provider: 'oura' } },
  },
  'provider-webhook': {
    request: {
      params: { provider: 'oura' },
      body: { event: 'sleep.updated', user_id: 'oura-user-1' },
    },
    response: ok,
  },

  'generate-training-plan': {
    request: { body: { goalId: goalExample.id } },
    response: jobAccepted,
  },
  'get-active-plan': { response: trainingPlanExample },
  'get-training-plan': {
    request: { params: { id: trainingPlanExample.id } },
    response: trainingPlanExample,
  },
  'stop-training-plan': {
    request: { params: { id: trainingPlanExample.id } },
    response: { ok: true },
  },
  'get-planned-workout-move-options': {
    request: { params: { id: trainingPlanExample.id, workoutId: plannedWorkoutExample.id } },
    response: {
      workoutId: plannedWorkoutExample.id,
      date: plannedWorkoutExample.date,
      dates: ['2026-12-22', '2026-12-24'],
    },
  },
  'update-planned-workout': {
    request: {
      params: { id: trainingPlanExample.id, workoutId: plannedWorkoutExample.id },
      body: { status: 'done', completedWorkoutId: workoutExample.id },
    },
    response: updatedPlannedWorkoutExample,
  },

  'get-nutrition-targets': {
    request: { query: { from: '2026-12-21', to: '2026-12-21' } },
    response: {
      from: '2026-12-21',
      to: '2026-12-21',
      targets: [nutritionTargetsExample],
    },
  },
  'generate-meal-plan': {
    request: { body: { weekStart: mealPlanExample.weekStart } },
    response: jobAccepted,
  },
  'get-current-meal-plan': { response: mealPlanExample },
  'get-refuel': { response: refuelGuidanceExample },
  'get-next-meal-plan': {
    response: {
      ...mealPlanExample,
      id: '01936c8e-1c2a-7000-8000-000000000019',
      weekStart: '2026-12-28',
      days: mealPlanExample.days.map((day) => ({ ...day, date: '2026-12-28' })),
    },
  },
  'update-meal-plan': {
    request: {
      params: { id: mealPlanExample.id },
      body: {
        date: '2026-12-21',
        slot: 'dinner',
        recipeId: recipeExample.id,
        servings: 1,
      },
    },
    response: updatedMealPlanExample,
  },
  'get-recipe': {
    request: { params: { id: recipeExample.id } },
    response: recipeExample,
  },
  'list-recipes': {
    request: { query: { tag: 'breakfast', limit: 20 } },
    response: { items: [recipeExample], nextCursor: null },
  },

  'list-grocery-lists': {
    request: { query: { limit: 20 } },
    response: { items: [groceryListExample], nextCursor: null },
  },
  'create-grocery-list': {
    request: {
      body: {
        title: groceryListExample.title,
        mealPlanId: mealPlanExample.id,
        retailer: groceryListExample.retailer,
        mealPlan: mealPlanExample,
        recipes: [recipeExample],
      },
    },
    response: groceryListExample,
  },
  'get-grocery-list': {
    request: { params: { id: groceryListExample.id } },
    response: groceryListExample,
  },
  'update-grocery-list': {
    request: {
      params: { id: groceryListExample.id },
      body: { retailer: 'new_world' },
    },
    response: updatedGroceryListExample,
  },
  'update-grocery-item': {
    request: {
      params: { id: groceryListExample.id, itemId: groceryItemExample.id },
      body: { checked: true, version: groceryItemExample.version },
    },
    response: updatedGroceryItemExample,
  },
  'get-grocery-estimate': {
    request: { params: { id: groceryListExample.id }, query: { retailer: 'woolworths_nz' } },
    response: {
      listId: groceryListExample.id,
      totalCents: priceEstimateExample.cents,
      items: [
        {
          itemId: groceryItemExample.id,
          estimate: priceEstimateExample,
          ageDays: 9,
        },
      ],
      retailers: [
        {
          retailer: 'woolworths_nz',
          totalCents: priceEstimateExample.cents,
          pricedCount: 1,
          estimatedCount: 0,
          noPriceCount: 0,
          counts: { ownPrice: 1, feed: 0, nationalAverage: 0, none: 0 },
          items: [
            {
              itemId: groceryItemExample.id,
              estimate: priceEstimateExample,
              ageDays: 9,
            },
          ],
        },
      ],
    },
  },
  'list-pantry': {
    request: { query: { limit: 20 } },
    response: { items: [pantryItemExample], nextCursor: null },
  },
  'create-pantry-item': {
    request: {
      body: {
        name: pantryItemExample.name,
        quantity: pantryItemExample.quantity,
        unit: pantryItemExample.unit,
        expiresOn: pantryItemExample.expiresOn,
      },
    },
    response: pantryItemExample,
  },
  'update-pantry-item': {
    request: {
      params: { id: pantryItemExample.id },
      body: { quantity: 500 },
    },
    response: updatedPantryItemExample,
  },
  'delete-pantry-item': {
    request: { params: { id: pantryItemExample.id } },
  },
  'create-price': {
    request: { body: priceObservationCreateBody },
    response: priceObservationExample,
  },
  'scan-receipt': {
    request: {
      body: { imageBase64: 'iVBORw0KGgo=', mediaType: 'image/png' },
    },
    response: jobAccepted,
  },
  'list-retailers': {
    request: { query: { limit: 20 } },
    response: {
      items: [
        {
          id: 'woolworths_nz',
          displayName: 'Woolworths NZ',
          hasMemberPricing: true,
          searchUrlTemplate: 'https://www.woolworths.co.nz/shop/searchproducts?search={query}',
        },
        {
          id: 'paknsave',
          displayName: "PAK'nSAVE",
          hasMemberPricing: false,
          searchUrlTemplate: 'https://www.paknsave.co.nz/shop/search?pg=1&q={query}',
        },
        {
          id: 'new_world',
          displayName: 'New World',
          hasMemberPricing: true,
          searchUrlTemplate: 'https://www.newworld.co.nz/shop/search?pg=1&q={query}',
        },
      ],
      nextCursor: null,
    },
  },

  'list-coach-threads': {
    request: { query: { limit: 20 } },
    response: { items: [coachThreadExample], nextCursor: null },
  },
  'create-coach-thread': {
    request: { body: { title: coachThreadExample.title } },
    response: coachThreadExample,
  },
  'get-coach-thread': {
    request: { params: { id: threadId } },
    response: { ...coachThreadExample, messages: [coachMessageExample] },
  },
  'send-coach-message': {
    request: {
      params: { id: threadId },
      body: { content: 'How should I taper for race week?' },
    },
    response: [
      {
        type: 'text_delta',
        delta: 'For race week, keep the easy runs short.',
      },
      {
        type: 'tool_activity',
        tool: 'get_active_plan',
        status: 'completed',
        summary: 'Read the active plan',
      },
      { type: 'proposal', proposal: proposalExample },
      { type: 'done', messageId },
    ],
  },
  'list-proposals': {
    request: { query: { status: 'pending', limit: 20 } },
    response: { items: [proposalExample], nextCursor: null },
  },
  'accept-proposal': {
    request: { params: { id: proposalExample.id } },
    response: { ...proposalExample, status: 'accepted' },
  },
  'reject-proposal': {
    request: {
      params: { id: proposalExample.id },
      body: { reason: 'Too much volume next week' },
    },
    response: { ...proposalExample, status: 'rejected' },
  },

  'list-access-tokens': {
    request: { query: { limit: 20 } },
    response: { items: [accessTokenExample], nextCursor: null },
  },
  'create-access-token': {
    request: {
      body: { name: accessTokenExample.name, scopes: accessTokenExample.scopes },
    },
    response: { token: accessTokenExample, secret: 'fsk_example_secret' },
  },
  'delete-access-token': {
    request: { params: { id: accessTokenExample.id } },
  },
  mcp: {
    request: {
      body: {
        jsonrpc: '2.0',
        id: 1,
        method: 'tools/call',
        params: { name: 'get_training_summary', arguments: {} },
      },
    },
    response: {
      jsonrpc: '2.0',
      id: 1,
      result: {
        content: [{ type: 'text', text: 'You ran 10 km on 20/12/2026.' }],
      },
    },
  },

  healthz: { response: { status: 'ok' } },
  readyz: { response: { status: 'ok' } },
  openapi: {
    response: {
      openapi: '3.1.0',
      info: { title: 'Fuelstride API', version: '0.5.0' },
      paths: {},
    },
  },
  'get-job': {
    request: { params: { id: jobExample.id } },
    response: jobExample,
  },
};
