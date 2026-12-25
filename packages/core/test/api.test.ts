import { z } from 'zod';
import { describe, expect, it } from 'vitest';

import {
  AccountExportResponseSchema,
  AccessTokenCreateBodySchema,
  AccessTokenScopeSchema,
  AuthTokensSchema,
  CoachDoneEventSchema,
  CoachErrorEventSchema,
  CoachProposalEventSchema,
  CoachStreamEventSchema,
  CoachStreamEventsSchema,
  CoachTextDeltaEventSchema,
  CoachThreadCreateBodySchema,
  CoachThreadDetailSchema,
  CoachToolActivityEventSchema,
  ConnectionCallbackQuerySchema,
  ConnectionSchema,
  ConnectionStartResponseSchema,
  DailyQuerySchema,
  GenerateMealPlanBodySchema,
  GeneratePlanBodySchema,
  GoalCreateBodySchema,
  GoalUpdateBodySchema,
  GroceryItemUpdateBodySchema,
  GroceryListCreateBodySchema,
  GroceryListUpdateBodySchema,
  HealthResponseSchema,
  ImportFileBodySchema,
  IngestBatchBodySchema,
  IngestBatchHeadersSchema,
  JobSchema,
  LogoutBodySchema,
  McpErrorSchema,
  McpRequestSchema,
  McpResponseSchema,
  MeResponseSchema,
  NutritionTargetsQuerySchema,
  OkResponseSchema,
  OpenApiDocumentSchema,
  PaginationQuerySchema,
  PantryItemCreateBodySchema,
  PantryItemUpdateBodySchema,
  PriceObservationCreateBodySchema,
  ReadyResponseSchema,
  ReceiptScanBodySchema,
  RefreshTokenBodySchema,
  RejectProposalBodySchema,
  RequestOtpBodySchema,
  ROUTE_EXAMPLES,
  UpdateConsentBodySchema,
  UpdateMeBodySchema,
  UpdateMealPlanBodySchema,
  UpdatePlannedWorkoutBodySchema,
  VerifyOtpBodySchema,
  VerifyOtpResponseSchema,
  WebhookBodySchema,
  WorkoutListQuerySchema,
  apiSchemaName,
  buildOpenApiDocument,
  routeRequestSchema,
  toPascalCase,
  type Page,
} from '../src/index.js';
import {
  goalExample,
  mealPlanExample,
  metricSampleExample,
  pantryItemExample,
  priceObservationExample,
  profileExample,
  proposalExample,
  sleepSessionExample,
  userExample,
  workoutExample,
} from '../src/index.js';
import { accepts, rejects } from './helpers.js';

const emptyRequestRoute = {
  name: 'healthz',
  tag: 'System',
  method: 'GET',
  path: '/healthz',
  auth: 'none',
  request: {},
  response: { status: 200, description: 'Process is alive', schema: HealthResponseSchema },
  errors: ['internal_error'],
} as const;

describe('API common schemas', () => {
  it('validates pagination query and page envelopes', () => {
    accepts(PaginationQuerySchema, {});
    accepts(PaginationQuerySchema, { cursor: 'cursor-1', limit: 100 });
    rejects(PaginationQuerySchema, { limit: 0 });
    rejects(PaginationQuerySchema, { limit: 101 });
    rejects(PaginationQuerySchema, { cursor: '' });
    rejects(PaginationQuerySchema, { extra: true });
    const page: Page<{ id: string }> = { items: [{ id: 'a' }], nextCursor: null };
    expect(page.nextCursor).toBeNull();
  });

  it('validates health, readiness, ok and openapi responses', () => {
    accepts(HealthResponseSchema, { status: 'ok' });
    rejects(HealthResponseSchema, { status: 'ready' });
    accepts(ReadyResponseSchema, { status: 'ok' });
    accepts(ReadyResponseSchema, { status: 'unavailable' });
    rejects(ReadyResponseSchema, { status: 'down' });
    accepts(OkResponseSchema, { ok: true });
    rejects(OkResponseSchema, { ok: false });
    accepts(OpenApiDocumentSchema, {
      openapi: '3.1.0',
      info: { title: 'Fuelstride API', version: '0.5.0' },
      paths: {},
      extra: true,
    });
    rejects(OpenApiDocumentSchema, { openapi: '3.0.0', info: {}, paths: {} });
    rejects(OpenApiDocumentSchema, { openapi: '3.1.0', info: {} });
  });

  it('validates jobs', () => {
    accepts(JobSchema, {
      id: '01936c8e-1c2a-7000-8000-000000000030',
      kind: 'receipt_reading',
      status: 'queued',
      createdAt: '2026-12-20T03:00:00Z',
    });
    accepts(JobSchema, {
      id: '01936c8e-1c2a-7000-8000-000000000030',
      kind: 'receipt_reading',
      status: 'failed',
      createdAt: '2026-12-20T03:00:00Z',
      error: { code: 'upstream_error', message: 'The receipt could not be read' },
    });
    rejects(JobSchema, {
      id: '01936c8e-1c2a-7000-8000-000000000030',
      kind: 'receipt_reading',
      status: 'paused',
      createdAt: '2026-12-20T03:00:00Z',
    });
  });
});

