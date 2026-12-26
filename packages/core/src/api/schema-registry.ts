import type { z } from 'zod';

import { ErrorBodySchema } from '../errors.js';
import {
  ConsentSchema,
  DietaryPrefsSchema,
  GoalSchema,
  ProfileSchema,
  UserSchema,
} from '../schemas/identity.js';
import {
  DailySummarySchema,
  MetricSampleSchema,
  ReadinessDriverSchema,
  ReadinessSchema,
  SleepSessionSchema,
  WorkoutSchema,
} from '../schemas/health.js';
import {
  PlanWeekSchema,
  PlannedWorkoutSchema,
  TrainingPlanSchema,
  WorkoutStepSchema,
} from '../schemas/training.js';
import {
  ReviewFigureSchema,
  ReviewFindingSchema,
  ReviewFitnessSchema,
  ReviewGroceriesSchema,
  ReviewLoadWeekSchema,
  ReviewMealsSchema,
  ReviewReadinessDaySchema,
  ReviewReadinessSchema,
  ReviewSuggestionSchema,
  ReviewTrainingSchema,
  ReviewWeightSchema,
  WeeklyReviewSchema,
} from '../schemas/review.js';
import {
  IngredientSchema,
  MealPlanSchema,
  RefuelAmountsSchema,
  RefuelGuidanceSchema,
  RefuelMealSchema,
  NutritionSchema,
  NutritionTargetsSchema,
  RecipeSchema,
} from '../schemas/nutrition.js';
import {
  GroceryItemSchema,
  GroceryListSchema,
  PantryItemSchema,
  PriceEstimateSchema,
  PriceObservationSchema,
} from '../schemas/grocery.js';
import { ProposalSchema } from '../schemas/proposals.js';
import {
  AccessTokenCreateBodySchema,
  AccessTokenCreateResponseSchema,
  AccessTokenListResponseSchema,
  AccessTokenSchema,
  McpErrorSchema,
  McpRequestSchema,
  McpResponseSchema,
} from './agents.js';
import {
  LogoutBodySchema,
  RefreshTokenBodySchema,
  RequestOtpBodySchema,
  AuthTokensSchema,
  VerifyOtpBodySchema,
  VerifyOtpResponseSchema,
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
  CoachDoneEventSchema,
  CoachErrorEventSchema,
  CoachMessageSchema,
  CoachProposalEventSchema,
  CoachStreamEventSchema,
  CoachStreamEventsSchema,
  CoachTextDeltaEventSchema,
  CoachThreadCreateBodySchema,
  CoachThreadDetailSchema,
  CoachThreadListResponseSchema,
  CoachThreadSchema,
  CoachToolActivityEventSchema,
  ProposalListResponseSchema,
  RejectProposalBodySchema,
  SendCoachMessageBodySchema,
} from './coach.js';
import {
  HealthResponseSchema,
  JobAcceptedResponseSchema,
  JobSchema,
  OkResponseSchema,
  OpenApiDocumentSchema,
  ReadyResponseSchema,
} from './common.js';
import {
  ConnectionListResponseSchema,
  ConnectionSchema,
  ConnectionKeyBodySchema,
  ConnectionStartResponseSchema,
  WebhookBodySchema,
} from './connections.js';
import {
  DailyResponseSchema,
  FitnessTrendDaySchema,
  FitnessTrendResponseSchema,
  TrainingInsightsResponseSchema,
  TrainingInsightWeekSchema,
  WorkoutListResponseSchema,
} from './data.js';
import {
  GoalCreateBodySchema,
  GoalCurrentResponseSchema,
  GoalListResponseSchema,
  GoalUpdateBodySchema,
} from './goals.js';
import {
  GroceryItemUpdateBodySchema,
  GroceryListCreateBodySchema,
  GroceryListEstimateResponseSchema,
  GroceryListUpdateBodySchema,
  GroceryListsResponseSchema,
  PantryItemCreateBodySchema,
  PantryItemUpdateBodySchema,
  PantryListResponseSchema,
  PriceObservationCreateBodySchema,
  ReceiptScanBodySchema,
  RetailerEstimateSchema,
  RetailerInfoSchema,
  RetailerListResponseSchema,
} from './grocery.js';
import {
  ImportFileBodySchema,
  IngestBatchBodySchema,
  IngestBatchResponseSchema,
} from './ingest.js';
import {
  GenerateMealPlanBodySchema,
  NutritionTargetsResponseSchema,
  RecipeListResponseSchema,
  UpdateMealPlanBodySchema,
} from './nutrition.js';
import { ROUTES, requestSchemaName, routeRequestSchema } from './routes.js';
import {
  GeneratePlanBodySchema,
  PlannedWorkoutMoveOptionsResponseSchema,
  UpdatePlannedWorkoutBodySchema,
} from './training.js';

