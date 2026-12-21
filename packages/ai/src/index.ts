export {
  AI_EFFORTS,
  DEFAULT_AI_EFFORT,
  DEFAULT_AI_MODEL,
  resolveAiEffort,
  resolveAiModel,
  type AiEffort,
} from './model.js';

export { mapSdkError, mapSdkErrorToErrorCode, type MappedSdkError } from './errors.js';

export {
  createAiClient,
  type AiCallFailure,
  type AiCallFailureReason,
  type AiCallResult,
  type AiClient,
  type AiClientConfig,
  type AiContentBlock,
  type AiImageMediaType,
  type AiMessage,
  type StructuredRequest,
} from './client.js';

export {
  buildMealPlanInput,
  buildTrainingPlanInput,
  sanitiseGoal,
  sanitiseProfile,
  type BuildMealPlanInputOptions,
  type BuildTrainingPlanInputOptions,
  type MealPlanInput,
  type SafeGoal,
  type SafeProfile,
  type TrainingPlanInput,
} from './inputs.js';

export type {
  CoachDataPort,
  CoachDataRange,
  CoachTrainingSummary,
  CoachWorkoutQuery,
} from './ports.js';

export {
  MealPlanDraftSchema,
  ReceiptDraftSchema,
  TrainingPlanDraftSchema,
  type MealPlanDraft,
  type ReceiptDraft,
  type ReceiptLineDraft,
  type TrainingPlanDraft,
} from './drafts.js';

export { MEAL_PLAN_SYSTEM_PROMPT } from './prompts/mealPlan.js';
export { RECEIPT_SYSTEM_PROMPT } from './prompts/receipt.js';
export { TRAINING_PLAN_SYSTEM_PROMPT } from './prompts/trainingPlan.js';

export {
  generateMealPlan,
  MEAL_PLAN_MAX_TOKENS,
  type MealPlanGuardrailViolation,
} from './generators/mealPlan.js';
export {
  generateTrainingPlan,
  TRAINING_PLAN_MAX_TOKENS,
  type TrainingPlanGuardrailViolation,
} from './generators/trainingPlan.js';
export {
  readReceipt,
  RECEIPT_MAX_TOKENS,
  type ReceiptImage,
  type ReceiptViolation,
} from './generators/receipt.js';
export {
  type GenerationFailure,
  type GenerationFailureReason,
  type GenerationResult,
  type GeneratorRunOptions,
} from './generators/result.js';