describe('API auth and account schemas', () => {
  it('validates auth request and response bodies', () => {
    accepts(RequestOtpBodySchema, { email: userExample.email });
    rejects(RequestOtpBodySchema, { email: 'not-an-email' });
    accepts(VerifyOtpBodySchema, { email: userExample.email, code: '123456' });
    rejects(VerifyOtpBodySchema, { email: userExample.email, code: '12345' });
    rejects(VerifyOtpBodySchema, { email: userExample.email, code: 'abcdef' });
    accepts(RefreshTokenBodySchema, { refreshToken: 'token' });
    rejects(RefreshTokenBodySchema, { refreshToken: '' });
    accepts(LogoutBodySchema, { refreshToken: 'token' });
    rejects(LogoutBodySchema, {});
    accepts(AuthTokensSchema, { accessToken: 'access', refreshToken: 'refresh' });
    rejects(AuthTokensSchema, { accessToken: 'access' });
    accepts(VerifyOtpResponseSchema, {
      accessToken: 'access',
      refreshToken: 'refresh',
      user: userExample,
    });
    rejects(VerifyOtpResponseSchema, { accessToken: 'access', refreshToken: 'refresh' });
  });

  it('validates account updates, consent and exports', () => {
    accepts(UpdateMeBodySchema, { displayName: 'Alex Tane' });
    accepts(UpdateMeBodySchema, { energyUnit: 'kcal' });
    rejects(UpdateMeBodySchema, {});
    rejects(UpdateMeBodySchema, { displayName: '' });
    rejects(UpdateMeBodySchema, { extra: true });
    accepts(UpdateConsentBodySchema, {
      aiProcessing: true,
      aiSources: ['apple_health', 'oura'],
    });
    rejects(UpdateConsentBodySchema, { aiProcessing: true, aiSources: ['not_a_source'] });
    accepts(MeResponseSchema, { user: userExample, profile: profileExample });
    accepts(AccountExportResponseSchema, ROUTE_EXAMPLES['export-account']!.response);
    rejects(AccountExportResponseSchema, {
      ...(ROUTE_EXAMPLES['export-account']!.response as Record<string, unknown>),
      goals: 'none',
    });
  });
});

