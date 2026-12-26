import { z } from 'zod';

import type { ErrorCode } from '../errors.js';
import { ConsentSchema, GoalSchema } from '../schemas/identity.js';
import { WorkoutSchema } from '../schemas/health.js';
import { PlannedWorkoutSchema, TrainingPlanSchema } from '../schemas/training.js';
import { MealPlanSchema, RecipeSchema, RefuelGuidanceSchema } from '../schemas/nutrition.js';
import { WeeklyReviewSchema } from '../schemas/review.js';
import {
  GroceryItemSchema,
  GroceryListSchema,
  PantryItemSchema,
  PriceObservationSchema,
} from '../schemas/grocery.js';
import { ProposalSchema } from '../schemas/proposals.js';
import {
  RequestOtpBodySchema,
  VerifyOtpBodySchema,
  VerifyOtpResponseSchema,
  AuthTokensSchema,
  RefreshTokenBodySchema,
  LogoutBodySchema,
  SignInMethodsResponseSchema,
  StartGoogleSignInBodySchema,
  StartGoogleSignInResponseSchema,
  CompleteGoogleSignInBodySchema,
} from './auth.js';
import {
  AccountExportResponseSchema,
  MeResponseSchema,
  UpdateConsentBodySchema,
  UpdateMeBodySchema,
} from './account.js';
import { AiSettingsResponseSchema, UpdateAiSettingsBodySchema } from './settings.js';
import {
  GoalCreateBodySchema,
  GoalCurrentResponseSchema,
  GoalListQuerySchema,
  GoalListResponseSchema,
  GoalParamsSchema,
  GoalUpdateBodySchema,
} from './goals.js';
import {
  ImportFileBodySchema,
  IngestBatchBodySchema,
  IngestBatchHeadersSchema,
  IngestBatchResponseSchema,
} from './ingest.js';
import {
  DailyQuerySchema,
  DailyResponseSchema,
  FitnessTrendResponseSchema,
  TrainingInsightsResponseSchema,
  WeeklyReviewQuerySchema,
  WorkoutListQuerySchema,
  WorkoutListResponseSchema,
} from './data.js';
import {
  ConnectionCallbackQuerySchema,
  ConnectionListQuerySchema,
  ConnectionListResponseSchema,
  ConnectionSchema,
  ConnectionStartResponseSchema,
  ConnectionKeyBodySchema,
  ProviderParamsSchema,
  WebhookBodySchema,
} from './connections.js';
import {
  GeneratePlanBodySchema,
  PlannedWorkoutMoveOptionsResponseSchema,
  PlannedWorkoutParamsSchema,
  TrainingPlanParamsSchema,
  UpdatePlannedWorkoutBodySchema,
} from './training.js';
import {
  GenerateMealPlanBodySchema,
  MealPlanParamsSchema,
  NutritionTargetsQuerySchema,
  NutritionTargetsResponseSchema,
  RecipeListQuerySchema,
  RecipeListResponseSchema,
  RecipeParamsSchema,
  UpdateMealPlanBodySchema,
} from './nutrition.js';
import {
  GroceryItemParamsSchema,
  GroceryItemUpdateBodySchema,
  GroceryListCreateBodySchema,
  GroceryListEstimateQuerySchema,
  GroceryListEstimateResponseSchema,
  GroceryListParamsSchema,
  GroceryListQuerySchema,
  GroceryListUpdateBodySchema,
  GroceryListsResponseSchema,
  PantryItemCreateBodySchema,
  PantryItemUpdateBodySchema,
  PantryListResponseSchema,
  PriceObservationCreateBodySchema,
  ReceiptScanBodySchema,
  RetailerListResponseSchema,
} from './grocery.js';
import {
  CoachStreamEventsSchema,
  CoachThreadCreateBodySchema,
  CoachThreadDetailSchema,
  CoachThreadListResponseSchema,
  CoachThreadParamsSchema,
  CoachThreadSchema,
  ProposalListQuerySchema,
  ProposalListResponseSchema,
  ProposalParamsSchema,
  RejectProposalBodySchema,
  SendCoachMessageBodySchema,
} from './coach.js';
import {
  AccessTokenCreateBodySchema,
  AccessTokenCreateResponseSchema,
  AccessTokenListQuerySchema,
  AccessTokenListResponseSchema,
  AccessTokenParamsSchema,
  McpRequestSchema,
  McpResponseSchema,
} from './agents.js';
import {
  HealthResponseSchema,
  IdParamsSchema,
  JobAcceptedResponseSchema,
  JobSchema,
  OkResponseSchema,
  OpenApiDocumentSchema,
  PaginationQuerySchema,
  ReadyResponseSchema,
} from './common.js';

