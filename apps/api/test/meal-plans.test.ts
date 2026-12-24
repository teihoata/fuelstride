import { createFakeAiClient } from '@fuelstride/ai/testing';
import { MEAL_PLAN_SYSTEM_PROMPT, type MealPlanDraft } from '@fuelstride/ai';
import {
  MealPlanSchema,
  ProposalSchema,
  validateMealPlan,
  type DietaryPrefs,
  type NutritionTargets,
  type Recipe,
} from '@fuelstride/core';
import { eq } from 'drizzle-orm';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { uuidv7 } from '../src/crypto.js';
import { jobs, mealPlans, proposals } from '../src/db/schema.js';
import { SEED_RECIPE_LIBRARY } from '../src/jobs/meals/library.js';
import { seedRecipeLibrary } from '../src/jobs/meals/seed.js';
import { createMealJobHandlers, MEAL_PLAN_JOB_KIND } from '../src/jobs/meals/index.js';
import { enqueueJob, JobRunner } from '../src/jobs/runner.js';
import {
  apiRequest,
  createHarness,
  readJson,
  signUp,
  type SignedUpUser,
  type TestHarness,
} from './harness.js';

interface ErrorBody {
  error: { code: string; message: string; details?: unknown };
}

interface TargetsBody {
  from: string;
  to: string;
  targets: NutritionTargets[];
}

const WEEK_START = '2026-12-21';

const DEFAULT_DIETARY: DietaryPrefs = {
  pattern: 'omnivore',
  allergens: [],
  dislikes: [],
  cookingSkill: 'basic',
  maxWeeknightMinutes: 30,
};

function recipeByTitle(title: string): Recipe {
  const recipe = SEED_RECIPE_LIBRARY.find((item) => item.title === title);
  if (recipe === undefined) throw new Error(`No seed recipe titled ${title}`);
  return recipe;
}

async function completeProfileAndConsent(
  harness: TestHarness,
  user: SignedUpUser,
  dietary: DietaryPrefs = DEFAULT_DIETARY,
  consent = true,
): Promise<void> {
  const profile = await apiRequest(harness.app, '/v1/me', {
    method: 'PATCH',
    token: user.accessToken,
    body: {
      birthYear: 1990,
      sex: 'female',
      heightCm: 168,
      weightKg: 65,
      dietary,
    },
  });
  expect(profile.status).toBe(200);
  if (consent) {
    const response = await apiRequest(harness.app, '/v1/me/consent', {
      method: 'PUT',
      token: user.accessToken,
      body: { aiProcessing: true, aiSources: ['apple_health'] },
    });
    expect(response.status).toBe(200);
  }
}

function safeRecipes(allergens: readonly string[]): Recipe[] {
  return SEED_RECIPE_LIBRARY.filter(
    (recipe) => !allergens.some((allergen) => recipe.tags.includes(`contains:${allergen}`)),
  );
}

/**
 * Solve two recipes' servings to hit a day's energy and protein targets exactly, trying every
 * safe pair until one gives sensible positive servings. Used to script a valid AI response.
 */
function buildValidDraft(
  targets: readonly NutritionTargets[],
  allergens: readonly string[],
): MealPlanDraft {
  const pool = safeRecipes(allergens);
  const days = targets.map((target) => {
    for (let i = 0; i < pool.length; i += 1) {
      for (let j = i + 1; j < pool.length; j += 1) {
        const a = pool[i]!;
        const b = pool[j]!;
        const det =
          a.perServing.energyKJ * b.perServing.proteinG -
          b.perServing.energyKJ * a.perServing.proteinG;
        if (Math.abs(det) < 1) continue;
        const s1 =
          (target.energyKJ * b.perServing.proteinG - target.proteinG * b.perServing.energyKJ) / det;
        const s2 =
          (a.perServing.energyKJ * target.proteinG - a.perServing.proteinG * target.energyKJ) / det;
        if (s1 > 0.1 && s2 > 0.1 && s1 < 12 && s2 < 12) {
          return {
            date: target.date,
            meals: [
              { slot: 'breakfast' as const, recipeId: a.id, servings: Math.round(s1 * 100) / 100 },
              { slot: 'lunch' as const, recipeId: b.id, servings: Math.round(s2 * 100) / 100 },
            ],
          };
        }
      }
    }
    throw new Error(`Could not build a scripted meal plan for ${target.date}`);
  });
  return { days };
}

function draftWithAllergen(valid: MealPlanDraft, allergens: readonly string[]): MealPlanDraft {
  const allergenRecipe = SEED_RECIPE_LIBRARY.find((recipe) =>
    allergens.some((allergen) => recipe.tags.includes(`contains:${allergen}`)),
  );
  if (allergenRecipe === undefined) throw new Error('No seed recipe with that allergen');
  const firstDay = valid.days[0];
  if (firstDay === undefined) throw new Error('A draft needs at least one day');
  return {
    days: valid.days.map((day, index) =>
      index === 0
        ? {
            date: day.date,
            meals: [
              { slot: 'breakfast' as const, recipeId: allergenRecipe.id, servings: 1 },
              ...day.meals.slice(1),
            ],
          }
        : day,
    ),
  };
}

