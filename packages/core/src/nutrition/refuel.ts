import type { Sport, Workout } from '../schemas/health.js';
import type {
  MealSlot,
  NutritionTargets,
  RefuelEffort,
  RefuelGuidance,
  RefuelMeal,
} from '../schemas/nutrition.js';
import type { PlannedWorkout } from '../schemas/training.js';
import { localDateInTimeZone, localMinutesInTimeZone } from '../training/dates.js';
import { dedupeWorkouts } from '../training/dedupe.js';
import { sessionLoad, type SessionLoadContext } from '../training/load.js';

/**
 * What to eat and drink after a workout, and by when (docs/DECISIONS.md D-52).
 *
 * Sources: the Academy of Nutrition and Dietetics, Dietitians of Canada and ACSM joint position,
 * _Nutrition and Athletic Performance_ (2016), called "joint position" below, and the ISSN
 * position stand on nutrient timing (Kerksick et al., 2017). Where a number is our own choice
 * inside or below a sourced range, its comment says so.
 */

/** Protein helps most in the first two hours after exercise (joint position). */
export const REFUEL_WINDOW_MIN = 120;
/**
 * With another demanding session the same day, refuelling starts at once: 1 to 1.2 g/kg of
 * carbohydrate an hour (joint position, under 8 hours between sessions). This is the first hour's.
 */
export const REFUEL_WINDOW_TWO_A_DAY_MIN = 60;
const TWO_A_DAY_CARBS_G_PER_KG = 1.2;

/**
 * Carbohydrate in g/kg by effort. 1.2 g/kg is the most either source gives for an hour. With a day
 * to recover the day's total matters more than speed, so the smaller amounts are our choice.
 */
const CARBS_G_PER_KG: Record<RefuelEffort, number> = { easy: 0.5, moderate: 0.75, hard: 1 };
/** Strength work uses less glycogen than the same time running or riding. Our choice. */
const STRENGTH_CARBS_G_PER_KG = 0.5;
const LONG_SESSION_MIN = 90;
const LONG_SESSION_EXTRA_G_PER_KG = 0.2;
const MIN_CARBS_G = 25;
const MAX_CARBS_G = 120;

/** 0.25 to 0.3 g/kg (joint position), 20 to 40 g a serving (ISSN); no gain shown above 40 g. */
const PROTEIN_G_PER_KG_MEAL = 0.3;
const MIN_PROTEIN_G = 20;
const MAX_PROTEIN_G = 40;

/**
 * Fluid per hour trained. Sweat is not measured, so this is an estimate inside the 0.4 to 0.8 L/h
 * the joint position suggests drinking, capped because drinking too much also does harm.
 */
const FLUID_ML_PER_HOUR: Record<RefuelEffort, number> = { easy: 400, moderate: 500, hard: 700 };
const MIN_FLUID_ML = 250;
const MAX_FLUID_ML = 1000;

/** One refuel is never more than this share of the day's own targets, so it stays inside a goal. */
const MAX_SHARE_OF_DAY = 1 / 3;

/** Used when no weight is known: on the low side, and the apps say it is a typical weight. */
export const REFUEL_REFERENCE_WEIGHT_KG = 65;

/** Shorter than this is not training: a walk to the shop that a watch noticed. */
const MIN_SESSION_MIN = 10;
/** Below these, the next meal covers it. */
const NEXT_MEAL_COVERS_BELOW_MIN: Record<RefuelEffort, number> = {
  easy: 60,
  moderate: 45,
  hard: 20,
};
/** Gentle by nature, so an easy one needs nothing extra until it is long. */
const GENTLE_SPORTS: ReadonlySet<Sport> = new Set(['walk', 'yoga', 'pilates']);

/**
 * Load an hour on the TRIMP scale (`training/load.ts`): about 90 is 65% of heart-rate reserve and
 * 120 is 75%.
 */
const MODERATE_LOAD_PER_HOUR = 90;
const HARD_LOAD_PER_HOUR = 120;

/** Sessions with no more than this between them are one: a ride then a run, a run then a stretch. */
const SAME_SESSION_GAP_MS = 30 * 60_000;
/** A phone's clock can run a little ahead of the server's. */
const CLOCK_DRIFT_MS = 5 * 60_000;
const ADULT_AGE = 18;

/** When each meal is usually eaten, in minutes of the day. The ends match Today's next meal. */
const MEAL_TIMES: readonly { slot: MealSlot; from: number; until: number }[] = [
  { slot: 'breakfast', from: 6 * 60, until: 10 * 60 },
  { slot: 'lunch', from: 11 * 60, until: 14 * 60 },
  { slot: 'snack', from: 14 * 60, until: 17 * 60 },
  { slot: 'dinner', from: 17 * 60, until: 21 * 60 },
];
/** A meal within 10% of the amounts covers them. */
const MEAL_COVERS_SHARE = 0.9;

