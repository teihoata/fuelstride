/**
 * A local server filled with the realistic person, for trying the apps against. Everything is
 * invented and held in memory: no Postgres, no Garmin, and no email is sent. See docs/RUNBOOK.md.
 */
import { addDays, localDateInTimeZone, type Proposal, type Recipe } from '@fuelstride/core';
import { resolveGeminiModel } from '@fuelstride/ai';
import type { TrainingPlanDraft } from '@fuelstride/ai';

import { createCoachDataPort } from '../../src/ai/coachDataPort.js';
import { uuidv7 } from '../../src/crypto.js';
import { nationalAveragePrices } from '../../src/db/schema.js';
import { createLogger } from '../../src/logger.js';
import { startServer } from '../../src/start.js';
import { PERSON_EMAIL, PERSON_PROFILE } from './person.js';
import { createWorld, type World } from './world.js';

/** Invented prices, so that grocery estimates have something to work with. */
const PRICES = [
  ['Rolled oats', 549, 'kg'],
  ['Bananas', 329, 'kg'],
  ['Standard milk', 285, 'l'],
  ['Brown eggs', 75, 'each'],
  ['Brown rice', 420, 'kg'],
  ['Chicken breast', 1599, 'kg'],
  ['Broccoli', 890, 'kg'],
  ['Kumara', 699, 'kg'],
  ['Greek yoghurt', 750, 'kg'],
] as const;

/** A goal, an accepted plan, a week of meals and its grocery list, so no screen is empty. */
async function fillContent(world: World, today: string): Promise<void> {
  await world.harness.db.insert(nationalAveragePrices).values(
    PRICES.map(([name, unitPriceCents, unitPriceBasis]) => ({
      id: uuidv7(world.clock.now().getTime()),
      name,
      unitPriceCents,
      unitPriceBasis,
      observedAt: world.clock.now(),
    })),
  );
  const goal = await world.send<{ id: string }>('POST', '/v1/goals', {
    kind: 'event',
    title: 'Auckland Marathon',
    sport: 'run',
    targetDate: addDays(today, 120),
    // Every day open, so the invented plan fits whichever weekday the server starts on.
    availability: { daysPerWeek: 6, minutesPerDay: [150, 150, 150, 150, 150, 150, 150] },
    constraints: [],
  });
  const sessions = [
    { offset: 0, sport: 'run', title: 'Easy run', minutes: 45, intensity: 'easy' },
    { offset: 2, sport: 'strength', title: 'Strength', minutes: 40, intensity: 'strength' },
    { offset: 3, sport: 'run', title: 'Tempo run', minutes: 50, intensity: 'tempo' },
    { offset: 5, sport: 'run', title: 'Long run', minutes: 100, intensity: 'easy' },
  ] as const;
  const plan: TrainingPlanDraft = {
    rationale: 'Invented plan for trying the app: holds your volume and builds gently.',
    weeks: [0, 1, 2, 3].map((week) => ({
      focus: week === 3 ? 'Recovery' : 'Base',
      plannedLoad: week === 3 ? 300 : 400,
      days: sessions.map((session) => ({
        date: addDays(today, week * 7 + session.offset),
        sport: session.sport,
        title: session.title,
        purpose: 'Marathon base',
        durationMin: session.minutes,
        intensity: session.intensity,
        steps: [{ description: 'Steady', durationMin: session.minutes }],
      })),
    })),
  };
  world.ai.push({ type: 'output', output: plan });
  await world.send('POST', '/v1/plans/generate', { goalId: goal.id });
  await world.runJobs();
  const pending = await world.get<{ items: Proposal[] }>('/v1/proposals?status=pending');
  await world.send('POST', `/v1/proposals/${pending.items[0]?.id ?? ''}/accept`);

  const { items } = await world.get<{ items: Recipe[] }>('/v1/recipes?limit=100');
  const pick = (tag: string, index: number): Recipe => {
    const suitable = items.filter(
      (recipe) =>
        recipe.tags.includes(tag) &&
        !recipe.tags.includes('contains:peanuts') &&
        !recipe.ingredients.some((ingredient) => /mushroom/i.test(ingredient.name)),
    );
    const recipe = suitable[index % suitable.length];
    if (recipe === undefined) throw new Error(`No suitable ${tag} recipe`);
    return recipe;
  };
  const slots = ['breakfast', 'lunch', 'dinner', 'snack'] as const;
  const meals = {
    id: uuidv7(world.clock.now().getTime()),
    userId: world.user.userId,
    weekStart: today,
    status: 'active' as const,
    days: [0, 1, 2, 3, 4, 5, 6].map((day) => ({
      date: addDays(today, day),
      meals: slots.map((slot) => ({ slot, recipeId: pick(slot, day).id, servings: 1 })),
    })),
  };
  const port = createCoachDataPort(world.harness.db, world.user.userId, world.clock.now);
  const proposal = await port.createProposal({
    kind: 'meal_plan',
    summary: 'This week’s meals',
    payload: meals,
  });
  await world.send('POST', `/v1/proposals/${proposal.id}/accept`);
  const chosen = new Set(meals.days.flatMap((day) => day.meals.map((meal) => meal.recipeId)));
  await world.send('POST', '/v1/grocery-lists', {
    title: 'This week',
    mealPlan: meals,
    recipes: items.filter((recipe) => chosen.has(recipe.id)),
  });
}

const now = new Date();
const world = await createWorld({ now: now.toISOString() });
await fillContent(world, localDateInTimeZone(now.toISOString(), PERSON_PROFILE.timeZone));
// From here the clock is the real one.
world.clock.set(Date.now());
const tick = setInterval(() => {
  world.clock.set(Date.now());
}, 1000);

const geminiApiKey = process.env.GEMINI_API_KEY;
const logger = createLogger('info');
const running = await startServer({
  config: {
    ...world.harness.config,
    host: process.env.HOST ?? '127.0.0.1',
    port: Number(process.env.PORT ?? 8787),
    logLevel: 'info',
    aiProvider: 'gemini',
    geminiApiKey,
    geminiModel: resolveGeminiModel(process.env.FUELSTRIDE_GEMINI_MODEL),
    rateLimits: { ...world.harness.config.rateLimits, userMax: 1000, ipMax: 1000, authMax: 100 },
    warnings: [],
  },
  logger,
  database: {
    db: world.harness.db,
    migrate: () => Promise.resolve(),
    close: world.harness.destroy,
  },
  adapters: { garmin: world.adapter },
});
logger.info(
  `Sign in as ${PERSON_EMAIL}; the code appears in this log. AI is ${
    geminiApiKey === undefined ? 'off (run with GEMINI_API_KEY to turn it on)' : 'on (Gemini)'
  }.`,
);

const stop = (): void => {
  clearInterval(tick);
  void running.close().then(() => {
    process.exit(0);
  });
};
process.on('SIGINT', stop);
process.on('SIGTERM', stop);