async function targetsForWeek(harness: TestHarness, token: string): Promise<NutritionTargets[]> {
  const response = await apiRequest(
    harness.app,
    `/v1/nutrition/targets?from=${WEEK_START}&to=2026-12-27`,
    { token },
  );
  expect(response.status).toBe(200);
  const body = await readJson<TargetsBody>(response);
  expect(body.targets).toHaveLength(7);
  return body.targets;
}

async function runNextJob(harness: TestHarness) {
  const runner = new JobRunner({
    db: harness.db,
    logger: harness.logger,
    handlers: createMealJobHandlers(harness.deps),
    now: harness.clock.now,
  });
  const row = await runner.processNext();
  if (row === null) throw new Error('No job was claimed');
  return row;
}

async function insertActiveMealPlan(
  harness: TestHarness,
  userId: string,
  days: MealPlan['days'],
  status: 'proposed' | 'active' | 'archived' = 'active',
): Promise<string> {
  const now = harness.clock.now();
  const id = uuidv7(now.getTime());
  await harness.db.insert(mealPlans).values({
    id,
    userId,
    weekStart: WEEK_START,
    status,
    days,
    createdAt: now,
    updatedAt: now,
  });
  return id;
}

type MealPlan = ReturnType<typeof MealPlanSchema.parse>;