describe('API goals, ingest and data schemas', () => {
  it('validates goal filters and writes', () => {
    const body = {
      kind: goalExample.kind,
      title: goalExample.title,
      sport: goalExample.sport,
      targetDate: goalExample.targetDate,
      availability: goalExample.availability,
      constraints: goalExample.constraints,
    };
    accepts(GoalCreateBodySchema, body);
    rejects(GoalCreateBodySchema, { ...body, availability: { daysPerWeek: 8, minutesPerDay: [] } });
    accepts(GoalUpdateBodySchema, { status: 'achieved' });
    rejects(GoalUpdateBodySchema, {});
    rejects(GoalUpdateBodySchema, { title: '' });
  });

  it('validates ingest batches and file imports', () => {
    accepts(IngestBatchBodySchema, { workouts: [workoutExample] });
    accepts(IngestBatchBodySchema, { samples: [metricSampleExample] });
    accepts(IngestBatchBodySchema, { sleep: [sleepSessionExample] });
    accepts(IngestBatchBodySchema, {
      deletions: [{ kind: 'workout', sourceRecordId: 'hk-workout-1' }],
    });
    rejects(IngestBatchBodySchema, {});
    rejects(IngestBatchBodySchema, { deletions: [{ kind: 'meal', sourceRecordId: 'x' }] });
    accepts(IngestBatchHeadersSchema, { 'Idempotency-Key': 'batch-1' });
    rejects(IngestBatchHeadersSchema, { 'Idempotency-Key': '' });
    rejects(IngestBatchBodySchema, { workouts: [], samples: [] });
    const manySamples = Array.from({ length: 250 }, () => metricSampleExample);
    const manySleep = Array.from({ length: 251 }, () => sleepSessionExample);
    rejects(IngestBatchBodySchema, { samples: manySamples, sleep: manySleep });
    rejects(IngestBatchBodySchema, {
      samples: Array.from({ length: 500 }, () => metricSampleExample),
      deletions: [{ kind: 'sample', sourceRecordId: 'x' }],
    });
    rejects(IngestBatchBodySchema, { samples: [], extra: true });
    accepts(ImportFileBodySchema, {
      filename: 'ride.gpx',
      format: 'gpx',
      contentBase64: 'AAA=',
    });
    rejects(ImportFileBodySchema, {
      filename: 'ride.json',
      format: 'json',
      contentBase64: 'AAA=',
    });
    rejects(ImportFileBodySchema, {
      filename: 'ride.fit',
      format: 'fit',
      contentBase64: '',
    });
  });

  it('validates date ranges and workout filters', () => {
    accepts(WorkoutListQuerySchema, {});
    accepts(WorkoutListQuerySchema, {
      from: '2026-12-01',
      to: '2026-12-21',
      source: 'garmin',
      sport: 'run',
      cursor: 'a',
      limit: 10,
    });
    rejects(WorkoutListQuerySchema, { from: '2026-12-21', to: '2026-12-01' });
    rejects(WorkoutListQuerySchema, { limit: 101 });
    rejects(WorkoutListQuerySchema, { source: 'unknown' });
    accepts(DailyQuerySchema, { from: '2026-12-21', to: '2026-12-21' });
    rejects(DailyQuerySchema, { from: '2026-12-22', to: '2026-12-21' });
    rejects(DailyQuerySchema, { from: '21/12/2026', to: '2026-12-21' });
  });
});

describe('API connection schemas', () => {
  it('validates connection payloads and callbacks', () => {
    const connection = ROUTE_EXAMPLES['connection-callback']!.response;
    accepts(ConnectionSchema, connection);
    rejects(ConnectionSchema, {
      ...(connection as Record<string, unknown>),
      status: 'available',
    });
    accepts(ConnectionStartResponseSchema, {
      authorizationUrl: 'https://example.test/authorize',
      state: 'state',
    });
    rejects(ConnectionStartResponseSchema, { authorizationUrl: 'not a url', state: 'x' });
    accepts(ConnectionCallbackQuerySchema, { code: 'code', state: 'state' });
    accepts(ConnectionCallbackQuerySchema, { error: 'access_denied', state: 'state' });
    accepts(ConnectionCallbackQuerySchema, {
      code: 'code',
      state: 'state',
      scope: 'sleep readiness',
      authuser: '0',
      session_state: 'opaque',
    });
    rejects(ConnectionCallbackQuerySchema, { state: 'state' });
    accepts(WebhookBodySchema, { event: 'sleep.updated', value: 1 });
  });
});

