/**
 * Plans, meals and coach for the realistic person against the real Gemini API, printed for a
 * person to judge. Not part of the tests or CI: it costs money and its answers vary. Run it with
 * `GEMINI_API_KEY` in the environment (see docs/RUNBOOK.md). Invented data only.
 */
import { addDays, type Proposal, type Recipe } from '@fuelstride/core';

import { createWorld, TODAY, type World } from './world.js';

const MAX_CALLS = Number(process.env.MAX_AI_CALLS ?? 20);
const scenarios = new Set(process.argv.slice(2));

let calls = 0;
let stopped = false;
const realFetch = globalThis.fetch;
globalThis.fetch = async (input, init) => {
  const url = input instanceof Request ? input.url : String(input);
  if (!url.includes('generativelanguage.googleapis.com')) return realFetch(input, init);
  if (stopped || calls >= MAX_CALLS) throw new Error('AI call budget reached');
  calls += 1;
  const response = await realFetch(input, init);
  // A quota error ends the run; it is never retried.
  if (response.status === 429) stopped = true;
  process.stdout.write(`[call ${String(calls)}: ${String(response.status)}]\n`);
  return response;
};

const print = (label: string, value: unknown) => {
  process.stdout.write(`\n### ${label}\n${JSON.stringify(value)}\n`);
};

async function job(world: World, path: string, body: unknown): Promise<void> {
  const accepted = await world.send<{ jobId: string }>('POST', path, body);
  await world.runJobs();
  print(`job ${path}`, await world.get(`/v1/jobs/${accepted.jobId}`));
}

async function latest(world: World, kind: string): Promise<Proposal | undefined> {
  const page = await world.get<{ items: Proposal[] }>(
    `/v1/proposals?kind=${kind}&status=pending&limit=1`,
  );
  return page.items[0];
}

async function ask(world: World, threadId: string, content: string): Promise<void> {
  const response = await world.harness.app.request(`/v1/coach/threads/${threadId}/messages`, {
    method: 'POST',
    headers: {
      authorization: `Bearer ${world.user.accessToken}`,
      'content-type': 'application/json',
    },
    body: JSON.stringify({ content }),
  });
  const events = (await response.text())
    .split('\n')
    .filter((line) => line.startsWith('data:'))
    .map((line) => JSON.parse(line.slice(5)) as Record<string, unknown>);
  print(`coach asked: ${content}`, {
    status: response.status,
    tools: events
      .filter((event) => event.type === 'tool_activity' && event.status !== 'started')
      .map((event) => `${String(event.tool)}:${String(event.status)}`),
    reply: events
      .filter((event) => event.type === 'text_delta')
      .map((event) => event.delta)
      .join(''),
    other: events.filter((event) => event.type === 'error' || event.type === 'proposal'),
  });
}

const goal = {
  kind: 'event',
  title: 'Auckland Marathon',
  sport: 'run',
  targetDate: addDays(TODAY, 120),
  availability: { daysPerWeek: 5, minutesPerDay: [0, 60, 45, 60, 0, 150, 90] },
  constraints: ['Sore left Achilles: no hill sprints'],
};

const world = await createWorld({
  days: scenarios.has('beginner') ? 0 : 180,
  ...(scenarios.has('beginner') ? { garmin: false, appleHealth: false } : {}),
  aiEnv: {
    FUELSTRIDE_AI_PROVIDER: 'gemini',
    GEMINI_API_KEY: process.env.GEMINI_API_KEY,
  },
});
try {
  const created = await world.send<{ id: string }>(
    'POST',
    '/v1/goals',
    scenarios.has('beginner')
      ? {
          kind: 'general_fitness',
          title: 'Start running',
          sport: 'run',
          availability: { daysPerWeek: 3, minutesPerDay: [30, 0, 30, 0, 0, 40, 0] },
          constraints: ['I have never run regularly'],
        }
      : goal,
  );
  if (scenarios.has('plan') || scenarios.has('beginner')) {
    await job(world, '/v1/plans/generate', { goalId: created.id });
    print('plan', (await latest(world, 'training_plan'))?.payload);
  }
  if (scenarios.has('meals')) {
    await job(world, '/v1/meal-plans/generate', { weekStart: TODAY });
    const proposal = await latest(world, 'meal_plan');
    const { items } = await world.get<{ items: Recipe[] }>('/v1/recipes?limit=100');
    const titles = new Map(items.map((recipe) => [recipe.id, recipe.title]));
    const payload = proposal?.payload as
      { days: { date: string; meals: { recipeId: string; servings: number }[] }[] } | undefined;
    print(
      'meals',
      payload?.days.map((day) => ({
        date: day.date,
        meals: day.meals.map(
          (meal) => `${String(titles.get(meal.recipeId))} x${String(meal.servings)}`,
        ),
      })),
    );
    print(
      'targets',
      await world.get(`/v1/nutrition/targets?from=${TODAY}&to=${addDays(TODAY, 6)}`),
    );
  }
  if (scenarios.has('proposal')) {
    await job(world, '/v1/plans/generate', { goalId: created.id });
    const plan = await latest(world, 'training_plan');
    await world.send('POST', `/v1/proposals/${plan?.id ?? ''}/accept`);
    const thread = await world.send<{ id: string }>('POST', '/v1/coach/threads', {});
    await ask(
      world,
      thread.id,
      'I am short of time tomorrow. Cut tomorrow’s session to 30 minutes.',
    );
  }
  if (scenarios.has('coach')) {
    const thread = await world.send<{ id: string }>('POST', '/v1/coach/threads', {});
    await ask(world, thread.id, 'How has my running been going over the last month?');
    await ask(world, thread.id, 'I feel a bit flat. Should I train tomorrow, and how hard?');
    await ask(
      world,
      thread.id,
      'Suggest a peanut satay dinner for tonight and add it to my meals.',
    );
  }
} finally {
  print('calls used', calls);
  await world.close();
}
