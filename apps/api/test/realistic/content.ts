/** A goal, an accepted plan, a week of meals, a grocery list and prices for a world. */
import { addDays, type Proposal, type Recipe } from '@fuelstride/core';
import type { TrainingPlanDraft } from '@fuelstride/ai';

import { createCoachDataPort } from '../../src/ai/coachDataPort.js';
import { uuidv7 } from '../../src/crypto.js';
import { nationalAveragePrices } from '../../src/db/schema.js';
import type { World } from './world.js';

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
export async function fillContent(world: World, today: string): Promise<void> {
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