describe('API training, nutrition and grocery schemas', () => {
  it('validates training plan requests and workout updates', () => {
    accepts(GeneratePlanBodySchema, { goalId: goalExample.id });
    rejects(GeneratePlanBodySchema, { goalId: 'not-a-uuid' });
    accepts(UpdatePlannedWorkoutBodySchema, { status: 'done' });
    accepts(UpdatePlannedWorkoutBodySchema, { date: '2026-12-23' });
    accepts(UpdatePlannedWorkoutBodySchema, { completedWorkoutId: workoutExample.id });
    rejects(UpdatePlannedWorkoutBodySchema, {});
  });

  it('validates nutrition requests', () => {
    accepts(NutritionTargetsQuerySchema, { from: '2026-12-20', to: '2026-12-21' });
    rejects(NutritionTargetsQuerySchema, { from: '2026-12-21', to: '2026-12-20' });
    accepts(GenerateMealPlanBodySchema, { weekStart: mealPlanExample.weekStart });
    rejects(GenerateMealPlanBodySchema, { weekStart: '21/12/2026' });
    accepts(UpdateMealPlanBodySchema, {
      date: '2026-12-21',
      slot: 'dinner',
      recipeId: proposalExample.id,
    });
    accepts(UpdateMealPlanBodySchema, {
      date: '2026-12-21',
      slot: 'lunch',
      servings: 2,
    });
    rejects(UpdateMealPlanBodySchema, { date: '2026-12-21', slot: 'lunch' });
  });

  it('validates grocery list, item and pantry writes', () => {
    accepts(GroceryListCreateBodySchema, { title: 'Week of 21/12/2026' });
    rejects(GroceryListCreateBodySchema, { title: '' });
    accepts(GroceryListUpdateBodySchema, { retailer: 'paknsave' });
    rejects(GroceryListUpdateBodySchema, {});
    accepts(GroceryItemUpdateBodySchema, { checked: true, version: 1 });
    accepts(GroceryItemUpdateBodySchema, { quantity: 2, version: 1 });
    rejects(GroceryItemUpdateBodySchema, {});
    rejects(GroceryItemUpdateBodySchema, { checked: true });
    rejects(GroceryItemUpdateBodySchema, { quantity: 0, version: 1 });
    accepts(PantryItemCreateBodySchema, {
      name: pantryItemExample.name,
      quantity: pantryItemExample.quantity,
      unit: pantryItemExample.unit,
    });
    rejects(PantryItemCreateBodySchema, { name: 'Oats', quantity: -1, unit: 'g' });
    accepts(PantryItemUpdateBodySchema, { quantity: 500 });
    rejects(PantryItemUpdateBodySchema, {});
  });

  it('validates price observations and receipt scans', () => {
    const body = {
      name: priceObservationExample.name,
      retailer: priceObservationExample.retailer,
      packSize: priceObservationExample.packSize,
      packUnit: priceObservationExample.packUnit,
      priceCents: priceObservationExample.priceCents,
      unitPriceCents: priceObservationExample.unitPriceCents,
      unitPriceBasis: priceObservationExample.unitPriceBasis,
      isSpecial: priceObservationExample.isSpecial,
      validFrom: '2026-12-16',
      validTo: '2026-12-22',
    };
    accepts(PriceObservationCreateBodySchema, body);
    accepts(PriceObservationCreateBodySchema, {
      name: 'Oats',
      retailer: 'other',
      packSize: 1,
      packUnit: 'kg',
      priceCents: 100,
      unitPriceCents: 100,
      unitPriceBasis: 'kg',
      isSpecial: false,
    });
    rejects(PriceObservationCreateBodySchema, { ...body, validTo: '2026-12-15' });
    rejects(PriceObservationCreateBodySchema, {
      ...body,
      multiBuy: { quantity: 1, totalCents: 100 },
    });
    accepts(ReceiptScanBodySchema, { imageBase64: 'AAA=', mediaType: 'image/png' });
    rejects(ReceiptScanBodySchema, { imageBase64: 'AAA=', mediaType: 'image/gif' });
  });
});