describe('POST /v1/meal-plans/generate', () => {
  let harness: TestHarness | undefined;

  afterEach(async () => {
    await harness?.close().catch(() => undefined);
    harness = undefined;
  });

  it('requires auth, an AI key and AI consent', async () => {
    harness = await createHarness();
    const user = await signUp(harness);
    const noAuth = await apiRequest(harness.app, '/v1/meal-plans/generate', {
      method: 'POST',
      body: { weekStart: WEEK_START },
    });
    expect(noAuth.status).toBe(401);

    const disabled = await apiRequest(harness.app, '/v1/meal-plans/generate', {
      method: 'POST',
      token: user.accessToken,
      body: { weekStart: WEEK_START },
    });
    expect(disabled.status).toBe(503);
    expect((await readJson<ErrorBody>(disabled)).error.code).toBe('feature_unavailable');
  }, 60_000);

  it('returns 403 without consent, 400 for a bad body, and 202 when queued', async () => {
    const ai = createFakeAiClient();
    const withAi = await createHarness({ aiClient: ai });
    harness = withAi;
    await seedRecipeLibrary(withAi.db, withAi.clock.now());
    const user = await signUp(withAi);
    await completeProfileAndConsent(withAi, user, DEFAULT_DIETARY, false);

    const noConsent = await apiRequest(withAi.app, '/v1/meal-plans/generate', {
      method: 'POST',
      token: user.accessToken,
      body: { weekStart: WEEK_START },
    });
    expect(noConsent.status).toBe(403);
    expect((await readJson<ErrorBody>(noConsent)).error.code).toBe('consent_required');

    const badBody = await apiRequest(withAi.app, '/v1/meal-plans/generate', {
      method: 'POST',
      token: user.accessToken,
      body: { weekStart: 'not-a-date' },
    });
    expect(badBody.status).toBe(400);

    await completeProfileAndConsent(withAi, user);
    const queued = await apiRequest(withAi.app, '/v1/meal-plans/generate', {
      method: 'POST',
      token: user.accessToken,
      body: { weekStart: WEEK_START },
    });
    expect(queued.status).toBe(202);
    const body = await readJson<{ jobId: string }>(queued);
    const rows = await withAi.db.select().from(jobs).where(eq(jobs.id, body.jobId));
    expect(rows[0]?.kind).toBe(MEAL_PLAN_JOB_KIND);
    expect(rows[0]?.userId).toBe(user.userId);
    expect(rows[0]?.payload).toEqual({ userId: user.userId, weekStart: WEEK_START });
  });

  it('generates a validated plan into a pending proposal with the fake AI client', async () => {
    const ai = createFakeAiClient();
    const withAi = await createHarness({ aiClient: ai });
    harness = withAi;
    await seedRecipeLibrary(withAi.db, withAi.clock.now());
    const user = await signUp(withAi);
    await completeProfileAndConsent(withAi, user);
    const targets = await targetsForWeek(withAi, user.accessToken);
    const draft = buildValidDraft(targets, []);
    ai.push({ type: 'output', output: draft });

    const queued = await apiRequest(withAi.app, '/v1/meal-plans/generate', {
      method: 'POST',
      token: user.accessToken,
      body: { weekStart: WEEK_START },
    });
    expect(queued.status).toBe(202);
    const { jobId } = await readJson<{ jobId: string }>(queued);
    const finished = await runNextJob(withAi);
    expect(finished.id).toBe(jobId);
    expect(finished.status).toBe('succeeded');
    const result = finished.result as { proposalId: string };
    expect(typeof result.proposalId).toBe('string');

    const proposalRows = await withAi.db
      .select()
      .from(proposals)
      .where(eq(proposals.kind, 'meal_plan'));
    expect(proposalRows).toHaveLength(1);
    const row = proposalRows[0]!;
    const proposal = ProposalSchema.parse({
      id: row.id,
      userId: row.userId,
      kind: row.kind,
      payload: row.payload,
      summary: row.summary,
      status: row.status,
      createdBy: row.createdBy,
    });
    expect(proposal.status).toBe('pending');
    expect(proposal.createdBy).toBe('generator');
    expect(proposal.summary).toBe('Seven-day meal plan starting 21/12/2026');
    const plan = MealPlanSchema.parse(proposal.payload);
    expect(plan.userId).toBe(user.userId);
    expect(plan.weekStart).toBe(WEEK_START);
    expect(plan.status).toBe('proposed');
    expect(plan.days).toHaveLength(7);
    expect(validateMealPlan(plan, targets, DEFAULT_DIETARY, SEED_RECIPE_LIBRARY)).toEqual([]);

    expect(ai.requests).toHaveLength(1);
    const request = ai.requests[0]!;
    expect(request.system).toBe(MEAL_PLAN_SYSTEM_PROMPT);
    const content = request.messages[0]?.content;
    expect(typeof content).toBe('string');
    const messageText = typeof content === 'string' ? content : JSON.stringify(content);
    expect(messageText).toContain(WEEK_START);
    expect(messageText).toContain('Rolled oats');
    expect(messageText).not.toContain(user.email);
    expect(messageText).not.toContain('"displayName"');

    const jobResponse = await apiRequest(withAi.app, `/v1/jobs/${jobId}`, {
      token: user.accessToken,
    });
    const jobBody = await readJson<{ status: string; result: { proposalId: string } }>(jobResponse);
    expect(jobBody.status).toBe('succeeded');
    expect(jobBody.result.proposalId).toBe(row.id);
  }, 60_000);

  it('accepts a generated proposal, makes it current and archives the previous plan', async () => {
    const ai = createFakeAiClient();
    const withAi = await createHarness({ aiClient: ai });
    harness = withAi;
    await seedRecipeLibrary(withAi.db, withAi.clock.now());
    const user = await signUp(withAi);
    await completeProfileAndConsent(withAi, user);
    const previousPlanId = await insertActiveMealPlan(withAi, user.userId, [
      {
        date: WEEK_START,
        meals: [{ slot: 'breakfast', recipeId: SEED_RECIPE_LIBRARY[0]!.id, servings: 1 }],
      },
    ]);
    const targets = await targetsForWeek(withAi, user.accessToken);
    const draft = buildValidDraft(targets, []);
    ai.push({ type: 'output', output: draft });
    await apiRequest(withAi.app, '/v1/meal-plans/generate', {
      method: 'POST',
      token: user.accessToken,
      body: { weekStart: WEEK_START },
    });
    const finished = await runNextJob(withAi);
    expect(finished.status).toBe('succeeded');
    const { proposalId } = finished.result as { proposalId: string };
    const proposalRows = await withAi.db
      .select()
      .from(proposals)
      .where(eq(proposals.id, proposalId));
    const planned = MealPlanSchema.parse(proposalRows[0]?.payload);

    const accepted = await apiRequest(withAi.app, `/v1/proposals/${proposalId}/accept`, {
      method: 'POST',
      token: user.accessToken,
    });
    expect(accepted.status).toBe(200);
    const acceptedBody = ProposalSchema.parse(await readJson(accepted));
    expect(acceptedBody.status).toBe('accepted');

    const current = await apiRequest(withAi.app, '/v1/meal-plans/current', {
      token: user.accessToken,
    });
    expect(current.status).toBe(200);
    const currentBody = MealPlanSchema.parse(await readJson(current));
    expect(currentBody.id).toBe(planned.id);
    expect(currentBody.status).toBe('active');
    const archivedRows = await withAi.db
      .select()
      .from(mealPlans)
      .where(eq(mealPlans.id, previousPlanId));
    expect(archivedRows[0]?.status).toBe('archived');

    const again = await apiRequest(withAi.app, `/v1/proposals/${proposalId}/accept`, {
      method: 'POST',
      token: user.accessToken,
    });
    expect(again.status).toBe(409);
    expect((await readJson<ErrorBody>(again)).error.code).toBe('conflict');
  }, 60_000);

  it('accepts only pending, valid meal plan proposals owned by the user', async () => {
    harness = await createHarness();
    const user = await signUp(harness);
    const other = await signUp(harness, 'proposal-other@example.test');
    const now = harness.clock.now();
    const validPlan = MealPlanSchema.parse({
      id: uuidv7(now.getTime()),
      userId: user.userId,
      weekStart: WEEK_START,
      status: 'proposed',
      days: [
        {
          date: WEEK_START,
          meals: [{ slot: 'breakfast', recipeId: SEED_RECIPE_LIBRARY[0]!.id, servings: 1 }],
        },
      ],
    });
    const ids = {
      training: uuidv7(now.getTime()),
      invalid: uuidv7(now.getTime()),
      wrongUser: uuidv7(now.getTime()),
      valid: uuidv7(now.getTime()),
    };
    await harness.db.insert(proposals).values([
      {
        id: ids.training,
        userId: user.userId,
        kind: 'training_plan',
        payload: {},
        summary: 'Training plan',
        status: 'pending',
        createdBy: 'generator',
        createdAt: now,
        updatedAt: now,
      },
      {
        id: ids.invalid,
        userId: user.userId,
        kind: 'meal_plan',
        payload: { not: 'a plan' },
        summary: 'Bad meal plan',
        status: 'pending',
        createdBy: 'generator',
        createdAt: now,
        updatedAt: now,
      },
      {
        id: ids.wrongUser,
        userId: user.userId,
        kind: 'meal_plan',
        payload: { ...validPlan, userId: other.userId },
        summary: 'Someone else plan',
        status: 'pending',
        createdBy: 'generator',
        createdAt: now,
        updatedAt: now,
      },
      {
        id: ids.valid,
        userId: user.userId,
        kind: 'meal_plan',
        payload: validPlan,
        summary: 'Good meal plan',
        status: 'pending',
        createdBy: 'generator',
        createdAt: now,
        updatedAt: now,
      },
    ]);

    const training = await apiRequest(harness.app, `/v1/proposals/${ids.training}/accept`, {
      method: 'POST',
      token: user.accessToken,
    });
    expect(training.status).toBe(400);
    expect((await readJson<ErrorBody>(training)).error.code).toBe('validation_error');

    const invalid = await apiRequest(harness.app, `/v1/proposals/${ids.invalid}/accept`, {
      method: 'POST',
      token: user.accessToken,
    });
    expect(invalid.status).toBe(400);
    expect((await readJson<ErrorBody>(invalid)).error.code).toBe('validation_error');

    const wrongUser = await apiRequest(harness.app, `/v1/proposals/${ids.wrongUser}/accept`, {
      method: 'POST',
      token: user.accessToken,
    });
    expect(wrongUser.status).toBe(409);

    const otherCannotAccept = await apiRequest(harness.app, `/v1/proposals/${ids.valid}/accept`, {
      method: 'POST',
      token: other.accessToken,
    });
    expect(otherCannotAccept.status).toBe(404);

    const missing = await apiRequest(harness.app, `/v1/proposals/${uuidv7()}/accept`, {
      method: 'POST',
      token: user.accessToken,
    });
    expect(missing.status).toBe(404);

    const badId = await apiRequest(harness.app, '/v1/proposals/not-a-uuid/accept', {
      method: 'POST',
      token: user.accessToken,
    });
    expect(badId.status).toBe(400);

    const noAuth = await apiRequest(harness.app, `/v1/proposals/${ids.valid}/accept`, {
      method: 'POST',
    });
    expect(noAuth.status).toBe(401);

    const accepted = await apiRequest(harness.app, `/v1/proposals/${ids.valid}/accept`, {
      method: 'POST',
      token: user.accessToken,
    });
    expect(accepted.status).toBe(200);
    expect(ProposalSchema.parse(await readJson(accepted)).status).toBe('accepted');
    const current = await apiRequest(harness.app, '/v1/meal-plans/current', {
      token: user.accessToken,
    });
    expect(MealPlanSchema.parse(await readJson(current)).id).toBe(validPlan.id);
  }, 60_000);

  it('sends an allergen violation back for one repair and accepts the repaired plan', async () => {
    const ai = createFakeAiClient();
    const withAi = await createHarness({ aiClient: ai });
    harness = withAi;
    await seedRecipeLibrary(withAi.db, withAi.clock.now());
    const user = await signUp(withAi);
    const dietary: DietaryPrefs = { ...DEFAULT_DIETARY, allergens: ['egg'] };
    await completeProfileAndConsent(withAi, user, dietary);
    const targets = await targetsForWeek(withAi, user.accessToken);
    const valid = buildValidDraft(targets, dietary.allergens);
    const allergenDraft = draftWithAllergen(valid, ['egg']);
    ai.push({ type: 'output', output: allergenDraft });
    ai.push({ type: 'output', output: valid });

    const queued = await apiRequest(withAi.app, '/v1/meal-plans/generate', {
      method: 'POST',
      token: user.accessToken,
      body: { weekStart: WEEK_START },
    });
    expect(queued.status).toBe(202);
    const finished = await runNextJob(withAi);
    expect(finished.status).toBe('succeeded');
    expect(ai.requests).toHaveLength(2);
    const repairMessages = JSON.stringify(ai.requests[1]?.messages);
    expect(repairMessages).toContain('allergen');
    const rows = await withAi.db.select().from(proposals);
    const plan = MealPlanSchema.parse(rows[0]?.payload);
    expect(validateMealPlan(plan, targets, dietary, SEED_RECIPE_LIBRARY)).toEqual([]);
  });

  it('rejects allergen plans whose single repair still fails validation', async () => {
    const ai = createFakeAiClient();
    const withAi = await createHarness({ aiClient: ai });
    harness = withAi;
    await seedRecipeLibrary(withAi.db, withAi.clock.now());
    const user = await signUp(withAi);
    const dietary: DietaryPrefs = { ...DEFAULT_DIETARY, allergens: ['egg'] };
    await completeProfileAndConsent(withAi, user, dietary);
    const targets = await targetsForWeek(withAi, user.accessToken);
    const valid = buildValidDraft(targets, dietary.allergens);
    const allergenDraft = draftWithAllergen(valid, ['egg']);
    ai.push({ type: 'output', output: allergenDraft });
    ai.push({ type: 'output', output: allergenDraft });

    await apiRequest(withAi.app, '/v1/meal-plans/generate', {
      method: 'POST',
      token: user.accessToken,
      body: { weekStart: WEEK_START },
    });
    const finished = await runNextJob(withAi);
    expect(finished.status).toBe('failed');
    expect(finished.error?.code).toBe('validation_error');
    expect(finished.error?.message).toContain('failed validation');
    expect(ai.requests).toHaveLength(2);
    const rows = await withAi.db.select().from(proposals);
    expect(rows).toHaveLength(0);
  });

  it('records an AI refusal as a failed job without a proposal', async () => {
    const ai = createFakeAiClient();
    const withAi = await createHarness({ aiClient: ai });
    harness = withAi;
    await seedRecipeLibrary(withAi.db, withAi.clock.now());
    const user = await signUp(withAi);
    await completeProfileAndConsent(withAi, user);
    ai.push({ type: 'refusal' });
    await apiRequest(withAi.app, '/v1/meal-plans/generate', {
      method: 'POST',
      token: user.accessToken,
      body: { weekStart: WEEK_START },
    });
    const finished = await runNextJob(withAi);
    expect(finished.status).toBe('failed');
    expect(finished.error?.code).toBe('upstream_error');
    expect(finished.error?.message).toContain('refused');
    const rows = await withAi.db.select().from(proposals);
    expect(rows).toHaveLength(0);
  });

  it('fails the job cleanly when profile, consent, AI key or library is missing', async () => {
    const ai = createFakeAiClient();
    const withAi = await createHarness({ aiClient: ai });
    harness = withAi;
    const user = await signUp(withAi);

    await enqueueJob(
      withAi.db,
      {
        kind: MEAL_PLAN_JOB_KIND,
        payload: { userId: user.userId, weekStart: WEEK_START },
        userId: user.userId,
        maxAttempts: 1,
      },
      withAi.clock.now(),
    );
    const noConsent = await runNextJob(withAi);
    expect(noConsent.status).toBe('failed');
    expect(noConsent.error?.code).toBe('consent_required');

    await completeProfileAndConsent(withAi, user);
    await enqueueJob(
      withAi.db,
      {
        kind: MEAL_PLAN_JOB_KIND,
        payload: { userId: user.userId, weekStart: WEEK_START },
        userId: user.userId,
        maxAttempts: 1,
      },
      withAi.clock.now(),
    );
    const noRecipes = await runNextJob(withAi);
    expect(noRecipes.status).toBe('failed');
    expect(noRecipes.error?.code).toBe('feature_unavailable');

    await seedRecipeLibrary(withAi.db, withAi.clock.now());
    const incomplete = await signUp(withAi, 'incomplete-user@example.test');
    await apiRequest(withAi.app, '/v1/me/consent', {
      method: 'PUT',
      token: incomplete.accessToken,
      body: { aiProcessing: true, aiSources: [] },
    });
    await enqueueJob(
      withAi.db,
      {
        kind: MEAL_PLAN_JOB_KIND,
        payload: { userId: incomplete.userId, weekStart: WEEK_START },
        userId: incomplete.userId,
        maxAttempts: 1,
      },
      withAi.clock.now(),
    );
    const badProfile = await runNextJob(withAi);
    expect(badProfile.status).toBe('failed');
    expect(badProfile.error?.code).toBe('validation_error');
  });

  it('fails a queued job with feature_unavailable when no AI client exists', async () => {
    harness = await createHarness();
    const user = await signUp(harness);
    await completeProfileAndConsent(harness, user);
    await seedRecipeLibrary(harness.db, harness.clock.now());
    await enqueueJob(
      harness.db,
      {
        kind: MEAL_PLAN_JOB_KIND,
        payload: { userId: user.userId, weekStart: WEEK_START },
        userId: user.userId,
        maxAttempts: 1,
      },
      harness.clock.now(),
    );
    const finished = await runNextJob(harness);
    expect(finished.status).toBe('failed');
    expect(finished.error?.code).toBe('feature_unavailable');
  }, 60_000);
});

