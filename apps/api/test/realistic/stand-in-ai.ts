/**
 * A stand-in for the model, for `live.ts`: it reads the context each generator sends and answers
 * with a draft that passes the same guardrails a real answer must. No network, no key.
 */
import {
  runCoachTurn,
  type AiCallResult,
  type AiClient,
  type CoachAgent,
  type StructuredRequest,
} from '@fuelstride/ai';
import { createFakeCoachClient, type FakeCoachResponse } from '@fuelstride/ai/testing';
import {
  addDays,
  validateMealPlan,
  weekdayMondayZero,
  type DietaryPrefs,
  type MealPlan,
  type NutritionTargets,
  type Recipe,
} from '@fuelstride/core';

/** The library the meal plan is checked against; the server fills it in after seeding. */
export interface StandInLibrary {
  recipes: readonly Recipe[];
}

interface PlanContext {
  startDate: string;
  weeks: number;
  goal: {
    kind: string;
    targetDate?: string;
    availability: { daysPerWeek: number; minutesPerDay: number[] };
  };
  history?: { date: string; load: number }[];
}

interface MealContext {
  weekStart: string;
  profile: { dietary: DietaryPrefs };
  targets: NutritionTargets[];
}

function contextOf(request: StructuredRequest<unknown>): unknown {
  const content = request.messages[0]?.content;
  const text = typeof content === 'string' ? content : '';
  return JSON.parse(text.slice(text.indexOf('\n') + 1));
}

const SESSIONS = [
  { sport: 'run', title: 'Easy run', intensity: 'easy', minutes: 45 },
  { sport: 'strength', title: 'Strength', intensity: 'strength', minutes: 40 },
  { sport: 'run', title: 'Tempo run', intensity: 'tempo', minutes: 50 },
  { sport: 'run', title: 'Long run', intensity: 'easy', minutes: 100 },
] as const;

function trainingPlan(context: PlanContext): unknown {
  const recent = (context.history ?? []).filter(
    (day) => day.date >= addDays(context.startDate, -7) && day.date < context.startDate,
  );
  const last = recent.reduce((total, day) => total + day.load, 0);
  const load = Math.round(last > 0 ? Math.min(last, 450) : 80);
  const { availability, targetDate, kind } = context.goal;
  return {
    rationale:
      'This plan holds your recent volume with one tempo session and one long run a week, and ' +
      'keeps at least one full rest day.',
    weeks: Array.from({ length: context.weeks }, (_, week) => {
      const start = addDays(context.startDate, week * 7);
      const open = [0, 1, 2, 3, 4, 5, 6]
        .map((offset) => addDays(start, offset))
        .filter((date) => (availability.minutesPerDay[weekdayMondayZero(date)] ?? 0) > 0);
      const count = Math.min(SESSIONS.length, availability.daysPerWeek, open.length, 6);
      // Spread across the open days, so hard days are not neighbours.
      const dates = Array.from(
        { length: count },
        (_, index) => open[Math.floor((index * open.length) / count)] ?? start,
      );
      const eventWeek =
        kind === 'event' &&
        targetDate !== undefined &&
        targetDate >= start &&
        targetDate <= addDays(start, 6);
      return {
        focus: eventWeek ? 'Taper' : week % 4 === 3 ? 'Recovery' : 'Base',
        plannedLoad: eventWeek ? Math.round(load * 0.6) : load,
        days: dates.map((date, index) => {
          const session = SESSIONS[index] ?? SESSIONS[0];
          const minutes = Math.min(
            session.minutes,
            availability.minutesPerDay[weekdayMondayZero(date)] ?? session.minutes,
          );
          return {
            date,
            sport: session.sport,
            title: session.title,
            purpose: 'Build towards your goal',
            durationMin: minutes,
            intensity: session.intensity,
            steps: [
              { description: 'Warm up', durationMin: Math.min(10, minutes) },
              { description: 'Main set, steady', durationMin: Math.max(1, minutes - 10) },
            ],
          };
        }),
      };
    }),
  };
}

const SLOTS = ['breakfast', 'lunch', 'dinner', 'snack'] as const;
const SERVINGS = Array.from({ length: 15 }, (_, index) => 0.5 + index * 0.25);