/**
 * Every named schema the API contract refers to. Names are the keys used in
 * `contracts/fixtures/index.json` and in the OpenAPI components.
 */
export const API_SCHEMAS = {
  ErrorBody: ErrorBodySchema,

  User: UserSchema,
  DietaryPrefs: DietaryPrefsSchema,
  Profile: ProfileSchema,
  Goal: GoalSchema,
  Consent: ConsentSchema,
  Workout: WorkoutSchema,
  MetricSample: MetricSampleSchema,
  SleepSession: SleepSessionSchema,
  ReadinessDriver: ReadinessDriverSchema,
  Readiness: ReadinessSchema,
  DailySummary: DailySummarySchema,
  WorkoutStep: WorkoutStepSchema,
  PlannedWorkout: PlannedWorkoutSchema,
  PlanWeek: PlanWeekSchema,
  TrainingPlan: TrainingPlanSchema,
  NutritionTargets: NutritionTargetsSchema,
  RefuelMeal: RefuelMealSchema,
  RefuelAmounts: RefuelAmountsSchema,
  RefuelGuidance: RefuelGuidanceSchema,
  Nutrition: NutritionSchema,
  Ingredient: IngredientSchema,
  Recipe: RecipeSchema,
  MealPlan: MealPlanSchema,
  PriceEstimate: PriceEstimateSchema,
  GroceryItem: GroceryItemSchema,
  GroceryList: GroceryListSchema,
  PantryItem: PantryItemSchema,
  PriceObservation: PriceObservationSchema,
  Proposal: ProposalSchema,

  OkResponse: OkResponseSchema,
  JobAcceptedResponse: JobAcceptedResponseSchema,
  Job: JobSchema,
  HealthResponse: HealthResponseSchema,
  ReadyResponse: ReadyResponseSchema,
  OpenApiDocument: OpenApiDocumentSchema,

  RequestOtpBody: RequestOtpBodySchema,
  VerifyOtpBody: VerifyOtpBodySchema,
  VerifyOtpResponse: VerifyOtpResponseSchema,
  SignInMethodsResponse: SignInMethodsResponseSchema,
  StartGoogleSignInBody: StartGoogleSignInBodySchema,
  StartGoogleSignInResponse: StartGoogleSignInResponseSchema,
  CompleteGoogleSignInBody: CompleteGoogleSignInBodySchema,
  RefreshTokenBody: RefreshTokenBodySchema,
  LogoutBody: LogoutBodySchema,
  AuthTokens: AuthTokensSchema,

  MeResponse: MeResponseSchema,
  UpdateMeBody: UpdateMeBodySchema,
  UpdateConsentBody: UpdateConsentBodySchema,
  AccountExportResponse: AccountExportResponseSchema,

  AiSettingsResponse: AiSettingsResponseSchema,
  UpdateAiSettingsBody: UpdateAiSettingsBodySchema,

  GoalCreateBody: GoalCreateBodySchema,
  GoalUpdateBody: GoalUpdateBodySchema,
  GoalListResponse: GoalListResponseSchema,
  GoalCurrentResponse: GoalCurrentResponseSchema,

  IngestBatchBody: IngestBatchBodySchema,
  IngestBatchResponse: IngestBatchResponseSchema,
  ImportFileBody: ImportFileBodySchema,

  WorkoutListResponse: WorkoutListResponseSchema,
  DailyResponse: DailyResponseSchema,
  FitnessTrendDay: FitnessTrendDaySchema,
  FitnessTrendResponse: FitnessTrendResponseSchema,
  TrainingInsightWeek: TrainingInsightWeekSchema,
  TrainingInsightsResponse: TrainingInsightsResponseSchema,
  ReviewFigure: ReviewFigureSchema,
  ReviewFinding: ReviewFindingSchema,
  ReviewSuggestion: ReviewSuggestionSchema,
  ReviewTraining: ReviewTrainingSchema,
  ReviewFitness: ReviewFitnessSchema,
  ReviewReadiness: ReviewReadinessSchema,
  ReviewWeight: ReviewWeightSchema,
  ReviewMeals: ReviewMealsSchema,
  ReviewGroceries: ReviewGroceriesSchema,
  ReviewLoadWeek: ReviewLoadWeekSchema,
  ReviewReadinessDay: ReviewReadinessDaySchema,
  WeeklyReview: WeeklyReviewSchema,

  Connection: ConnectionSchema,
  ConnectionKeyBody: ConnectionKeyBodySchema,
  ConnectionListResponse: ConnectionListResponseSchema,
  ConnectionStartResponse: ConnectionStartResponseSchema,
  WebhookBody: WebhookBodySchema,

  GeneratePlanBody: GeneratePlanBodySchema,
  UpdatePlannedWorkoutBody: UpdatePlannedWorkoutBodySchema,
  PlannedWorkoutMoveOptionsResponse: PlannedWorkoutMoveOptionsResponseSchema,

  NutritionTargetsResponse: NutritionTargetsResponseSchema,
  GenerateMealPlanBody: GenerateMealPlanBodySchema,
  UpdateMealPlanBody: UpdateMealPlanBodySchema,
  RecipeListResponse: RecipeListResponseSchema,

  GroceryListCreateBody: GroceryListCreateBodySchema,
  GroceryListUpdateBody: GroceryListUpdateBodySchema,
  GroceryItemUpdateBody: GroceryItemUpdateBodySchema,
  GroceryListEstimateResponse: GroceryListEstimateResponseSchema,
  RetailerEstimate: RetailerEstimateSchema,
  RetailerInfo: RetailerInfoSchema,
  GroceryListsResponse: GroceryListsResponseSchema,
  PantryItemCreateBody: PantryItemCreateBodySchema,
  PantryItemUpdateBody: PantryItemUpdateBodySchema,
  PantryListResponse: PantryListResponseSchema,
  PriceObservationCreateBody: PriceObservationCreateBodySchema,
  ReceiptScanBody: ReceiptScanBodySchema,
  RetailerListResponse: RetailerListResponseSchema,

  CoachMessage: CoachMessageSchema,
  CoachThread: CoachThreadSchema,
  CoachThreadDetail: CoachThreadDetailSchema,
  CoachThreadCreateBody: CoachThreadCreateBodySchema,
  CoachThreadListResponse: CoachThreadListResponseSchema,
  SendCoachMessageBody: SendCoachMessageBodySchema,
  CoachTextDeltaEvent: CoachTextDeltaEventSchema,
  CoachToolActivityEvent: CoachToolActivityEventSchema,
  CoachProposalEvent: CoachProposalEventSchema,
  CoachDoneEvent: CoachDoneEventSchema,
  CoachErrorEvent: CoachErrorEventSchema,
  CoachStreamEvent: CoachStreamEventSchema,
  CoachStreamEvents: CoachStreamEventsSchema,
  ProposalListResponse: ProposalListResponseSchema,
  RejectProposalBody: RejectProposalBodySchema,

  AccessToken: AccessTokenSchema,
  AccessTokenListResponse: AccessTokenListResponseSchema,
  AccessTokenCreateBody: AccessTokenCreateBodySchema,
  AccessTokenCreateResponse: AccessTokenCreateResponseSchema,
  McpRequestBody: McpRequestSchema,
  McpError: McpErrorSchema,
  McpResponse: McpResponseSchema,
} as const satisfies Record<string, z.ZodType>;

export type ApiSchemaName = keyof typeof API_SCHEMAS;

/** Route request envelopes, named `<RoutePascal>Request`. */
export const REQUEST_ENVELOPE_SCHEMAS = Object.fromEntries(
  ROUTES.flatMap((route) => {
    const schema = routeRequestSchema(route);
    return schema ? [[requestSchemaName(route), schema] as const] : [];
  }),
) as Record<string, z.ZodType>;

/** All schemas a fixture can be validated against, keyed by index name. */
export const CONTRACT_SCHEMAS: Record<string, z.ZodType> = {
  ...API_SCHEMAS,
  ...REQUEST_ENVELOPE_SCHEMAS,
};

const apiSchemaNames = new Map<z.ZodType, string>(
  Object.entries(API_SCHEMAS).map(([name, schema]) => [schema, name]),
);

/** The component and fixture schema name of a named API schema. */
export function apiSchemaName(schema: z.ZodType): string {
  const name = apiSchemaNames.get(schema);
  if (name === undefined) {
    throw new Error('Schema is not registered in API_SCHEMAS');
  }
  return name;
}