describe('GET /v1/meal-plans/current and PATCH /v1/meal-plans/:id/meals', () => {
  let harness: TestHarness;
  let user: SignedUpUser;

  const breakfast = () => recipeByTitle('Overnight oats with berries');
  const lunch = () => recipeByTitle('Tuna and bean salad');
  const dinner = () => recipeByTitle('Baked hoki with kumara mash and peas');

  beforeEach(async () => {
    harness = await createHarness();
    user = await signUp(harness);
    await completeProfileAndConsent(harness, user, DEFAULT_DIETARY, false);
    await seedRecipeLibrary(harness.db, harness.clock.now());
  });

  afterEach(async () => {
    await harness.close().catch(() => undefined);
  });

  function sampleDays(): MealPlan['days'] {
    return [
      {
        date: '2026-12-21',
        meals: [
          { slot: 'breakfast', recipeId: breakfast().id, servings: 1 },
          { slot: 'lunch', recipeId: lunch().id, servings: 1 },
          { slot: 'dinner', recipeId: dinner().id, servings: 1 },
        ],
      },
      {
        date: '2026-12-22',
        meals: [
          { slot: 'breakfast', recipeId: breakfast().id, servings: 1 },
          { slot: 'lunch', recipeId: lunch().id, servings: 1 },
          {
            slot: 'dinner',
            recipeId: recipeByTitle('Chicken and vegetable stir-fry with rice').id,
            servings: 1,
          },
        ],
      },
    ];
  }

  it('returns the active meal plan and isolates it per user', async () => {
    const missing = await apiRequest(harness.app, '/v1/meal-plans/current', {
      token: user.accessToken,
    });
    expect(missing.status).toBe(404);
    expect((await readJson<ErrorBody>(missing)).error.code).toBe('not_found');

    const archivedId = await insertActiveMealPlan(harness, user.userId, sampleDays(), 'archived');
    const activeId = await insertActiveMealPlan(harness, user.userId, sampleDays(), 'active');
    expect(archivedId).not.toBe(activeId);
    const response = await apiRequest(harness.app, '/v1/meal-plans/current', {
      token: user.accessToken,
    });
    expect(response.status).toBe(200);
    const body = MealPlanSchema.parse(await readJson(response));
    expect(body.id).toBe(activeId);
    expect(body.status).toBe('active');
    expect(body.days).toHaveLength(2);

    const other = await signUp(harness, 'other@example.test');
    const forbidden = await apiRequest(harness.app, '/v1/meal-plans/current', {
      token: other.accessToken,
    });
    expect(forbidden.status).toBe(404);

    const noAuth = await apiRequest(harness.app, '/v1/meal-plans/current');
    expect(noAuth.status).toBe(401);
  });

  it('allows only one active meal plan per user', async () => {
    await insertActiveMealPlan(harness, user.userId, sampleDays(), 'active');
    await expect(
      insertActiveMealPlan(harness, user.userId, sampleDays(), 'active'),
    ).rejects.toThrow();
  });

  it('rejects swaps on proposed or archived plans', async () => {
    for (const status of ['proposed', 'archived'] as const) {
      const planId = await insertActiveMealPlan(harness, user.userId, sampleDays(), status);
      const response = await apiRequest(harness.app, `/v1/meal-plans/${planId}/meals`, {
        method: 'PATCH',
        token: user.accessToken,
        body: { date: '2026-12-21', slot: 'lunch', servings: 2 },
      });
      expect(response.status, status).toBe(409);
      expect((await readJson<ErrorBody>(response)).error.code).toBe('conflict');
    }
  });

  it('persists two concurrent swaps to different slots', async () => {
    const planId = await insertActiveMealPlan(harness, user.userId, sampleDays());
    const newLunch = recipeByTitle('Chicken and kumara salad bowl');
    const newSnack = recipeByTitle('Apple with peanut butter');
    const [first, second] = await Promise.all([
      apiRequest(harness.app, `/v1/meal-plans/${planId}/meals`, {
        method: 'PATCH',
        token: user.accessToken,
        body: { date: '2026-12-21', slot: 'lunch', recipeId: newLunch.id, servings: 2 },
      }),
      apiRequest(harness.app, `/v1/meal-plans/${planId}/meals`, {
        method: 'PATCH',
        token: user.accessToken,
        body: { date: '2026-12-21', slot: 'snack', recipeId: newSnack.id },
      }),
    ]);
    expect(first.status).toBe(200);
    expect(second.status).toBe(200);
    const current = await apiRequest(harness.app, '/v1/meal-plans/current', {
      token: user.accessToken,
    });
    const currentBody = MealPlanSchema.parse(await readJson(current));
    const meals = currentBody.days[0]?.meals;
    expect(meals?.find((meal) => meal.slot === 'lunch')).toEqual({
      slot: 'lunch',
      recipeId: newLunch.id,
      servings: 2,
    });
    expect(meals?.find((meal) => meal.slot === 'snack')).toEqual({
      slot: 'snack',
      recipeId: newSnack.id,
      servings: 1,
    });
  });

  it('swaps an existing meal, updates servings and adds a new slot', async () => {
    const planId = await insertActiveMealPlan(harness, user.userId, sampleDays());
    const swapped = recipeByTitle('Banana cottage cheese pancakes');

    const replace = await apiRequest(harness.app, `/v1/meal-plans/${planId}/meals`, {
      method: 'PATCH',
      token: user.accessToken,
      body: {
        date: '2026-12-21',
        slot: 'breakfast',
        recipeId: swapped.id,
        servings: 1.5,
      },
    });
    expect(replace.status).toBe(200);
    const replaced = MealPlanSchema.parse(await readJson(replace));
    expect(replaced.days[0]?.meals[0]).toEqual({
      slot: 'breakfast',
      recipeId: swapped.id,
      servings: 1.5,
    });

    const added = await apiRequest(harness.app, `/v1/meal-plans/${planId}/meals`, {
      method: 'PATCH',
      token: user.accessToken,
      body: {
        date: '2026-12-21',
        slot: 'snack',
        recipeId: recipeByTitle('Apple with peanut butter').id,
      },
    });
    expect(added.status).toBe(200);
    const addedBody = MealPlanSchema.parse(await readJson(added));
    expect(addedBody.days[0]?.meals.at(-1)).toEqual({
      slot: 'snack',
      recipeId: recipeByTitle('Apple with peanut butter').id,
      servings: 1,
    });

    const servingsOnly = await apiRequest(harness.app, `/v1/meal-plans/${planId}/meals`, {
      method: 'PATCH',
      token: user.accessToken,
      body: { date: '2026-12-22', slot: 'lunch', servings: 2 },
    });
    expect(servingsOnly.status).toBe(200);
    const servingsBody = MealPlanSchema.parse(await readJson(servingsOnly));
    expect(servingsBody.days[1]?.meals[1]).toEqual({
      slot: 'lunch',
      recipeId: lunch().id,
      servings: 2,
    });

    const current = await apiRequest(harness.app, '/v1/meal-plans/current', {
      token: user.accessToken,
    });
    const currentBody = MealPlanSchema.parse(await readJson(current));
    expect(currentBody.days[0]?.meals.map((meal) => meal.slot)).toEqual([
      'breakfast',
      'lunch',
      'dinner',
      'snack',
    ]);
  });

  it('rejects allergens, dietary violations, duplicate dinners and slow weeknight dinners', async () => {
    const eggUser = await signUp(harness, 'egg-free@example.test');
    await completeProfileAndConsent(
      harness,
      eggUser,
      { ...DEFAULT_DIETARY, allergens: ['egg'] },
      false,
    );
    const eggPlanId = await insertActiveMealPlan(harness, eggUser.userId, sampleDays());
    const eggRecipe = recipeByTitle('Silverbeet and feta omelette');
    const allergen = await apiRequest(harness.app, `/v1/meal-plans/${eggPlanId}/meals`, {
      method: 'PATCH',
      token: eggUser.accessToken,
      body: { date: '2026-12-21', slot: 'lunch', recipeId: eggRecipe.id },
    });
    expect(allergen.status).toBe(400);
    const allergenBody = await readJson<ErrorBody>(allergen);
    expect(allergenBody.error.code).toBe('validation_error');
    expect(JSON.stringify(allergenBody.error.details)).toContain('allergen');

    const veganUser = await signUp(harness, 'vegan@example.test');
    await completeProfileAndConsent(
      harness,
      veganUser,
      { ...DEFAULT_DIETARY, pattern: 'vegan' },
      false,
    );
    const veganPlanId = await insertActiveMealPlan(harness, veganUser.userId, sampleDays());
    const meatRecipe = recipeByTitle('Chicken and vegetable stir-fry with rice');
    const pattern = await apiRequest(harness.app, `/v1/meal-plans/${veganPlanId}/meals`, {
      method: 'PATCH',
      token: veganUser.accessToken,
      body: { date: '2026-12-21', slot: 'lunch', recipeId: meatRecipe.id },
    });
    expect(pattern.status).toBe(400);
    expect(JSON.stringify((await readJson<ErrorBody>(pattern)).error.details)).toContain(
      'dietary_pattern',
    );

    const planId = await insertActiveMealPlan(harness, user.userId, sampleDays());
    const duplicate = await apiRequest(harness.app, `/v1/meal-plans/${planId}/meals`, {
      method: 'PATCH',
      token: user.accessToken,
      body: { date: '2026-12-22', slot: 'dinner', recipeId: dinner().id },
    });
    expect(duplicate.status).toBe(400);
    expect(JSON.stringify((await readJson<ErrorBody>(duplicate)).error.details)).toContain(
      'duplicate_dinner',
    );

    const slowDinner = recipeByTitle('Roast chicken, pumpkin and kumara traybake');
    const slow = await apiRequest(harness.app, `/v1/meal-plans/${planId}/meals`, {
      method: 'PATCH',
      token: user.accessToken,
      body: { date: '2026-12-21', slot: 'dinner', recipeId: slowDinner.id },
    });
    expect(slow.status).toBe(400);
    expect(JSON.stringify((await readJson<ErrorBody>(slow)).error.details)).toContain(
      'weeknight_time_limit',
    );
  });

  it('returns 400 for invalid swap inputs and 404 for missing or other users plans', async () => {
    const planId = await insertActiveMealPlan(harness, user.userId, sampleDays());
    const cases: { body: unknown; contains: string }[] = [
      { body: { date: '2026-12-30', slot: 'lunch', recipeId: lunch().id }, contains: 'date' },
      { body: { date: '2026-12-21', slot: 'snack' }, contains: 'recipeId' },
      { body: { date: '2026-12-21', slot: 'snack', servings: 1 }, contains: 'new meal' },
      {
        body: {
          date: '2026-12-21',
          slot: 'lunch',
          recipeId: '01936c8e-1c2a-7000-8000-000000000fff',
        },
        contains: 'Recipe not found',
      },
      { body: { date: '2026-12-21', slot: 'lunch' }, contains: 'recipeId' },
      { body: { date: '2026-12-21', slot: 'lunch', extra: true }, contains: 'body' },
    ];
    for (const testCase of cases) {
      const response = await apiRequest(harness.app, `/v1/meal-plans/${planId}/meals`, {
        method: 'PATCH',
        token: user.accessToken,
        body: testCase.body,
      });
      expect(response.status).toBe(400);
      expect(
        JSON.stringify(await readJson<ErrorBody>(response)),
        JSON.stringify(testCase.body),
      ).toContain(testCase.contains);
    }

    const missing = await apiRequest(harness.app, `/v1/meal-plans/${uuidv7()}/meals`, {
      method: 'PATCH',
      token: user.accessToken,
      body: { date: '2026-12-21', slot: 'lunch', servings: 2 },
    });
    expect(missing.status).toBe(404);

    const other = await signUp(harness, 'other-plan@example.test');
    const forbidden = await apiRequest(harness.app, `/v1/meal-plans/${planId}/meals`, {
      method: 'PATCH',
      token: other.accessToken,
      body: { date: '2026-12-21', slot: 'lunch', servings: 2 },
    });
    expect(forbidden.status).toBe(404);

    const badId = await apiRequest(harness.app, '/v1/meal-plans/not-a-uuid/meals', {
      method: 'PATCH',
      token: user.accessToken,
      body: { date: '2026-12-21', slot: 'lunch', servings: 2 },
    });
    expect(badId.status).toBe(400);

    const noAuth = await apiRequest(harness.app, `/v1/meal-plans/${planId}/meals`, {
      method: 'PATCH',
      body: { date: '2026-12-21', slot: 'lunch', servings: 2 },
    });
    expect(noAuth.status).toBe(401);
  });
});