function mealPlan(context: MealContext, library: StandInLibrary): unknown {
  const usedDinners = new Set<string>();
  const days = [0, 1, 2, 3, 4, 5, 6].map((offset) => {
    const date = addDays(context.weekStart, offset);
    const target = context.targets.find((item) => item.date === date) ?? context.targets[0];
    if (target === undefined) throw new Error('No nutrition target was sent');
    const violationsOf = (meals: MealPlan['days'][number]['meals']) =>
      validateMealPlan(
        {
          id: '01936c8e-1c2a-7000-8000-00000000aaaa',
          userId: '01936c8e-1c2a-7000-8000-00000000bbbb',
          weekStart: context.weekStart,
          status: 'proposed',
          days: [{ date, meals }],
        },
        target,
        context.profile.dietary,
        library.recipes,
      );
    const suitable = SLOTS.map((slot) =>
      library.recipes.filter(
        (recipe) =>
          recipe.tags.includes(slot) &&
          violationsOf([{ slot, recipeId: recipe.id, servings: 1 }]).every(
            (violation) =>
              violation.type !== 'allergen' &&
              violation.type !== 'excluded_food' &&
              violation.type !== 'dietary_pattern' &&
              violation.type !== 'weeknight_time_limit',
          ),
      ),
    );
    for (let attempt = 0; attempt < 200; attempt += 1) {
      const picks = suitable.map((recipes, index) => {
        const open = index === 2 ? recipes.filter((item) => !usedDinners.has(item.id)) : recipes;
        return open[(offset + attempt * (index + 1)) % Math.max(1, open.length)];
      });
      if (picks.some((pick) => pick === undefined)) continue;
      const chosen = picks as Recipe[];
      let best: { servings: number[]; miss: number } | undefined;
      for (const a of SERVINGS)
        for (const b of SERVINGS)
          for (const c of SERVINGS)
            for (const d of SERVINGS) {
              const servings = [a, b, c, d];
              let energy = 0;
              let protein = 0;
              chosen.forEach((recipe, index) => {
                energy += recipe.perServing.energyKJ * (servings[index] ?? 0);
                protein += recipe.perServing.proteinG * (servings[index] ?? 0);
              });
              const miss =
                Math.abs(energy - target.energyKJ) / target.energyKJ +
                Math.abs(protein - target.proteinG) / target.proteinG +
                (Math.max(...servings) - Math.min(...servings)) / 100;
              if (best === undefined || miss < best.miss) best = { servings, miss };
            }
      const meals = SLOTS.map((slot, index) => ({
        slot,
        recipeId: chosen[index]?.id ?? '',
        servings: best?.servings[index] ?? 1,
      }));
      if (violationsOf(meals).length === 0) {
        usedDinners.add(meals[2]?.recipeId ?? '');
        return { date, meals };
      }
    }
    throw new Error(`No suitable day of meals for ${date}`);
  });
  return { days };
}

const RECEIPT = {
  retailer: 'paknsave',
  storeName: 'Invented Store Albany',
  lines: [
    { name: 'Rolled oats', packSize: 1, packUnit: 'kg', priceCents: 529, isSpecial: false },
    { name: 'Standard milk', packSize: 2, packUnit: 'l', priceCents: 549, isSpecial: false },
    { name: 'Bananas', packSize: 1.2, packUnit: 'kg', priceCents: 395, isSpecial: true },
    { name: 'Chicken breast', packSize: 650, packUnit: 'g', priceCents: 1099, isSpecial: false },
  ],
};

export function createStandInAi(library: StandInLibrary): AiClient {
  return {
    model: 'stand-in',
    effort: 'medium',
    completeStructured<T>(request: StructuredRequest<T>): Promise<AiCallResult<T>> {
      const hasImage = request.messages.some(
        (message) =>
          typeof message.content !== 'string' &&
          message.content.some((part) => part.type === 'image'),
      );
      let output: unknown = RECEIPT;
      if (!hasImage) {
        const context = contextOf(request) as Record<string, unknown>;
        output =
          'weekStart' in context
            ? mealPlan(context as unknown as MealContext, library)
            : trainingPlan(context as unknown as PlanContext);
      }
      return Promise.resolve({
        ok: true,
        value: request.schema.parse(output),
        stopReason: 'end_turn',
      });
    },
  };
}

/** A coach that reads through the real tools, then answers; asked for bananas, it proposes them. */
export function createStandInCoach(): CoachAgent {
  return {
    model: 'stand-in',
    effort: 'medium',
    stream: (input) => {
      const script: FakeCoachResponse[] = [
        {
          type: 'tool_use',
          calls: [{ name: 'get_profile_and_goal' }, { name: 'get_training_summary' }],
        },
      ];
      if (/banana/i.test(input.message)) {
        script.push({
          type: 'tool_use',
          calls: [
            {
              name: 'propose_grocery_change',
              input: {
                summary: 'Add 6 bananas to your grocery list',
                changes: [
                  { action: 'add', name: 'Bananas', quantity: 6, unit: 'each', aisle: 'produce' },
                ],
              },
            },
          ],
        });
      }
      const text =
        'You have kept a steady week of training. Keep the easy runs easy, take your rest day, ' +
        'and eat a carbohydrate-rich meal the evening before your long run.\n\n' +
        '- Easy runs: conversational pace\n- Long run: fuel after 60 minutes';
      script.push({ type: 'text', text, chunks: text.match(/.{1,24}/gs) ?? [text] });
      return runCoachTurn(createFakeCoachClient({ responses: script }), input);
    },
  };
}