describe('API coach schemas', () => {
  it('validates threads and the streamed event union', () => {
    accepts(CoachThreadCreateBodySchema, {});
    accepts(CoachThreadCreateBodySchema, { title: 'Half marathon block' });
    rejects(CoachThreadCreateBodySchema, { title: '' });
    accepts(CoachStreamEventSchema, { type: 'text_delta', delta: 'Keep going.' });
    accepts(CoachStreamEventSchema, {
      type: 'tool_activity',
      tool: 'get_active_plan',
      status: 'started',
    });
    accepts(CoachStreamEventSchema, {
      type: 'tool_activity',
      tool: 'get_active_plan',
      status: 'completed',
      summary: 'Read the active plan',
    });
    accepts(CoachStreamEventSchema, { type: 'proposal', proposal: proposalExample });
    accepts(CoachStreamEventSchema, {
      type: 'done',
      messageId: '01936c8e-1c2a-7000-8000-000000000023',
    });
    accepts(CoachStreamEventSchema, {
      type: 'error',
      error: { code: 'upstream_error', message: 'The coach could not finish the reply' },
    });
    rejects(CoachStreamEventSchema, { type: 'text_delta', delta: '' });
    rejects(CoachStreamEventSchema, { type: 'text_delta', delta: 'x', extra: true });
    rejects(CoachStreamEventSchema, { type: 'unknown' });
    rejects(CoachStreamEventSchema, { type: 'done', messageId: 'nope' });
    rejects(CoachStreamEventSchema, { type: 'error', error: { code: 'teapot', message: 'x' } });
    accepts(CoachStreamEventsSchema, ROUTE_EXAMPLES['send-coach-message']!.response);
    rejects(CoachStreamEventsSchema, []);
    accepts(CoachTextDeltaEventSchema, { type: 'text_delta', delta: 'Hi' });
    accepts(CoachToolActivityEventSchema, { type: 'tool_activity', tool: 'x', status: 'started' });
    accepts(CoachProposalEventSchema, { type: 'proposal', proposal: proposalExample });
    accepts(CoachDoneEventSchema, {
      type: 'done',
      messageId: '01936c8e-1c2a-7000-8000-000000000023',
    });
    accepts(CoachErrorEventSchema, {
      type: 'error',
      error: { code: 'internal_error', message: 'Nope' },
    });
    accepts(CoachThreadDetailSchema, ROUTE_EXAMPLES['get-coach-thread']!.response);
    rejects(CoachThreadDetailSchema, {
      ...(ROUTE_EXAMPLES['get-coach-thread']!.response as object),
      messages: 'none',
    });
    accepts(RejectProposalBodySchema, {});
    accepts(RejectProposalBodySchema, { reason: 'Too much volume' });
    rejects(RejectProposalBodySchema, { reason: '' });
  });
});

describe('API agent schemas', () => {
  it('validates personal access tokens', () => {
    accepts(AccessTokenScopeSchema, 'read:training');
    rejects(AccessTokenScopeSchema, 'write:training');
    accepts(AccessTokenCreateBodySchema, {
      name: 'Training agent',
      scopes: ['read:training', 'read:recovery'],
    });
    rejects(AccessTokenCreateBodySchema, { name: 'Agent', scopes: [] });
    rejects(AccessTokenCreateBodySchema, { name: '', scopes: ['read:training'] });
  });

  it('validates MCP JSON-RPC requests and responses', () => {
    accepts(McpRequestSchema, { jsonrpc: '2.0', method: 'initialize' });
    accepts(McpRequestSchema, {
      jsonrpc: '2.0',
      id: 'a',
      method: 'tools/call',
      params: { name: 'get_training_summary', arguments: {} },
    });
    rejects(McpRequestSchema, { jsonrpc: '1.0', method: 'initialize' });
    rejects(McpRequestSchema, { jsonrpc: '2.0' });
    accepts(McpResponseSchema, { jsonrpc: '2.0', id: 1, result: { ok: true } });
    accepts(McpResponseSchema, {
      jsonrpc: '2.0',
      id: null,
      error: { code: -32601, message: 'Method not found' },
    });
    rejects(McpResponseSchema, { jsonrpc: '2.0', id: 1 });
    accepts(McpErrorSchema, {
      code: -32602,
      message: 'Invalid params',
      data: { field: 'name' },
    });
  });
});

describe('contract helpers', () => {
  it('turns route names into PascalCase request schema names', () => {
    expect(toPascalCase('list-goals')).toBe('ListGoals');
    expect(toPascalCase('list--goals')).toBe('ListGoals');
    expect(toPascalCase('mcp')).toBe('Mcp');
  });

  it('returns no request envelope for a route with no request parts', () => {
    expect(routeRequestSchema(emptyRequestRoute)).toBeUndefined();
  });

  it('refuses to name an unregistered schema', () => {
    expect(() => apiSchemaName(z.strictObject({ unknown: z.string() }))).toThrow(
      'Schema is not registered in API_SCHEMAS',
    );
  });

  it('builds the OpenAPI document through the public API', () => {
    const document = buildOpenApiDocument();
    expect(document.openapi).toBe('3.1.0');
  });
});