export type HttpMethod = 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE';
export type RouteAuth = 'none' | 'session' | 'access_token' | 'webhook_signature';

export interface RouteRequest {
  readonly params?: z.ZodType;
  readonly query?: z.ZodType;
  readonly body?: z.ZodType;
  readonly headers?: z.ZodType;
}

export interface RouteResponse {
  readonly status: number;
  readonly description: string;
  readonly schema?: z.ZodType;
  readonly contentType?: string;
}

export interface RouteDefinition {
  readonly name: string;
  readonly tag: string;
  readonly method: HttpMethod;
  readonly path: string;
  readonly auth: RouteAuth;
  readonly request: RouteRequest;
  readonly response: RouteResponse;
  readonly errors: readonly ErrorCode[];
}

const NONE: RouteRequest = {};

const SESSION_ERRORS: readonly ErrorCode[] = ['rate_limited', 'unauthorized', 'internal_error'];
const READ_ERRORS: readonly ErrorCode[] = [
  'validation_error',
  'rate_limited',
  'unauthorized',
  'internal_error',
];
const WRITE_ERRORS: readonly ErrorCode[] = [
  'validation_error',
  'rate_limited',
  'unauthorized',
  'not_found',
  'internal_error',
];
const AI_ERRORS: readonly ErrorCode[] = [
  'validation_error',
  'unauthorized',
  'consent_required',
  'feature_unavailable',
  'rate_limited',
  'internal_error',
];