export interface RefuelInput {
  /** Recent workouts, already filtered by the caller's source policy. */
  workouts: readonly Workout[];
  loadContext?: SessionLoadContext;
  /** The active plan's sessions for today. */
  plannedToday?: readonly PlannedWorkout[];
  weightKg?: number | undefined;
  /** When known to be under 18, there is no guidance: the sources are for adults. */
  age?: number | undefined;
  /** Today's targets, when there are any. */
  targets?: NutritionTargets | undefined;
  /** Today's planned meals, as one person eats them. */
  meals?: readonly RefuelMeal[];
  timeZone: string;
  now: Date;
}

interface Bout {
  startMs: number;
  endMs: number;
  durationMin: number;
  effort: RefuelEffort;
  strengthOnly: boolean;
  gentleOnly: boolean;
  /** The longest session, which names the bout. */
  main: Workout;
}

const EFFORT_ORDER: readonly RefuelEffort[] = ['easy', 'moderate', 'hard'];

function harder(a: RefuelEffort, b: RefuelEffort): RefuelEffort {
  return EFFORT_ORDER.indexOf(a) >= EFFORT_ORDER.indexOf(b) ? a : b;
}

/** How hard a session was, from its load an hour, its RPE, or its sport when nothing was measured. */
export function refuelEffort(workout: Workout, context: SessionLoadContext = {}): RefuelEffort {
  const { load, method } = sessionLoad(workout, context);
  let effort: RefuelEffort;
  if (method === 'rpe') {
    const rpe = workout.rpe ?? 0;
    effort = rpe >= 7 ? 'hard' : rpe >= 5 ? 'moderate' : 'easy';
  } else if (method === 'estimate' || method === 'none') {
    effort =
      workout.sport === 'hiit' ? 'hard' : GENTLE_SPORTS.has(workout.sport) ? 'easy' : 'moderate';
  } else {
    const perHour = load / (workout.durationS / 3600);
    effort =
      perHour >= HARD_LOAD_PER_HOUR
        ? 'hard'
        : perHour >= MODERATE_LOAD_PER_HOUR
          ? 'moderate'
          : 'easy';
  }
  // Heart rate reads low when lifting.
  return workout.sport === 'strength' ? harder(effort, 'moderate') : effort;
}

/** Group workouts into bouts, oldest first. Overlapping records are one session, not two. */
function toBouts(workouts: readonly Workout[], context: SessionLoadContext, nowMs: number): Bout[] {
  const bouts: Bout[] = [];
  for (const workout of dedupeWorkouts(workouts)) {
    const startMs = Date.parse(workout.startTime);
    const endMs = Date.parse(workout.endTime);
    if (workout.durationS <= 0 || endMs > nowMs + CLOCK_DRIFT_MS) continue;
    const durationMin = workout.durationS / 60;
    const effort = refuelEffort(workout, context);
    const last = bouts.at(-1);
    if (last === undefined || startMs - last.endMs > SAME_SESSION_GAP_MS) {
      bouts.push({
        startMs,
        endMs,
        durationMin,
        effort,
        strengthOnly: workout.sport === 'strength',
        gentleOnly: GENTLE_SPORTS.has(workout.sport),
        main: workout,
      });
      continue;
    }
    last.durationMin =
      startMs < last.endMs
        ? Math.max(last.durationMin, durationMin)
        : last.durationMin + durationMin;
    last.endMs = Math.max(last.endMs, endMs);
    last.effort = harder(last.effort, effort);
    last.strengthOnly &&= workout.sport === 'strength';
    last.gentleOnly &&= GENTLE_SPORTS.has(workout.sport);
    if (workout.durationS > last.main.durationS) last.main = workout;
  }
  return bouts.filter((bout) => bout.durationMin >= MIN_SESSION_MIN);
}

function nextMealCoversSession(bout: Bout): boolean {
  const limit =
    bout.effort === 'easy' && bout.gentleOnly
      ? LONG_SESSION_MIN
      : NEXT_MEAL_COVERS_BELOW_MIN[bout.effort];
  return bout.durationMin < limit;
}

/** Whether a session still to come needs full glycogen stores: anything but a short easy one. */
function isDemanding(planned: PlannedWorkout): boolean {
  const easy = planned.intensity === 'easy' || planned.intensity === 'recovery';
  return !easy || planned.durationMin >= NEXT_MEAL_COVERS_BELOW_MIN.easy;
}

function roundToStep(value: number, step: number): number {
  return Math.round(value / step) * step;
}

/** Within the floor and cap, and within the day's share unless that is under the floor. */
function bounded(raw: number, floor: number, cap: number, dayTotal: number | undefined): number {
  const share = dayTotal === undefined ? cap : dayTotal * MAX_SHARE_OF_DAY;
  return Math.max(floor, Math.min(raw, cap, share));
}