describe('POST /v1/grocery-lists from a stored meal plan', () => {
  let harness: TestHarness;

  beforeEach(async () => {
    harness = await createHarness();
    await seedRecipeLibrary(harness.db, harness.clock.now());
  });

  afterEach(async () => {
    await harness.close();
  });

  it('builds the items when the app sends only the plan id', async () => {
    const user = await signUp(harness, 'shopper@example.test');
    const oats = recipeByTitle('Overnight oats with berries');
    const mealPlanId = await insertActiveMealPlan(harness, user.userId, [
      { date: WEEK_START, meals: [{ slot: 'breakfast', recipeId: oats.id, servings: 2 }] },
    ]);
    const response = await apiRequest(harness.app, '/v1/grocery-lists', {
      method: 'POST',
      token: user.accessToken,
      body: { title: 'This week', mealPlanId },
    });
    expect(response.status).toBe(201);
    const list = await readJson<{ items: { name: string }[] }>(response);
    expect(list.items.map((item) => item.name)).toContain('Rolled oats');

    const other = await signUp(harness, 'other@example.test');
    const theirs = await apiRequest(harness.app, '/v1/grocery-lists', {
      method: 'POST',
      token: other.accessToken,
      body: { title: 'Not mine', mealPlanId },
    });
    expect((await readJson<{ items: unknown[] }>(theirs)).items).toEqual([]);
  });
});