export const ROUTES: readonly RouteDefinition[] = [
  // Auth
  {
    name: 'request-otp',
    tag: 'Auth',
    method: 'POST',
    path: '/v1/auth/otp/request',
    auth: 'none',
    request: { body: RequestOtpBodySchema },
    response: {
      status: 202,
      description: 'One-time code sent if the address is registered',
      schema: OkResponseSchema,
    },
    errors: [
      'validation_error',
      'rate_limited',
      'feature_unavailable',
      'upstream_error',
      'internal_error',
    ],
  },
  {
    name: 'verify-otp',
    tag: 'Auth',
    method: 'POST',
    path: '/v1/auth/otp/verify',
    auth: 'none',
    request: { body: VerifyOtpBodySchema },
    response: {
      status: 200,
      description: 'Signed in with an access token, refresh token and user',
      schema: VerifyOtpResponseSchema,
    },
    errors: ['validation_error', 'unauthorized', 'rate_limited', 'internal_error'],
  },
  {
    name: 'refresh-token',
    tag: 'Auth',
    method: 'POST',
    path: '/v1/auth/refresh',
    auth: 'none',
    request: { body: RefreshTokenBodySchema },
    response: {
      status: 200,
      description: 'Rotated access and refresh tokens',
      schema: AuthTokensSchema,
    },
    errors: ['validation_error', 'unauthorized', 'rate_limited', 'internal_error'],
  },
  {
    name: 'logout',
    tag: 'Auth',
    method: 'POST',
    path: '/v1/auth/logout',
    auth: 'none',
    request: { body: LogoutBodySchema },
    response: {
      status: 200,
      description: 'Refresh token family revoked',
      schema: OkResponseSchema,
    },
    errors: ['validation_error', 'unauthorized', 'rate_limited', 'internal_error'],
  },

  {
    name: 'get-sign-in-methods',
    tag: 'Auth',
    method: 'GET',
    path: '/v1/auth/methods',
    auth: 'none',
    request: NONE,
    response: {
      status: 200,
      description: 'The ways to sign in this server has switched on',
      schema: SignInMethodsResponseSchema,
    },
    errors: ['rate_limited', 'internal_error'],
  },
  {
    name: 'start-google-sign-in',
    tag: 'Auth',
    method: 'POST',
    path: '/v1/auth/google/start',
    auth: 'none',
    request: { body: StartGoogleSignInBodySchema },
    response: {
      status: 200,
      description: 'The Google address to open and the state to expect back',
      schema: StartGoogleSignInResponseSchema,
    },
    errors: ['validation_error', 'rate_limited', 'feature_unavailable', 'internal_error'],
  },
  {
    name: 'complete-google-sign-in',
    tag: 'Auth',
    method: 'POST',
    path: '/v1/auth/google/complete',
    auth: 'none',
    request: { body: CompleteGoogleSignInBodySchema },
    response: {
      status: 200,
      description: 'Signed in with an access token, refresh token and user',
      schema: VerifyOtpResponseSchema,
    },
    errors: [
      'validation_error',
      'unauthorized',
      'rate_limited',
      'feature_unavailable',
      'internal_error',
    ],
  },

  // Account
  {
    name: 'get-me',
    tag: 'Account',
    method: 'GET',
    path: '/v1/me',
    auth: 'session',
    request: NONE,
    response: {
      status: 200,
      description: 'The signed-in user and profile',
      schema: MeResponseSchema,
    },
    errors: SESSION_ERRORS,
  },
  {
    name: 'update-me',
    tag: 'Account',
    method: 'PATCH',
    path: '/v1/me',
    auth: 'session',
    request: { body: UpdateMeBodySchema },
    response: {
      status: 200,
      description: 'The updated user and profile',
      schema: MeResponseSchema,
    },
    errors: ['validation_error', 'rate_limited', 'unauthorized', 'internal_error'],
  },
  {
    name: 'get-consent',
    tag: 'Account',
    method: 'GET',
    path: '/v1/me/consent',
    auth: 'session',
    request: NONE,
    response: { status: 200, description: 'The AI processing consent', schema: ConsentSchema },
    errors: SESSION_ERRORS,
  },
  {
    name: 'update-consent',
    tag: 'Account',
    method: 'PUT',
    path: '/v1/me/consent',
    auth: 'session',
    request: { body: UpdateConsentBodySchema },
    response: {
      status: 200,
      description: 'The updated AI processing consent',
      schema: ConsentSchema,
    },
    errors: ['validation_error', 'rate_limited', 'unauthorized', 'internal_error'],
  },
  {
    name: 'export-account',
    tag: 'Account',
    method: 'GET',
    path: '/v1/me/export',
    auth: 'session',
    request: NONE,
    response: {
      status: 200,
      description: 'All data held for the signed-in user',
      schema: AccountExportResponseSchema,
    },
    errors: ['unauthorized', 'rate_limited', 'internal_error'],
  },
  {
    name: 'delete-account',
    tag: 'Account',
    method: 'DELETE',
    path: '/v1/me',
    auth: 'session',
    request: NONE,
    response: { status: 204, description: 'Account and data deleted' },
    errors: SESSION_ERRORS,
  },

  // AI settings
  {
    name: 'get-ai-settings',
    tag: 'Settings',
    method: 'GET',
    path: '/v1/settings/ai',
    auth: 'session',
    request: NONE,
    response: {
      status: 200,
      description: 'The personal AI key state and which key AI features use',
      schema: AiSettingsResponseSchema,
    },
    errors: SESSION_ERRORS,
  },
  {
    name: 'update-ai-settings',
    tag: 'Settings',
    method: 'PUT',
    path: '/v1/settings/ai',
    auth: 'session',
    request: { body: UpdateAiSettingsBodySchema },
    response: {
      status: 200,
      description: 'The personal AI key was checked and stored',
      schema: AiSettingsResponseSchema,
    },
    errors: [
      'validation_error',
      'rate_limited',
      'unauthorized',
      'upstream_error',
      'internal_error',
    ],
  },
  {
    name: 'delete-ai-settings',
    tag: 'Settings',
    method: 'DELETE',
    path: '/v1/settings/ai',
    auth: 'session',
    request: NONE,
    response: { status: 204, description: 'Personal AI key removed' },
    errors: SESSION_ERRORS,
  },

  // Goals
  {
    name: 'list-goals',
    tag: 'Goals',
    method: 'GET',
    path: '/v1/goals',
    auth: 'session',
    request: { query: GoalListQuerySchema },
    response: { status: 200, description: 'A page of goals', schema: GoalListResponseSchema },
    errors: READ_ERRORS,
  },
  {
    name: 'current-goal',
    tag: 'Goals',
    method: 'GET',
    path: '/v1/goals/current',
    auth: 'session',
    request: NONE,
    response: { status: 200, description: 'The goal in use', schema: GoalCurrentResponseSchema },
    errors: SESSION_ERRORS,
  },
  {
    name: 'create-goal',
    tag: 'Goals',
    method: 'POST',
    path: '/v1/goals',
    auth: 'session',
    request: { body: GoalCreateBodySchema },
    response: { status: 201, description: 'The created goal', schema: GoalSchema },
    errors: ['validation_error', 'rate_limited', 'unauthorized', 'internal_error'],
  },
  {
    name: 'update-goal',
    tag: 'Goals',
    method: 'PATCH',
    path: '/v1/goals/:id',
    auth: 'session',
    request: { params: GoalParamsSchema, body: GoalUpdateBodySchema },
    response: { status: 200, description: 'The updated goal', schema: GoalSchema },
    errors: WRITE_ERRORS,
  },
  {
    name: 'delete-goal',
    tag: 'Goals',
    method: 'DELETE',
    path: '/v1/goals/:id',
    auth: 'session',
    request: { params: GoalParamsSchema },
    response: { status: 204, description: 'Goal deleted' },
    errors: ['validation_error', 'rate_limited', 'unauthorized', 'not_found', 'internal_error'],
  },

  // Ingest
  {
    name: 'ingest-batch',
    tag: 'Ingest',
    method: 'POST',
    path: '/v1/ingest/batch',
    auth: 'session',
    request: { body: IngestBatchBodySchema, headers: IngestBatchHeadersSchema },
    response: {
      status: 200,
      description: 'Counts of records stored by idempotent upsert',
      schema: IngestBatchResponseSchema,
    },
    errors: [
      'validation_error',
      'rate_limited',
      'unauthorized',
      'payload_too_large',
      'internal_error',
    ],
  },
  {
    name: 'import-file',
    tag: 'Ingest',
    method: 'POST',
    path: '/v1/imports/file',
    auth: 'session',
    request: { body: ImportFileBodySchema },
    response: { status: 202, description: 'File import queued', schema: JobAcceptedResponseSchema },
    errors: [
      'validation_error',
      'rate_limited',
      'unauthorized',
      'payload_too_large',
      'unsupported_media_type',
      'feature_unavailable',
      'internal_error',
    ],
  },

  // Data
  {
    name: 'list-workouts',
    tag: 'Data',
    method: 'GET',
    path: '/v1/workouts',
    auth: 'session',
    request: { query: WorkoutListQuerySchema },
    response: {
      status: 200,
      description:
        'A page of workouts, newest start time first (equal start times by id, descending); nextCursor continues with older ones',
      schema: WorkoutListResponseSchema,
    },
    errors: READ_ERRORS,
  },
  {
    name: 'get-workout',
    tag: 'Data',
    method: 'GET',
    path: '/v1/workouts/:id',
    auth: 'session',
    request: { params: IdParamsSchema },
    response: { status: 200, description: 'One workout', schema: WorkoutSchema },
    errors: WRITE_ERRORS,
  },
  {
    name: 'get-daily',
    tag: 'Data',
    method: 'GET',
    path: '/v1/daily',
    auth: 'session',
    request: { query: DailyQuerySchema },
    response: {
      status: 200,
      description: 'Derived daily summaries for a date range',
      schema: DailyResponseSchema,
    },
    errors: READ_ERRORS,
  },
  {
    name: 'get-training-insights',
    tag: 'Data',
    method: 'GET',
    path: '/v1/insights/training',
    auth: 'session',
    request: NONE,
    response: {
      status: 200,
      description: 'Weekly training load insight',
      schema: TrainingInsightsResponseSchema,
    },
    errors: SESSION_ERRORS,
  },

  {
    name: 'get-fitness-trend',
    tag: 'Data',
    method: 'GET',
    path: '/v1/insights/fitness',
    auth: 'session',
    request: { query: DailyQuerySchema },
    response: {
      status: 200,
      description: 'Fitness, fatigue and form by day',
      schema: FitnessTrendResponseSchema,
    },
    errors: READ_ERRORS,
  },

  {
    name: 'get-weekly-review',
    tag: 'Data',
    method: 'GET',
    path: '/v1/insights/weekly-review',
    auth: 'session',
    request: { query: WeeklyReviewQuerySchema },
    response: {
      status: 200,
      description:
        'A finished week in up to four findings, with one suggestion on the newest; not_found when that week has no review',
      schema: WeeklyReviewSchema,
    },
    errors: WRITE_ERRORS,
  },

  // Connections
  {
    name: 'list-connections',
    tag: 'Connections',
    method: 'GET',
    path: '/v1/connections',
    auth: 'session',
    request: { query: ConnectionListQuerySchema },
    response: {
      status: 200,
      description: 'A page of provider connections and availability',
      schema: ConnectionListResponseSchema,
    },
    errors: READ_ERRORS,
  },
  {
    name: 'start-connection',
    tag: 'Connections',
    method: 'POST',
    path: '/v1/connections/:provider/start',
    auth: 'session',
    request: { params: ProviderParamsSchema },
    response: {
      status: 200,
      description: 'Provider authorization URL and state',
      schema: ConnectionStartResponseSchema,
    },
    errors: [
      'validation_error',
      'rate_limited',
      'unauthorized',
      'feature_unavailable',
      'internal_error',
    ],
  },
  {
    name: 'set-connection-key',
    tag: 'Connections',
    method: 'PUT',
    path: '/v1/connections/:provider/key',
    auth: 'session',
    request: { params: ProviderParamsSchema, body: ConnectionKeyBodySchema },
    response: {
      status: 200,
      description: 'Key checked with the provider and saved',
      schema: ConnectionSchema,
    },
    errors: [
      'validation_error',
      'rate_limited',
      'unauthorized',
      'payload_too_large',
      'feature_unavailable',
      'upstream_error',
      'internal_error',
    ],
  },
  {
    name: 'connection-callback',
    tag: 'Connections',
    method: 'GET',
    path: '/v1/connections/:provider/callback',
    auth: 'none',
    request: { params: ProviderParamsSchema, query: ConnectionCallbackQuerySchema },
    response: { status: 200, description: 'The connected provider', schema: ConnectionSchema },
    errors: [
      'validation_error',
      'rate_limited',
      'unauthorized',
      'upstream_error',
      'feature_unavailable',
      'internal_error',
    ],
  },
  {
    name: 'delete-connection',
    tag: 'Connections',
    method: 'DELETE',
    path: '/v1/connections/:provider',
    auth: 'session',
    request: { params: ProviderParamsSchema },
    response: { status: 204, description: 'Provider connection removed' },
    errors: [
      'validation_error',
      'rate_limited',
      'unauthorized',
      'not_found',
      'upstream_error',
      'internal_error',
    ],
  },
  {
    name: 'provider-webhook',
    tag: 'Connections',
    method: 'POST',
    path: '/v1/webhooks/:provider',
    auth: 'webhook_signature',
    request: { params: ProviderParamsSchema, body: WebhookBodySchema },
    response: { status: 200, description: 'Webhook accepted', schema: OkResponseSchema },
    errors: [
      'validation_error',
      'rate_limited',
      'unauthorized',
      'unsupported_media_type',
      'feature_unavailable',
      'internal_error',
    ],
  },

  // Training
  {
    name: 'generate-training-plan',
    tag: 'Training',
    method: 'POST',
    path: '/v1/plans/generate',
    auth: 'session',
    request: { body: GeneratePlanBodySchema },
    response: {
      status: 202,
      description: 'Plan generation queued, proposed for acceptance',
      schema: JobAcceptedResponseSchema,
    },
    errors: [...AI_ERRORS, 'not_found'],
  },
  {
    name: 'get-active-plan',
    tag: 'Training',
    method: 'GET',
    path: '/v1/plans/active',
    auth: 'session',
    request: NONE,
    response: { status: 200, description: 'The active training plan', schema: TrainingPlanSchema },
    errors: ['rate_limited', 'unauthorized', 'not_found', 'internal_error'],
  },
  {
    name: 'get-training-plan',
    tag: 'Training',
    method: 'GET',
    path: '/v1/plans/:id',
    auth: 'session',
    request: { params: TrainingPlanParamsSchema },
    response: { status: 200, description: 'One training plan', schema: TrainingPlanSchema },
    errors: WRITE_ERRORS,
  },
  {
    name: 'stop-training-plan',
    tag: 'Training',
    method: 'POST',
    path: '/v1/plans/:id/stop',
    auth: 'session',
    request: { params: TrainingPlanParamsSchema },
    response: {
      status: 200,
      description: 'The plan is archived; recorded training is kept',
      schema: OkResponseSchema,
    },
    errors: WRITE_ERRORS,
  },
  {
    name: 'get-planned-workout-move-options',
    tag: 'Training',
    method: 'GET',
    path: '/v1/plans/:id/workouts/:workoutId/move-options',
    auth: 'session',
    request: { params: PlannedWorkoutParamsSchema },
    response: {
      status: 200,
      description: 'The days this session may be moved to',
      schema: PlannedWorkoutMoveOptionsResponseSchema,
    },
    errors: WRITE_ERRORS,
  },
  {
    name: 'update-planned-workout',
    tag: 'Training',
    method: 'PATCH',
    path: '/v1/plans/:id/workouts/:workoutId',
    auth: 'session',
    request: { params: PlannedWorkoutParamsSchema, body: UpdatePlannedWorkoutBodySchema },
    response: {
      status: 200,
      description: 'The updated planned workout',
      schema: PlannedWorkoutSchema,
    },
    errors: [
      'validation_error',
      'rate_limited',
      'unauthorized',
      'not_found',
      'conflict',
      'internal_error',
    ],
  },

  // Nutrition
  {
    name: 'get-nutrition-targets',
    tag: 'Nutrition',
    method: 'GET',
    path: '/v1/nutrition/targets',
    auth: 'session',
    request: { query: NutritionTargetsQuerySchema },
    response: {
      status: 200,
      description: 'Nutrition targets for a date range',
      schema: NutritionTargetsResponseSchema,
    },
    errors: READ_ERRORS,
  },
  {
    name: 'get-refuel',
    tag: 'Nutrition',
    method: 'GET',
    path: '/v1/nutrition/refuel',
    auth: 'session',
    request: NONE,
    response: {
      status: 200,
      description:
        'What to eat and drink after the workout just finished; not_found when none needs it now',
      schema: RefuelGuidanceSchema,
    },
    errors: ['rate_limited', 'unauthorized', 'not_found', 'internal_error'],
  },
  {
    name: 'generate-meal-plan',
    tag: 'Nutrition',
    method: 'POST',
    path: '/v1/meal-plans/generate',
    auth: 'session',
    request: { body: GenerateMealPlanBodySchema },
    response: {
      status: 202,
      description: 'Meal plan generation queued, proposed for acceptance',
      schema: JobAcceptedResponseSchema,
    },
    errors: AI_ERRORS,
  },
  {
    name: 'get-current-meal-plan',
    tag: 'Nutrition',
    method: 'GET',
    path: '/v1/meal-plans/current',
    auth: 'session',
    request: NONE,
    response: {
      status: 200,
      description:
        'The accepted plan covering today, else the next to start, else the latest one past',
      schema: MealPlanSchema,
    },
    errors: ['rate_limited', 'unauthorized', 'not_found', 'internal_error'],
  },
  {
    name: 'get-next-meal-plan',
    tag: 'Nutrition',
    method: 'GET',
    path: '/v1/meal-plans/next',
    auth: 'session',
    request: NONE,
    response: {
      status: 200,
      description: 'The accepted plan for a week after the current one',
      schema: MealPlanSchema,
    },
    errors: ['rate_limited', 'unauthorized', 'not_found', 'internal_error'],
  },
  {
    name: 'update-meal-plan',
    tag: 'Nutrition',
    method: 'PATCH',
    path: '/v1/meal-plans/:id/meals',
    auth: 'session',
    request: { params: MealPlanParamsSchema, body: UpdateMealPlanBodySchema },
    response: { status: 200, description: 'The updated meal plan', schema: MealPlanSchema },
    errors: WRITE_ERRORS,
  },
  {
    name: 'get-recipe',
    tag: 'Nutrition',
    method: 'GET',
    path: '/v1/recipes/:id',
    auth: 'session',
    request: { params: RecipeParamsSchema },
    response: { status: 200, description: 'One recipe', schema: RecipeSchema },
    errors: WRITE_ERRORS,
  },
  {
    name: 'list-recipes',
    tag: 'Nutrition',
    method: 'GET',
    path: '/v1/recipes',
    auth: 'session',
    request: { query: RecipeListQuerySchema },
    response: { status: 200, description: 'A page of recipes', schema: RecipeListResponseSchema },
    errors: READ_ERRORS,
  },

  // Grocery
  {
    name: 'list-grocery-lists',
    tag: 'Grocery',
    method: 'GET',
    path: '/v1/grocery-lists',
    auth: 'session',
    request: { query: GroceryListQuerySchema },
    response: {
      status: 200,
      description: 'A page of grocery lists',
      schema: GroceryListsResponseSchema,
    },
    errors: READ_ERRORS,
  },
  {
    name: 'create-grocery-list',
    tag: 'Grocery',
    method: 'POST',
    path: '/v1/grocery-lists',
    auth: 'session',
    request: { body: GroceryListCreateBodySchema },
    response: { status: 201, description: 'The created grocery list', schema: GroceryListSchema },
    errors: ['validation_error', 'rate_limited', 'unauthorized', 'not_found', 'internal_error'],
  },
  {
    name: 'get-grocery-list',
    tag: 'Grocery',
    method: 'GET',
    path: '/v1/grocery-lists/:id',
    auth: 'session',
    request: { params: GroceryListParamsSchema },
    response: {
      status: 200,
      description: 'One grocery list with its items',
      schema: GroceryListSchema,
    },
    errors: WRITE_ERRORS,
  },
  {
    name: 'update-grocery-list',
    tag: 'Grocery',
    method: 'PATCH',
    path: '/v1/grocery-lists/:id',
    auth: 'session',
    request: { params: GroceryListParamsSchema, body: GroceryListUpdateBodySchema },
    response: { status: 200, description: 'The updated grocery list', schema: GroceryListSchema },
    errors: WRITE_ERRORS,
  },
  {
    name: 'update-grocery-item',
    tag: 'Grocery',
    method: 'PATCH',
    path: '/v1/grocery-lists/:id/items/:itemId',
    auth: 'session',
    request: { params: GroceryItemParamsSchema, body: GroceryItemUpdateBodySchema },
    response: { status: 200, description: 'The updated grocery item', schema: GroceryItemSchema },
    errors: WRITE_ERRORS,
  },
  {
    name: 'get-grocery-estimate',
    tag: 'Grocery',
    method: 'GET',
    path: '/v1/grocery-lists/:id/estimate',
    auth: 'session',
    request: { params: GroceryListParamsSchema, query: GroceryListEstimateQuerySchema },
    response: {
      status: 200,
      description: 'Price estimates and total for the list',
      schema: GroceryListEstimateResponseSchema,
    },
    errors: WRITE_ERRORS,
  },
  {
    name: 'list-pantry',
    tag: 'Grocery',
    method: 'GET',
    path: '/v1/pantry',
    auth: 'session',
    request: { query: PaginationQuerySchema },
    response: {
      status: 200,
      description: 'A page of pantry items',
      schema: PantryListResponseSchema,
    },
    errors: READ_ERRORS,
  },
  {
    name: 'create-pantry-item',
    tag: 'Grocery',
    method: 'POST',
    path: '/v1/pantry',
    auth: 'session',
    request: { body: PantryItemCreateBodySchema },
    response: { status: 201, description: 'The created pantry item', schema: PantryItemSchema },
    errors: ['validation_error', 'rate_limited', 'unauthorized', 'internal_error'],
  },
  {
    name: 'update-pantry-item',
    tag: 'Grocery',
    method: 'PATCH',
    path: '/v1/pantry/:id',
    auth: 'session',
    request: { params: IdParamsSchema, body: PantryItemUpdateBodySchema },
    response: { status: 200, description: 'The updated pantry item', schema: PantryItemSchema },
    errors: WRITE_ERRORS,
  },
  {
    name: 'delete-pantry-item',
    tag: 'Grocery',
    method: 'DELETE',
    path: '/v1/pantry/:id',
    auth: 'session',
    request: { params: IdParamsSchema },
    response: { status: 204, description: 'Pantry item deleted' },
    errors: ['validation_error', 'rate_limited', 'unauthorized', 'not_found', 'internal_error'],
  },
  {
    name: 'create-price',
    tag: 'Grocery',
    method: 'POST',
    path: '/v1/prices',
    auth: 'session',
    request: { body: PriceObservationCreateBodySchema },
    response: {
      status: 201,
      description: 'The stored price observation',
      schema: PriceObservationSchema,
    },
    errors: ['validation_error', 'rate_limited', 'unauthorized', 'internal_error'],
  },
  {
    name: 'scan-receipt',
    tag: 'Grocery',
    method: 'POST',
    path: '/v1/receipts',
    auth: 'session',
    request: { body: ReceiptScanBodySchema },
    response: {
      status: 202,
      description: 'Receipt reading queued',
      schema: JobAcceptedResponseSchema,
    },
    errors: [
      'validation_error',
      'unauthorized',
      'payload_too_large',
      'unsupported_media_type',
      'feature_unavailable',
      'rate_limited',
      'internal_error',
    ],
  },
  {
    name: 'list-retailers',
    tag: 'Grocery',
    method: 'GET',
    path: '/v1/retailers',
    auth: 'session',
    request: { query: PaginationQuerySchema },
    response: {
      status: 200,
      description: 'Supported New Zealand retailers',
      schema: RetailerListResponseSchema,
    },
    errors: SESSION_ERRORS,
  },

  // Coach
  {
    name: 'list-coach-threads',
    tag: 'Coach',
    method: 'GET',
    path: '/v1/coach/threads',
    auth: 'session',
    request: { query: PaginationQuerySchema },
    response: {
      status: 200,
      description: 'A page of coach threads',
      schema: CoachThreadListResponseSchema,
    },
    errors: READ_ERRORS,
  },
  {
    name: 'create-coach-thread',
    tag: 'Coach',
    method: 'POST',
    path: '/v1/coach/threads',
    auth: 'session',
    request: { body: CoachThreadCreateBodySchema },
    response: { status: 201, description: 'The created coach thread', schema: CoachThreadSchema },
    errors: ['validation_error', 'rate_limited', 'unauthorized', 'internal_error'],
  },
  {
    name: 'get-coach-thread',
    tag: 'Coach',
    method: 'GET',
    path: '/v1/coach/threads/:id',
    auth: 'session',
    request: { params: CoachThreadParamsSchema },
    response: {
      status: 200,
      description: 'One coach thread with its messages',
      schema: CoachThreadDetailSchema,
    },
    errors: WRITE_ERRORS,
  },
  {
    name: 'send-coach-message',
    tag: 'Coach',
    method: 'POST',
    path: '/v1/coach/threads/:id/messages',
    auth: 'session',
    request: { params: CoachThreadParamsSchema, body: SendCoachMessageBodySchema },
    response: {
      status: 200,
      description:
        'Server-Sent Events stream of coach reply events. Each SSE data frame is one CoachStreamEvent payload; CoachStreamEvents is the ordered transcript array used by the fixture.',
      contentType: 'text/event-stream',
      schema: CoachStreamEventsSchema,
    },
    errors: [...AI_ERRORS, 'not_found', 'upstream_error'],
  },
  {
    name: 'list-proposals',
    tag: 'Coach',
    method: 'GET',
    path: '/v1/proposals',
    auth: 'session',
    request: { query: ProposalListQuerySchema },
    response: {
      status: 200,
      description: 'A page of proposals',
      schema: ProposalListResponseSchema,
    },
    errors: READ_ERRORS,
  },
  {
    name: 'accept-proposal',
    tag: 'Coach',
    method: 'POST',
    path: '/v1/proposals/:id/accept',
    auth: 'session',
    request: { params: ProposalParamsSchema },
    response: { status: 200, description: 'The accepted proposal', schema: ProposalSchema },
    errors: [
      'validation_error',
      'rate_limited',
      'unauthorized',
      'not_found',
      'conflict',
      'internal_error',
    ],
  },
  {
    name: 'reject-proposal',
    tag: 'Coach',
    method: 'POST',
    path: '/v1/proposals/:id/reject',
    auth: 'session',
    request: { params: ProposalParamsSchema, body: RejectProposalBodySchema },
    response: { status: 200, description: 'The rejected proposal', schema: ProposalSchema },
    errors: [
      'validation_error',
      'rate_limited',
      'unauthorized',
      'not_found',
      'conflict',
      'internal_error',
    ],
  },

  // Agents
  {
    name: 'list-access-tokens',
    tag: 'Agents',
    method: 'GET',
    path: '/v1/access-tokens',
    auth: 'session',
    request: { query: AccessTokenListQuerySchema },
    response: {
      status: 200,
      description: 'A page of personal access tokens',
      schema: AccessTokenListResponseSchema,
    },
    errors: READ_ERRORS,
  },
  {
    name: 'create-access-token',
    tag: 'Agents',
    method: 'POST',
    path: '/v1/access-tokens',
    auth: 'session',
    request: { body: AccessTokenCreateBodySchema },
    response: {
      status: 201,
      description: 'The new token and its one-time secret',
      schema: AccessTokenCreateResponseSchema,
    },
    errors: ['validation_error', 'rate_limited', 'unauthorized', 'internal_error'],
  },
  {
    name: 'delete-access-token',
    tag: 'Agents',
    method: 'DELETE',
    path: '/v1/access-tokens/:id',
    auth: 'session',
    request: { params: AccessTokenParamsSchema },
    response: { status: 204, description: 'Access token revoked' },
    errors: ['validation_error', 'rate_limited', 'unauthorized', 'not_found', 'internal_error'],
  },
  {
    name: 'mcp',
    tag: 'Agents',
    method: 'POST',
    path: '/mcp',
    auth: 'access_token',
    request: { body: McpRequestSchema },
    response: {
      status: 200,
      description: 'JSON-RPC response from the MCP server',
      schema: McpResponseSchema,
    },
    errors: ['validation_error', 'unauthorized', 'forbidden', 'rate_limited', 'internal_error'],
  },

  // System
  {
    name: 'healthz',
    tag: 'System',
    method: 'GET',
    path: '/healthz',
    auth: 'none',
    request: NONE,
    response: { status: 200, description: 'Process is alive', schema: HealthResponseSchema },
    errors: ['rate_limited', 'internal_error'],
  },
  {
    name: 'readyz',
    tag: 'System',
    method: 'GET',
    path: '/readyz',
    auth: 'none',
    request: NONE,
    response: {
      status: 200,
      description: 'Process and its dependencies are ready',
      schema: ReadyResponseSchema,
    },
    errors: ['rate_limited', 'internal_error'],
  },
  {
    name: 'openapi',
    tag: 'System',
    method: 'GET',
    path: '/v1/openapi.json',
    auth: 'none',
    request: NONE,
    response: {
      status: 200,
      description: 'This OpenAPI 3.1 document',
      schema: OpenApiDocumentSchema,
    },
    errors: ['rate_limited', 'internal_error'],
  },
  {
    name: 'get-job',
    tag: 'System',
    method: 'GET',
    path: '/v1/jobs/:id',
    auth: 'session',
    request: { params: IdParamsSchema },
    response: {
      status: 200,
      description: 'The current state of one background job',
      schema: JobSchema,
    },
    errors: WRITE_ERRORS,
  },
];

export const ROUTE_NAMES = ROUTES.map((route) => route.name);

export function toPascalCase(value: string): string {
  return value
    .split(/[^a-zA-Z0-9]+/)
    .filter((part) => part.length > 0)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join('');
}

export function requestSchemaName(route: RouteDefinition): string {
  return `${toPascalCase(route.name)}Request`;
}

/** The `{ params, query, body }` object a request fixture is shaped like. */
export function routeRequestSchema(route: RouteDefinition): z.ZodType | undefined {
  const shape: Record<string, z.ZodType> = {};
  if (route.request.params) shape.params = route.request.params;
  if (route.request.query) shape.query = route.request.query;
  if (route.request.body) shape.body = route.request.body;
  if (Object.keys(shape).length === 0) return undefined;
  return z.strictObject(shape);
}