function amountsFor(
  bout: Bout,
  weightKg: number,
  twoADay: boolean,
  targets: NutritionTargets | undefined,
): NonNullable<RefuelGuidance['amounts']> {
  const base = bout.strengthOnly ? STRENGTH_CARBS_G_PER_KG : CARBS_G_PER_KG[bout.effort];
  const long = bout.durationMin >= LONG_SESSION_MIN ? LONG_SESSION_EXTRA_G_PER_KG : 0;
  const carbsPerKg = twoADay ? TWO_A_DAY_CARBS_G_PER_KG : base + long;
  const fluid = (bout.durationMin / 60) * FLUID_ML_PER_HOUR[bout.effort];
  return {
    carbsG: roundToStep(
      bounded(weightKg * carbsPerKg, MIN_CARBS_G, MAX_CARBS_G, targets?.carbsG),
      5,
    ),
    proteinG: roundToStep(
      bounded(weightKg * PROTEIN_G_PER_KG_MEAL, MIN_PROTEIN_G, MAX_PROTEIN_G, targets?.proteinG),
      5,
    ),
    fluidMl: roundToStep(bounded(fluid, MIN_FLUID_ML, MAX_FLUID_ML, targets?.fluidMl), 50),
  };
}

/** The next of today's meals whose usual time has not passed, and when that time starts. */
function nextMealToday(
  meals: readonly RefuelMeal[],
  minuteOfDay: number,
): { meal: RefuelMeal; from: number } | null {
  for (const { slot, from, until } of MEAL_TIMES) {
    const meal = meals.find((candidate) => candidate.slot === slot);
    if (meal !== undefined && minuteOfDay < until) return { meal, from };
  }
  return null;
}

/**
 * Guidance for the most recent session whose window is still open, or null when there is none. A
 * session that needs food wins over a later one that does not, so a stretch after a long run does
 * not hide the run. A light session says nothing while today's planned session is still to come.
 */
export function refuelGuidance(input: RefuelInput): RefuelGuidance | null {
  const { timeZone, now, targets, meals = [], plannedToday = [] } = input;
  if (input.age !== undefined && input.age < ADULT_AGE) return null;
  const nowMs = now.getTime();
  const stillToCome = plannedToday.filter((planned) => planned.status === 'planned');
  const twoADay = stillToCome.some(isDemanding);

  const open = toBouts(input.workouts, input.loadContext ?? {}, nowMs)
    .map((bout) => {
      const light = nextMealCoversSession(bout);
      const windowMin = twoADay && !light ? REFUEL_WINDOW_TWO_A_DAY_MIN : REFUEL_WINDOW_MIN;
      return { bout, light, eatByMs: bout.endMs + windowMin * 60_000 };
    })
    .filter(({ eatByMs }) => nowMs < eatByMs);
  const chosen =
    open.findLast(({ light }) => !light) ?? (stillToCome.length === 0 ? open.at(-1) : undefined);
  if (chosen === undefined) return null;

  const { bout, light, eatByMs } = chosen;
  const amounts = light
    ? undefined
    : amountsFor(bout, input.weightKg ?? REFUEL_REFERENCE_WEIGHT_KG, twoADay, targets);
  const eatBy = new Date(eatByMs).toISOString();
  const today = localDateInTimeZone(now.toISOString(), timeZone);
  const next = nextMealToday(meals, localMinutesInTimeZone(now.toISOString(), timeZone));
  // Past midnight every meal of today has started.
  const inTime =
    next !== null &&
    (localDateInTimeZone(eatBy, timeZone) > today ||
      next.from <= localMinutesInTimeZone(eatBy, timeZone));
  const nextMeal = next !== null && (light || inTime) ? next.meal : undefined;
  const nextMealCovers =
    amounts === undefined ||
    (nextMeal !== undefined &&
      nextMeal.carbsG >= amounts.carbsG * MEAL_COVERS_SHARE &&
      nextMeal.proteinG >= amounts.proteinG * MEAL_COVERS_SHARE);

  return {
    workoutId: bout.main.id,
    sport: bout.main.sport,
    durationMin: Math.round(bout.durationMin),
    effort: bout.effort,
    finishedAt: new Date(bout.endMs).toISOString(),
    eatBy,
    ...(amounts === undefined ? {} : { amounts }),
    weightKnown: input.weightKg !== undefined,
    anotherSessionToday: twoADay,
    ...(nextMeal === undefined ? {} : { nextMeal }),
    nextMealCovers,
  };
}

/** What the coach and MCP are told when there is nothing to refuel after. */
export const NO_REFUEL_NOTE =
  'No finished workout needs refuelling right now: none ended in the last two hours, or only a light one did and a planned session is still to come today.';

/** The same guidance for the coach and MCP, with local times so no model converts them. */
export function refuelForAgents(guidance: RefuelGuidance | null, timeZone: string) {
  if (guidance === null) return { refuel: null, note: NO_REFUEL_NOTE };
  const clock = (instant: string): string => {
    const minutes = localMinutesInTimeZone(instant, timeZone);
    const pad = (value: number) => String(value).padStart(2, '0');
    return `${pad(Math.floor(minutes / 60))}:${pad(minutes % 60)}`;
  };
  return {
    refuel: {
      ...guidance,
      finishedAtLocal: clock(guidance.finishedAt),
      eatByLocal: clock(guidance.eatBy),
    },
    note:
      guidance.amounts === undefined
        ? 'A light session: the next meal covers it. Do not prescribe extra food.'
        : 'General sports nutrition amounts for one refuel, part of the daily targets and not on top of them. Fluid is an estimate; drink to thirst.',
  };
}
