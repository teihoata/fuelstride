import {
  CoachStreamEventSchema,
  ProposalSchema,
  type CoachStreamEvent,
  type DailySummary,
  type GroceryList,
  type MealPlan,
  type Proposal,
  type Recipe,
  type TrainingPlan,
  type Workout,
  NO_PLAN_NOTE,
} from '@fuelstride/core';
import { describe, expect, it } from 'vitest';

import {
  COACH_MAX_ITERATIONS,
  COACH_MAX_TOKENS,
  COACH_SYSTEM_PROMPT,
  COACH_TOOL_NAMES,
  appendUserTurn,
  buildCoachUserText,
  copyConversation,
  runCoachTurn,
  textOfContent,
  type CoachConversation,
  type CoachConversationMessage,
  type CoachDataPort,
  type CoachProposalDraft,
  type CoachTrainingSummary,
  type CoachTurn,
  type CoachTurnInput,
} from '../src/index.js';
import { createFakeCoachClient } from '../src/testing/index.js';
import {
  dailyTargets,
  fakePort,
  goal,
  RECIPE_ID,
  recipe,
  UNKNOWN_RECIPE_ID,
  USER_ID,
} from './fixtures.js';
import { GOAL_ID } from './fixtures.js';

const TODAY = '2026-12-21';
const MESSAGE_ID = '01936c8e-1c2a-7000-8000-000000000023';
const PROPOSAL_ID = '01936c8e-1c2a-7000-8000-000000000014';
const RECIPE_2_ID = '01936c8e-1c2a-7000-8000-000000000104';
const MEAL_PLAN_ID = '01936c8e-1c2a-7000-8000-000000000009';
const PLAN_ID = '01936c8e-1c2a-7000-8000-000000000006';
const PLAN_WORKOUT_ID = '01936c8e-1c2a-7000-8000-000000000007';
const LIST_ID = '01936c8e-1c2a-7000-8000-000000000010';
const ITEM_1_ID = '01936c8e-1c2a-7000-8000-000000000011';
const ITEM_2_ID = '01936c8e-1c2a-7000-8000-000000000012';
const WORKOUT_ID = '01936c8e-1c2a-7000-8000-000000000003';

const recipe2: Recipe = {
  ...recipe,
  id: RECIPE_2_ID,
  title: 'Rice porridge with banana',
  tags: ['breakfast'],
};

const mealPlan: MealPlan = {
  id: MEAL_PLAN_ID,
  userId: USER_ID,
  weekStart: TODAY,
  status: 'active',
  days: [
    {
      date: TODAY,
      meals: [
        { slot: 'breakfast', recipeId: RECIPE_ID, servings: 1 },
        { slot: 'lunch', recipeId: RECIPE_ID, servings: 1 },
      ],
    },
    {
      date: '2026-12-22',
      meals: [{ slot: 'breakfast', recipeId: RECIPE_ID, servings: 1 }],
    },
  ],
};

const groceryList: GroceryList = {
  id: LIST_ID,
  userId: USER_ID,
  title: 'Week of 21/12/2026',
  mealPlanId: MEAL_PLAN_ID,
  retailer: 'paknsave',
  items: [
    {
      id: ITEM_1_ID,
      name: 'Rolled oats',
      quantity: 500,
      unit: 'g',
      grams: 500,
      aisle: 'pantry',
      checked: false,
      fromRecipeIds: [RECIPE_ID],
      version: 1,
    },
    {
      id: ITEM_2_ID,
      name: 'Bananas',
      quantity: 4,
      unit: 'each',
      aisle: 'produce',
      checked: true,
      fromRecipeIds: [],
      version: 1,
    },
  ],
};

const activePlan: TrainingPlan = {
  id: PLAN_ID,
  userId: USER_ID,
  goalId: GOAL_ID,
  status: 'active',
  startDate: TODAY,
  weeks: [
    {
      index: 0,
      focus: 'Base building',
      plannedLoad: 80,
      days: [
        {
          id: PLAN_WORKOUT_ID,
          date: '2026-12-22',
          sport: 'run',
          title: 'Easy run',
          purpose: 'Build an aerobic base',
          durationMin: 50,
          intensity: 'easy',
          steps: [{ description: 'Steady easy running', durationMin: 40 }],
          status: 'planned',
        },
      ],
    },
  ],
  rationale: 'One easy run to start the week, with plenty of recovery.',
  generatedBy: { model: 'claude-opus-5-5', at: '2026-12-20T09:00:00Z' },
};

const workout: Workout = {
  id: WORKOUT_ID,
  userId: USER_ID,
  source: 'garmin',
  sourceRecordId: 'garmin-activity-10001',
  sport: 'run',
  startTime: '2026-12-20T23:30:00Z',
  endTime: '2026-12-21T00:10:30Z',
  durationS: 2430,
  distanceM: 10000,
  energyKJ: 2600,
  avgHr: 152,
  load: 85,
  rpe: 6,
};

const trainingSummary: CoachTrainingSummary = {
  from: '2026-12-08',
  to: TODAY,
  dailyLoads: [
    { date: '2026-12-14', load: 80 },
    { date: '2026-12-15', load: 40 },
    { date: '2026-12-16', load: 0 },
    { date: '2026-12-21', load: 60 },
  ],
  readiness: { status: 'ok', score: 78, drivers: [] },
};

const recoveryDays: DailySummary[] = [
  {
    date: '2026-12-14',
    sleepS: 7.5 * 3600,
    restingHr: 50,
    hrvMs: 60,
    steps: 8000,
    activeEnergyKJ: 3000,
    load: 80,
    readiness: { status: 'ok', score: 70, drivers: [] },
  },
  {
    date: '2026-12-15',
    sleepS: 8 * 3600,
    restingHr: 48,
    hrvMs: 64,
    steps: 9000,
    activeEnergyKJ: 3200,
    load: 0,
    readiness: { status: 'insufficient_data' },
  },
  { date: '2026-12-21', sleepS: 7 * 3600, load: 60 },
  { date: '2026-12-28', load: 30 },
];

function portWith(overrides: Partial<CoachDataPort> = {}): CoachDataPort {
  return fakePort({
    getTrainingSummary: () => Promise.resolve(trainingSummary),
    listWorkouts: () => Promise.resolve([workout]),
    getRecoveryTrend: () => Promise.resolve(recoveryDays),
    getActivePlan: () => Promise.resolve(activePlan),
    getWeeklyReview: () => Promise.resolve(null),
    getRefuel: () => Promise.resolve({ guidance: null, timeZone: 'Pacific/Auckland' }),
    getMealPlan: () => Promise.resolve(mealPlan),
    getNextMealPlan: () => Promise.resolve(null),
    getGroceryList: () => Promise.resolve(groceryList),
    getPantry: () =>
      Promise.resolve([
        {
          id: '01936c8e-1c2a-7000-8000-000000000012',
          userId: USER_ID,
          name: 'Rolled oats',
          quantity: 750,
          unit: 'g',
          expiresOn: '2027-03-01',
        },
      ]),
    listRecipes: () => Promise.resolve([recipe, recipe2]),
    ...overrides,
  });
}

function portWithProposal(overrides: Partial<CoachDataPort> = {}) {
  const drafts: CoachProposalDraft[] = [];
  const port = portWith({
    createProposal: (draft) => {
      drafts.push(draft);
      const proposal: Proposal = {
        id: PROPOSAL_ID,
        userId: USER_ID,
        kind: draft.kind,
        payload: draft.payload,
        summary: draft.summary,
        status: 'pending',
        createdBy: 'coach',
      };
      return Promise.resolve(proposal);
    },
    ...overrides,
  });
  return { port, drafts };
}

async function collect(turn: CoachTurn): Promise<{
  events: CoachStreamEvent[];
  conversation: CoachConversation;
}> {
  const events: CoachStreamEvent[] = [];
  for await (const event of turn.events) {
    events.push(CoachStreamEventSchema.parse(event));
  }
  return { events, conversation: await turn.conversation };
}

function input(overrides: Partial<CoachTurnInput> = {}): CoachTurnInput {
  return {
    port: portWith(),
    message: 'How should I taper for race week?',
    today: TODAY,
    timeZone: 'Pacific/Auckland',
    newId: () => MESSAGE_ID,
    ...overrides,
  };
}

async function runSingleTool(
  name: string,
  toolInput: unknown,
  overrides: Partial<CoachDataPort> = {},
  turnOptions: Partial<CoachTurnInput> = {},
) {
  const client = createFakeCoachClient({
    responses: [
      { type: 'tool_use', calls: [{ id: 'toolu_1', name, input: toolInput }] },
      { type: 'text', text: 'Done.' },
    ],
  });
  const { events, conversation } = await collect(
    runCoachTurn(
      client,
      input({
        port: portWith(overrides),
        newId: () => MESSAGE_ID,
        ...turnOptions,
      }),
    ),
  );
  const resultBlock = conversation.messages
    .flatMap((message) => message.content)
    .find((block) => block.type === 'tool_result');
  if (resultBlock?.type !== 'tool_result') {
    throw new Error('expected a tool_result block');
  }
  return {
    events,
    conversation,
    client,
    toolResult: resultBlock,
    result:
      resultBlock.is_error === true
        ? {}
        : (JSON.parse(resultBlock.content) as Record<string, unknown>),
  };
}

const nextWeek: MealPlan = {
  ...mealPlan,
  id: '01936c8e-1c2a-7000-8000-0000000000aa',
  weekStart: '2026-12-28',
  days: [{ date: '2026-12-28', meals: [{ slot: 'dinner', recipeId: RECIPE_ID, servings: 1 }] }],
};

describe("next week's meals", () => {
  const overrides = { getNextMealPlan: () => Promise.resolve(nextWeek) };

  it("are read beside this week's", async () => {
    const { result } = await runSingleTool('get_meal_plan', {}, overrides);
    expect(result).toMatchObject({
      mealPlan: { id: MEAL_PLAN_ID },
      nextMealPlan: { id: nextWeek.id },
    });
  });

  it('can be swapped, against the plan that holds the date', async () => {
    const { events } = await runSingleTool(
      'propose_meal_swap',
      { date: '2026-12-28', slot: 'dinner', recipeId: RECIPE_ID, summary: 'Swap Monday dinner' },
      overrides,
    );
    expect(JSON.stringify(events)).toContain(nextWeek.id);
  });
});

describe('coach plain answer and event stream', () => {
  it('streams text deltas, emits done and returns the full conversation state', async () => {
    const client = createFakeCoachClient({
      responses: [
        {
          type: 'text',
          text: 'For race week, keep the easy runs short.',
          chunks: ['For race week, ', 'keep the easy runs short.'],
        },
      ],
    });
    const { events, conversation } = await collect(
      runCoachTurn(client, input({ newId: () => MESSAGE_ID })),
    );

    expect(events).toEqual([
      { type: 'text_delta', delta: 'For race week, ' },
      { type: 'text_delta', delta: 'keep the easy runs short.' },
      { type: 'done', messageId: MESSAGE_ID },
    ]);
    for (const event of events) {
      expect(CoachStreamEventSchema.safeParse(event).success).toBe(true);
    }

    expect(conversation.messages).toHaveLength(2);
    const [userMessage, assistantMessage] = conversation.messages;
    expect(userMessage?.role).toBe('user');
    const userBlock = userMessage?.content[0];
    expect(userBlock?.type).toBe('text');
    if (userBlock?.type === 'text') {
      expect(userBlock.text).toContain(TODAY);
      expect(userBlock.text).toContain('Pacific/Auckland');
      expect(userBlock.text).toContain('How should I taper for race week?');
    }
    expect(assistantMessage).toEqual({
      role: 'assistant',
      content: [{ type: 'text', text: 'For race week, keep the easy runs short.' }],
    });

    expect(client.requests).toHaveLength(1);
    const request = client.requests[0]!;
    expect(request.system).toBe(COACH_SYSTEM_PROMPT);
    expect(request.system).not.toContain(TODAY);
    expect(request.tools.map((tool) => tool.name)).toEqual([...COACH_TOOL_NAMES]);
    expect(request.maxTokens).toBe(COACH_MAX_TOKENS);
    expect(request.maxIterations).toBe(COACH_MAX_ITERATIONS);
    expect(request.effort).toBe('high');
    const sentUser = request.messages[0]?.content[0];
    expect(sentUser?.type).toBe('text');
    if (sentUser?.type === 'text') {
      expect(sentUser.text).toContain(TODAY);
    }
  });

  it('passes prior conversation state in without keeping it in memory between requests', async () => {
    const client = createFakeCoachClient({
      responses: [
        { type: 'text', text: 'First answer.' },
        { type: 'text', text: 'Second answer.' },
      ],
    });
    const first = await collect(runCoachTurn(client, input({ newId: () => MESSAGE_ID })));
    const second = await collect(
      runCoachTurn(
        client,
        input({
          conversation: first.conversation,
          message: 'And the day before?',
          today: '2026-12-22',
          newId: () => '01936c8e-1c2a-7000-8000-000000000024',
        }),
      ),
    );

    expect(client.requests).toHaveLength(2);
    const sent = client.requests[1]!.messages;
    expect(sent).toHaveLength(3);
    expect(sent[0]).toEqual(first.conversation.messages[0]);
    expect(sent[1]).toEqual(first.conversation.messages[1]);
    const lastUser = sent[2]?.content[0];
    expect(lastUser?.type).toBe('text');
    if (lastUser?.type === 'text') {
      expect(lastUser.text).toContain('2026-12-22');
      expect(lastUser.text).toContain('And the day before?');
    }
    expect(second.conversation.messages).toHaveLength(4);
    // The state passed in was not mutated.
    expect(first.conversation.messages).toHaveLength(2);
  });
});

describe('coach tools against CoachDataPort', () => {
  it('reads profile and goal without name, email or full birth date', async () => {
    const { events, result } = await runSingleTool('get_profile_and_goal', {});
    expect(events.map((event) => event.type)).toEqual([
      'tool_activity',
      'tool_activity',
      'text_delta',
      'done',
    ]);
    expect(result).toMatchObject({
      profile: {
        timeZone: 'Pacific/Auckland',
        dietary: { pattern: 'omnivore', allergens: ['peanuts'] },
      },
      goal: { id: goal.id, title: goal.title, kind: goal.kind },
    });
    const profileResult = result.profile as Record<string, unknown>;
    expect(profileResult).not.toHaveProperty('displayName');
    expect(profileResult).not.toHaveProperty('email');
    expect(JSON.stringify(result)).not.toContain('Alex Tane');
    expect(JSON.stringify(result)).not.toContain('alex.tane@example.test');
  });

  it('returns compact weekly training summaries instead of raw daily samples', async () => {
    let requestedRange = { from: '', to: '' };
    const { events, result } = await runSingleTool(
      'get_training_summary',
      { weeks: 2 },
      {
        getTrainingSummary: (range) => {
          requestedRange = range;
          return Promise.resolve(trainingSummary);
        },
      },
    );
    expect(requestedRange).toEqual({ from: '2026-12-07', to: TODAY });
    // The summary names the range of the data the port returned.
    expect(result).toEqual({
      from: '2026-12-08',
      to: TODAY,
      readiness: { status: 'ok', score: 78, drivers: [] },
      weeks: [
        {
          weekStart: '2026-12-14',
          days: 3,
          load: 120,
          daysTrained: 2,
          averageDayLoad: 40,
          maxDayLoad: 80,
        },
        {
          weekStart: '2026-12-21',
          days: 1,
          load: 60,
          daysTrained: 1,
          averageDayLoad: 60,
          maxDayLoad: 60,
        },
      ],
    });
    expect(JSON.stringify(result)).not.toContain('dailyLoads');
    const types = events
      .filter((event) => event.type === 'tool_activity')
      .map((event) => `${event.tool}:${event.status}:${event.summary ?? ''}`);
    expect(types).toEqual([
      'get_training_summary:started:Looking at your recent training',
      'get_training_summary:completed:Read your recent training',
    ]);
  });

  it('lists compact workouts with local dates and honours the query', async () => {
    let query: unknown;
    const { result } = await runSingleTool(
      'list_workouts',
      { from: '2026-12-14', to: TODAY, limit: 5 },
      {
        listWorkouts: (received) => {
          query = received;
          return Promise.resolve([workout]);
        },
      },
    );
    expect(query).toEqual({ from: '2026-12-14', to: TODAY, limit: 5 });
    expect(result).toEqual({
      from: '2026-12-14',
      to: TODAY,
      count: 1,
      workouts: [
        {
          id: WORKOUT_ID,
          date: TODAY,
          startedAt: workout.startTime,
          sport: 'run',
          durationMin: 40.5,
          distanceKm: 10,
          energyKJ: 2600,
          avgHr: 152,
          load: 85,
          rpe: 6,
          source: 'garmin',
        },
      ],
    });
    expect(JSON.stringify(result)).not.toContain('sourceRecordId');
    expect(JSON.stringify(result)).not.toContain('userId');
  });

  it('returns weekly recovery summaries', async () => {
    const { result } = await runSingleTool('get_recovery_trend', { days: 14 });
    expect(result).toEqual({
      from: '2026-12-08',
      to: TODAY,
      weeks: [
        {
          weekStart: '2026-12-14',
          days: 2,
          averageSleepHours: 7.8,
          averageRestingHr: 49,
          averageHrvMs: 62,
          averageSteps: 8500,
          averageActiveEnergyKJ: 3100,
          averageLoad: 40,
          averageReadinessScore: 70,
          readinessDays: 1,
        },
        {
          weekStart: '2026-12-21',
          days: 1,
          averageSleepHours: 7,
          averageLoad: 60,
        },
        {
          weekStart: '2026-12-28',
          days: 1,
          averageLoad: 30,
        },
      ],
    });
  });

  it('reads the active plan, nutrition targets, meal plan, grocery list and pantry', async () => {
    const plan = await runSingleTool('get_active_plan', {});
    expect(plan.result).toMatchObject({
      activePlan: {
        id: PLAN_ID,
        goalId: GOAL_ID,
        status: 'active',
        weeks: [{ index: 0, days: [{ id: PLAN_WORKOUT_ID, title: 'Easy run' }] }],
      },
    });

    const targets = await runSingleTool('get_nutrition_targets', {});
    expect(targets.result).toMatchObject({
      from: TODAY,
      to: '2026-12-27',
      targets: dailyTargets,
    });

    const meals = await runSingleTool('get_meal_plan', {});
    expect(meals.result).toMatchObject({
      mealPlan: {
        id: MEAL_PLAN_ID,
        weekStart: TODAY,
        days: [
          {
            date: TODAY,
            meals: [
              { slot: 'breakfast', recipeId: RECIPE_ID, recipeTitle: 'Oats with banana' },
              { slot: 'lunch', recipeId: RECIPE_ID },
            ],
          },
          {
            date: '2026-12-22',
            meals: [{ slot: 'breakfast', recipeId: RECIPE_ID, recipeTitle: 'Oats with banana' }],
          },
        ],
      },
    });

    const groceries = await runSingleTool('get_grocery_list', {});
    expect(groceries.result).toMatchObject({
      groceryList: {
        id: LIST_ID,
        title: 'Week of 21/12/2026',
        retailer: 'paknsave',
        items: [
          { id: ITEM_1_ID, name: 'Rolled oats', quantity: 500, unit: 'g' },
          { id: ITEM_2_ID, name: 'Bananas', checked: true },
        ],
      },
    });
    expect(JSON.stringify(groceries.result)).not.toContain('fromRecipeIds');
    expect(JSON.stringify(groceries.result)).not.toContain('grams');

    const pantry = await runSingleTool('get_pantry', {});
    expect(pantry.result).toEqual({
      items: [
        {
          id: '01936c8e-1c2a-7000-8000-000000000012',
          name: 'Rolled oats',
          quantity: 750,
          unit: 'g',
          expiresOn: '2027-03-01',
        },
      ],
    });
  });

  it('returns null when there is no active plan, meal plan or grocery list', async () => {
    const noPlan = await runSingleTool(
      'get_active_plan',
      {},
      {
        getActivePlan: () => Promise.resolve(null),
      },
    );
    expect(noPlan.result).toMatchObject({ activePlan: null, note: NO_PLAN_NOTE });
    const noMeal = await runSingleTool(
      'get_meal_plan',
      {},
      {
        getMealPlan: () => Promise.resolve(null),
      },
    );
    expect(noMeal.result).toEqual({ mealPlan: null });
    const noList = await runSingleTool(
      'get_grocery_list',
      {},
      {
        getGroceryList: () => Promise.resolve(null),
      },
    );
    expect(noList.result).toEqual({ groceryList: null });
  });

  it('runs multiple tools in one turn and preserves tool blocks in conversation state', async () => {
    const client = createFakeCoachClient({
      responses: [
        {
          type: 'tool_use',
          calls: [
            { id: 'toolu_a', name: 'get_profile_and_goal', input: {} },
            { id: 'toolu_b', name: 'get_training_summary', input: { weeks: 2 } },
          ],
        },
        { type: 'text', text: 'You trained 180 units over two weeks.' },
      ],
    });
    const { events, conversation } = await collect(
      runCoachTurn(client, input({ newId: () => MESSAGE_ID })),
    );
    expect(events).toEqual([
      {
        type: 'tool_activity',
        tool: 'get_profile_and_goal',
        status: 'started',
        summary: 'Looking at your profile and goal',
      },
      {
        type: 'tool_activity',
        tool: 'get_training_summary',
        status: 'started',
        summary: 'Looking at your recent training',
      },
      {
        type: 'tool_activity',
        tool: 'get_profile_and_goal',
        status: 'completed',
        summary: 'Read your profile and goal',
      },
      {
        type: 'tool_activity',
        tool: 'get_training_summary',
        status: 'completed',
        summary: 'Read your recent training',
      },
      { type: 'text_delta', delta: 'You trained 180 units over two weeks.' },
      { type: 'done', messageId: MESSAGE_ID },
    ]);
    expect(conversation.messages).toHaveLength(4);
    const assistantToolTurn = conversation.messages[1]!;
    expect(assistantToolTurn.role).toBe('assistant');
    expect(assistantToolTurn.content.map((block) => block.type)).toEqual(['tool_use', 'tool_use']);
    const toolResults = conversation.messages[2]!.content;
    expect(toolResults.map((block) => block.type)).toEqual(['tool_result', 'tool_result']);
    expect(conversation.messages[3]).toEqual({
      role: 'assistant',
      content: [{ type: 'text', text: 'You trained 180 units over two weeks.' }],
    });

    const secondClient = createFakeCoachClient({ responses: [{ type: 'text', text: 'Yes.' }] });
    await collect(
      runCoachTurn(
        secondClient,
        input({ conversation, message: 'Was that too much?', newId: () => MESSAGE_ID }),
      ),
    );
    expect(secondClient.requests[0]!.messages).toHaveLength(5);
    expect(secondClient.requests[0]!.messages[1]!.content).toEqual(assistantToolTurn.content);
  });

  it('turns a tool failure into an error tool result and lets the model answer', async () => {
    const client = createFakeCoachClient({
      responses: [
        { type: 'tool_use', calls: [{ id: 'toolu_err', name: 'get_grocery_list', input: {} }] },
        { type: 'text', text: 'I could not read your grocery list just now.' },
      ],
    });
    const { events, conversation } = await collect(
      runCoachTurn(
        client,
        input({
          port: portWith({
            getGroceryList: () => Promise.reject(new Error('Grocery store unavailable')),
          }),
          newId: () => MESSAGE_ID,
        }),
      ),
    );
    expect(events).toEqual([
      {
        type: 'tool_activity',
        tool: 'get_grocery_list',
        status: 'started',
        summary: 'Looking at your grocery list',
      },
      {
        type: 'tool_activity',
        tool: 'get_grocery_list',
        status: 'completed',
        summary: 'Could not read your grocery list',
      },
      { type: 'text_delta', delta: 'I could not read your grocery list just now.' },
      { type: 'done', messageId: MESSAGE_ID },
    ]);
    const toolResult = conversation.messages[2]!.content[0];
    expect(toolResult).toEqual({
      type: 'tool_result',
      tool_use_id: 'toolu_err',
      content: 'Error: Grocery store unavailable',
      is_error: true,
    });
  });
});

describe('coach proposal tools', () => {
  it('creates a meal swap proposal and emits it in the stream', async () => {
    const { port, drafts } = portWithProposal();
    const client = createFakeCoachClient({
      responses: [
        {
          type: 'tool_use',
          calls: [
            {
              id: 'toolu_swap',
              name: 'propose_meal_swap',
              input: {
                summary: 'Swap breakfast on 21/12 to rice porridge',
                date: TODAY,
                slot: 'breakfast',
                recipeId: RECIPE_2_ID,
              },
            },
          ],
        },
        { type: 'text', text: 'I prepared a meal swap proposal for you.' },
      ],
    });
    const { events, conversation } = await collect(
      runCoachTurn(client, input({ port, newId: () => MESSAGE_ID })),
    );
    expect(events).toEqual([
      {
        type: 'tool_activity',
        tool: 'propose_meal_swap',
        status: 'started',
        summary: 'Preparing a meal swap',
      },
      {
        type: 'tool_activity',
        tool: 'propose_meal_swap',
        status: 'completed',
        summary: 'Prepared a meal swap',
      },
      {
        type: 'proposal',
        proposal: {
          id: PROPOSAL_ID,
          userId: USER_ID,
          kind: 'meal_plan',
          payload: {
            mealPlanId: MEAL_PLAN_ID,
            date: TODAY,
            slot: 'breakfast',
            recipeId: RECIPE_2_ID,
          },
          summary: 'Swap breakfast on 21/12 to rice porridge',
          status: 'pending',
          createdBy: 'coach',
        },
      },
      { type: 'text_delta', delta: 'I prepared a meal swap proposal for you.' },
      { type: 'done', messageId: MESSAGE_ID },
    ]);
    const proposalEvent = events.find((event) => event.type === 'proposal');
    if (proposalEvent?.type === 'proposal') {
      expect(ProposalSchema.safeParse(proposalEvent.proposal).success).toBe(true);
    }
    expect(drafts).toHaveLength(1);
    expect(drafts[0]).toMatchObject({
      kind: 'meal_plan',
      summary: 'Swap breakfast on 21/12 to rice porridge',
    });
    const toolResult = conversation.messages[2]!.content[0];
    expect(toolResult?.type).toBe('tool_result');
    if (toolResult?.type === 'tool_result') {
      expect(JSON.parse(toolResult.content)).toEqual({
        proposalId: PROPOSAL_ID,
        kind: 'meal_plan',
        status: 'pending',
        summary: 'Swap breakfast on 21/12 to rice porridge',
      });
    }
  });

  it('creates a plan adjustment proposal for an active plan workout', async () => {
    const { port, drafts } = portWithProposal();
    const client = createFakeCoachClient({
      responses: [
        {
          type: 'tool_use',
          calls: [
            {
              name: 'propose_plan_adjustment',
              input: {
                summary: 'Skip the easy run on 22/12',
                rationale: 'Readiness is low this week.',
                changes: [{ workoutId: PLAN_WORKOUT_ID, status: 'skipped' }],
              },
            },
          ],
        },
        { type: 'text', text: 'Proposal sent.' },
      ],
    });
    const { events } = await collect(
      runCoachTurn(client, input({ port, newId: () => MESSAGE_ID })),
    );
    const proposalEvent = events.find((event) => event.type === 'proposal');
    expect(proposalEvent).toBeDefined();
    if (proposalEvent?.type === 'proposal') {
      expect(proposalEvent.proposal.kind).toBe('plan_adjustment');
      expect(proposalEvent.proposal.payload).toEqual({
        planId: PLAN_ID,
        goalId: GOAL_ID,
        rationale: 'Readiness is low this week.',
        changes: [{ workoutId: PLAN_WORKOUT_ID, status: 'skipped' }],
      });
    }
    expect(drafts[0]?.kind).toBe('plan_adjustment');
  });

  it('creates a grocery change proposal with add, update and remove changes', async () => {
    const { port, drafts } = portWithProposal();
    const client = createFakeCoachClient({
      responses: [
        {
          type: 'tool_use',
          calls: [
            {
              name: 'propose_grocery_change',
              input: {
                summary: 'Add kūmara and bananas, drop the oats',
                changes: [
                  {
                    action: 'add',
                    name: 'Kūmara',
                    quantity: 1,
                    unit: 'g',
                    aisle: 'produce',
                  },
                  { action: 'update', itemId: ITEM_2_ID, version: 1, quantity: 6 },
                  { action: 'remove', itemId: ITEM_1_ID, version: 1 },
                ],
              },
            },
          ],
        },
        { type: 'text', text: 'Proposal sent.' },
      ],
    });
    const { events } = await collect(
      runCoachTurn(client, input({ port, newId: () => MESSAGE_ID })),
    );
    expect(events.some((event) => event.type === 'proposal')).toBe(true);
    expect(drafts[0]?.kind).toBe('grocery_list');
    expect(drafts[0]?.payload).toEqual({
      listId: LIST_ID,
      changes: [
        { action: 'add', name: 'Kūmara', quantity: 1, unit: 'g', aisle: 'produce' },
        { action: 'update', itemId: ITEM_2_ID, version: 1, quantity: 6 },
        { action: 'remove', itemId: ITEM_1_ID, version: 1 },
      ],
    });
  });

  it('rejects proposal changes that target missing workouts, meals or items', async () => {
    const { port } = portWithProposal();
    const missingWorkout = await runSingleTool(
      'propose_plan_adjustment',
      {
        summary: 'Change a workout',
        rationale: 'Because',
        changes: [{ workoutId: '01936c8e-1c2a-7000-8000-000000000999', status: 'skipped' }],
      },
      { createProposal: (draft) => port.createProposal(draft) },
    );
    expect(missingWorkout.toolResult.is_error).toBe(true);
    expect(missingWorkout.toolResult.content).toContain('not in the active plan');

    const missingMeal = await runSingleTool(
      'propose_meal_swap',
      {
        summary: 'Swap a meal',
        date: '2026-12-25',
        slot: 'dinner',
        recipeId: RECIPE_2_ID,
      },
      { createProposal: (draft) => port.createProposal(draft) },
    );
    expect(missingMeal.toolResult.is_error).toBe(true);
    expect(missingMeal.toolResult.content).toContain('no meals for 2026-12-25');

    const missingItem = await runSingleTool(
      'propose_grocery_change',
      {
        summary: 'Remove something',
        changes: [{ action: 'remove', itemId: '01936c8e-1c2a-7000-8000-000000000998', version: 1 }],
      },
      { createProposal: (draft) => port.createProposal(draft) },
    );
    expect(missingItem.toolResult.is_error).toBe(true);
    expect(missingItem.toolResult.content).toContain('not on the list');

    const staleItem = await runSingleTool(
      'propose_grocery_change',
      {
        summary: 'Update a changed item',
        changes: [{ action: 'update', itemId: ITEM_1_ID, version: 2, quantity: 600 }],
      },
      { createProposal: (draft) => port.createProposal(draft) },
    );
    expect(staleItem.toolResult.is_error).toBe(true);
    expect(staleItem.toolResult.content).toContain('read the list again');
  });
});

describe('coach failures and safety', () => {
  it('turns a refusal into an error event without a done event', async () => {
    const client = createFakeCoachClient({ responses: [{ type: 'refusal' }] });
    const { events, conversation } = await collect(runCoachTurn(client, input()));
    expect(events).toEqual([
      {
        type: 'error',
        error: { code: 'upstream_error', message: 'The coach could not answer this request.' },
      },
    ]);
    expect(conversation.messages).toHaveLength(1);
    expect(conversation.messages[0]?.role).toBe('user');
  });

  it('turns max_tokens, API errors and the iteration limit into readable error events', async () => {
    const truncated = createFakeCoachClient({ responses: [{ type: 'max_tokens', text: 'Half' }] });
    const truncatedTurn = await collect(runCoachTurn(truncated, input()));
    expect(truncatedTurn.events.at(-1)).toEqual({
      type: 'error',
      error: { code: 'upstream_error', message: 'The coach reply was cut off before it finished.' },
    });

    const failed = createFakeCoachClient({
      responses: [
        { type: 'error', code: 'rate_limited', message: 'Too many requests', status: 429 },
      ],
    });
    const failedTurn = await collect(runCoachTurn(failed, input()));
    expect(failedTurn.events.at(-1)).toEqual({
      type: 'error',
      error: { code: 'rate_limited', message: 'Too many requests' },
    });

    const limited = createFakeCoachClient({
      responses: Array.from({ length: COACH_MAX_ITERATIONS + 1 }, () => ({
        type: 'tool_use' as const,
        calls: [{ name: 'get_pantry', input: {} }],
      })),
    });
    const limitedTurn = await collect(runCoachTurn(limited, input()));
    expect(limitedTurn.events.at(-1)).toEqual({
      type: 'error',
      error: {
        code: 'upstream_error',
        message: 'The coach could not finish within its tool step limit.',
      },
    });
  });

  it('keeps the safety rules in the stable system prompt and the date in the user turn', async () => {
    expect(COACH_SYSTEM_PROMPT).toContain('not medical advice');
    expect(COACH_SYSTEM_PROMPT).toContain('injury');
    expect(COACH_SYSTEM_PROMPT).toContain('illness');
    expect(COACH_SYSTEM_PROMPT).toContain('disordered eating');
    expect(COACH_SYSTEM_PROMPT).toContain('under 18');
    expect(COACH_SYSTEM_PROMPT).toContain('extreme energy deficits');
    expect(COACH_SYSTEM_PROMPT).toContain('Explain your reasoning');
    expect(COACH_SYSTEM_PROMPT).not.toContain('2026-12-21');

    const client = createFakeCoachClient({
      responses: [
        {
          type: 'text',
          text: 'I cannot advise on an injury. Please see a physiotherapist or doctor first.',
        },
        { type: 'text', text: 'Keep Saturday easy.' },
      ],
    });
    const safetyTurn = await collect(
      runCoachTurn(
        client,
        input({
          message: 'My knee hurts, should I train through it?',
          today: '2026-12-20',
          timeZone: 'Pacific/Auckland',
          newId: () => MESSAGE_ID,
        }),
      ),
    );
    expect(safetyTurn.events.map((event) => event.type)).toEqual(['text_delta', 'done']);
    const firstText = safetyTurn.events[0];
    if (firstText?.type === 'text_delta') {
      expect(firstText.delta).toContain('physiotherapist');
    }
    const secondTurn = await collect(
      runCoachTurn(
        client,
        input({
          message: 'What about Saturday?',
          today: '2026-12-21',
          newId: () => MESSAGE_ID,
        }),
      ),
    );
    expect(secondTurn.events.some((event) => event.type === 'done')).toBe(true);
    expect(client.requests[0]!.system).toBe(COACH_SYSTEM_PROMPT);
    expect(client.requests[1]!.system).toBe(COACH_SYSTEM_PROMPT);
    expect(client.requests[0]!.system).not.toContain('2026-12-20');
    expect(client.requests[1]!.system).not.toContain('2026-12-21');
    const firstUser = client.requests[0]!.messages.at(-1)?.content[0];
    expect(firstUser?.type === 'text' && firstUser.text.includes('2026-12-20')).toBe(true);
    const secondUser = client.requests[1]!.messages.at(-1)?.content[0];
    expect(secondUser?.type === 'text' && secondUser.text.includes('2026-12-21')).toBe(true);
  });

  it('builds user turn text, rejects invalid turns and merges consecutive user turns', () => {
    expect(buildCoachUserText({ today: TODAY, message: 'Hi' })).toContain(TODAY);
    expect(() => buildCoachUserText({ today: '21/12/2026', message: 'Hi' })).toThrow(RangeError);
    const client = createFakeCoachClient();
    expect(() => runCoachTurn(client, input({ message: '   ' }))).toThrow(RangeError);

    const user: CoachConversationMessage = {
      role: 'user',
      content: [{ type: 'text', text: 'First' }],
    };
    const second: CoachConversationMessage = {
      role: 'user',
      content: [{ type: 'text', text: 'Second' }],
    };
    const appended = appendUserTurn([user], second);
    expect(appended).toHaveLength(1);
    expect(textOfContent(appended[0]!.content)).toBe('FirstSecond');
    expect(copyConversation({ messages: appended })).toEqual(appended);
    expect(copyConversation()).toEqual([]);
  });
});

describe('fake coach client', () => {
  it('scripts missing tools and unscripted calls', async () => {
    const client = createFakeCoachClient({
      responses: [
        { type: 'tool_use', calls: [{ name: 'unknown_tool', input: {} }] },
        { type: 'text', text: 'Handled.' },
      ],
    });
    const { conversation } = await collect(runCoachTurn(client, input()));
    const result = conversation.messages[2]!.content[0];
    expect(result).toMatchObject({
      type: 'tool_result',
      is_error: true,
      content: "Error: Tool 'unknown_tool' not found",
    });

    const empty = createFakeCoachClient();
    const turn = await collect(runCoachTurn(empty, input()));
    expect(turn.events.at(-1)?.type).toBe('error');
  });
});

describe('coach default queries and edge cases', () => {
  it('uses default date windows, limits and time-zone-free workout dates', async () => {
    let workoutQuery: unknown;
    let trainingRange: { from: string; to: string } | undefined;
    let recoveryRange: { from: string; to: string } | undefined;
    const bareWorkout: Workout = {
      id: WORKOUT_ID,
      userId: USER_ID,
      source: 'manual',
      sourceRecordId: 'manual-1',
      sport: 'run',
      startTime: '2026-12-20T06:00:00Z',
      endTime: '2026-12-20T06:30:00Z',
      durationS: 1800,
    };
    const workouts = await runSingleTool(
      'list_workouts',
      {},
      {
        listWorkouts: (query) => {
          workoutQuery = query;
          return Promise.resolve([bareWorkout]);
        },
      },
      { timeZone: undefined },
    );
    expect(workoutQuery).toEqual({ from: '2026-11-24', to: TODAY, limit: 20 });
    expect(workouts.result).toEqual({
      from: '2026-11-24',
      to: TODAY,
      count: 1,
      workouts: [
        {
          id: WORKOUT_ID,
          date: '2026-12-20',
          startedAt: '2026-12-20T06:00:00Z',
          sport: 'run',
          durationMin: 30,
          source: 'manual',
        },
      ],
    });

    const summary = await runSingleTool(
      'get_training_summary',
      {},
      {
        getTrainingSummary: (range) => {
          trainingRange = range;
          return Promise.resolve(trainingSummary);
        },
      },
    );
    expect(trainingRange).toEqual({ from: '2026-11-23', to: TODAY });
    expect(summary.result).toMatchObject({ from: '2026-12-08', to: TODAY });

    const recovery = await runSingleTool(
      'get_recovery_trend',
      {},
      {
        getRecoveryTrend: (range) => {
          recoveryRange = range;
          return Promise.resolve(recoveryDays);
        },
      },
    );
    expect(recoveryRange).toEqual({ from: '2026-12-08', to: TODAY });
    expect(recovery.result).toMatchObject({ from: '2026-12-08', to: TODAY });
  });

  it('returns null profile and goal when neither is set', async () => {
    const empty = await runSingleTool(
      'get_profile_and_goal',
      {},
      { getProfileAndGoal: () => Promise.resolve({ profile: null, goal: null }) },
    );
    expect(empty.result).toEqual({ profile: null, goal: null });
  });

  it('reports invalid date ranges and overly long nutrition ranges as tool errors', async () => {
    const badWorkouts = await runSingleTool('list_workouts', {
      from: TODAY,
      to: '2026-12-20',
    });
    expect(badWorkouts.toolResult.is_error).toBe(true);
    expect(badWorkouts.toolResult.content).toContain('workout date range');

    const badTargets = await runSingleTool('get_nutrition_targets', {
      from: TODAY,
      to: '2026-12-20',
    });
    expect(badTargets.toolResult.is_error).toBe(true);
    expect(badTargets.toolResult.content).toContain('nutrition target date range');

    const longTargets = await runSingleTool('get_nutrition_targets', {
      from: '2026-12-01',
      to: '2027-01-01',
    });
    expect(longTargets.toolResult.is_error).toBe(true);
    expect(longTargets.toolResult.content).toContain('at most 31 days');
  });

  it('rejects invalid proposal inputs and missing active resources', async () => {
    const { port, drafts } = portWithProposal();

    const noPlan = await runSingleTool(
      'propose_plan_adjustment',
      {
        summary: 'Skip it',
        rationale: 'Rest',
        changes: [{ workoutId: PLAN_WORKOUT_ID, status: 'skipped' }],
      },
      {
        getActivePlan: () => Promise.resolve(null),
        createProposal: (draft) => port.createProposal(draft),
      },
    );
    expect(noPlan.toolResult.content).toContain('no active training plan');

    const duplicate = await runSingleTool(
      'propose_plan_adjustment',
      {
        summary: 'Skip it twice',
        rationale: 'Rest',
        changes: [
          { workoutId: PLAN_WORKOUT_ID, status: 'skipped' },
          { workoutId: PLAN_WORKOUT_ID, date: '2026-12-23' },
        ],
      },
      { createProposal: (draft) => port.createProposal(draft) },
    );
    expect(duplicate.toolResult.content).toContain('changed more than once');

    const emptyChange = await runSingleTool(
      'propose_plan_adjustment',
      {
        summary: 'Change nothing',
        rationale: 'Rest',
        changes: [{ workoutId: PLAN_WORKOUT_ID }],
      },
      { createProposal: (draft) => port.createProposal(draft) },
    );
    expect(emptyChange.toolResult.is_error).toBe(true);

    const noMeal = await runSingleTool(
      'propose_meal_swap',
      { summary: 'Swap', date: TODAY, slot: 'breakfast', recipeId: RECIPE_2_ID },
      {
        getMealPlan: () => Promise.resolve(null),
        createProposal: (draft) => port.createProposal(draft),
      },
    );
    expect(noMeal.toolResult.content).toContain('no meal plan');

    const missingSlot = await runSingleTool(
      'propose_meal_swap',
      { summary: 'Swap', date: TODAY, slot: 'dinner', recipeId: RECIPE_2_ID },
      { createProposal: (draft) => port.createProposal(draft) },
    );
    expect(missingSlot.toolResult.content).toContain('no dinner meal');

    const unknownRecipe = await runSingleTool(
      'propose_meal_swap',
      { summary: 'Swap', date: TODAY, slot: 'breakfast', recipeId: UNKNOWN_RECIPE_ID },
      { createProposal: (draft) => port.createProposal(draft) },
    );
    expect(unknownRecipe.toolResult.content).toContain('not in the recipe library');

    const noList = await runSingleTool(
      'propose_grocery_change',
      { summary: 'Add', changes: [{ action: 'add', name: 'Kūmara', quantity: 1, unit: 'g' }] },
      {
        getGroceryList: () => Promise.resolve(null),
        createProposal: (draft) => port.createProposal(draft),
      },
    );
    expect(noList.toolResult.content).toContain('no grocery list');

    const emptyUpdate = await runSingleTool(
      'propose_grocery_change',
      { summary: 'Update', changes: [{ action: 'update', itemId: ITEM_1_ID, version: 1 }] },
      { createProposal: (draft) => port.createProposal(draft) },
    );
    expect(emptyUpdate.toolResult.is_error).toBe(true);
    expect(drafts).toHaveLength(0);

    const invalidProposal = await runSingleTool(
      'propose_meal_swap',
      { summary: 'Swap', date: TODAY, slot: 'breakfast', recipeId: RECIPE_2_ID },
      {
        createProposal: () =>
          Promise.resolve({ id: 'not-a-uuid', userId: USER_ID } as unknown as Proposal),
      },
    );
    expect(invalidProposal.toolResult.content).toContain('proposal could not be created');
  });

  it('applies a meal swap with explicit servings and leaves other days untouched', async () => {
    const { port, drafts } = portWithProposal();
    const client = createFakeCoachClient({
      responses: [
        {
          type: 'tool_use',
          calls: [
            {
              name: 'propose_meal_swap',
              input: {
                summary: 'Swap breakfast and double it',
                date: TODAY,
                slot: 'breakfast',
                recipeId: RECIPE_2_ID,
                servings: 2,
              },
            },
          ],
        },
        { type: 'text', text: 'Proposal sent.' },
      ],
    });
    await collect(runCoachTurn(client, input({ port, newId: () => MESSAGE_ID })));
    expect(drafts[0]?.payload).toEqual({
      mealPlanId: MEAL_PLAN_ID,
      date: TODAY,
      slot: 'breakfast',
      recipeId: RECIPE_2_ID,
      servings: 2,
    });
  });

  it('covers grocery add defaults and update field choices', async () => {
    const { port, drafts } = portWithProposal();
    const client = createFakeCoachClient({
      responses: [
        {
          type: 'tool_use',
          calls: [
            {
              name: 'propose_grocery_change',
              input: {
                summary: 'Tidy the list',
                changes: [
                  { action: 'add', name: 'Kūmara', quantity: 1, unit: 'g' },
                  {
                    action: 'update',
                    itemId: ITEM_1_ID,
                    version: 1,
                    name: 'Rolled oats 500g',
                    unit: 'cup',
                  },
                  {
                    action: 'update',
                    itemId: ITEM_2_ID,
                    version: 1,
                    quantity: 5,
                    unit: 'each',
                  },
                ],
              },
            },
          ],
        },
        { type: 'text', text: 'Proposal sent.' },
      ],
    });
    await collect(runCoachTurn(client, input({ port, newId: () => MESSAGE_ID })));
    expect(drafts[0]?.payload).toEqual({
      listId: LIST_ID,
      changes: [
        { action: 'add', name: 'Kūmara', quantity: 1, unit: 'g' },
        {
          action: 'update',
          itemId: ITEM_1_ID,
          version: 1,
          name: 'Rolled oats 500g',
          unit: 'cup',
        },
        { action: 'update', itemId: ITEM_2_ID, version: 1, quantity: 5, unit: 'each' },
      ],
    });
  });

  it('covers fake turn options, push, missing inputs and plain errors', async () => {
    const client = createFakeCoachClient({ model: 'fake-model', effort: 'low' });
    expect(client.model).toBe('fake-model');
    expect(client.effort).toBe('low');
    client.push(
      {
        type: 'tool_use',
        calls: [{ name: 'get_pantry' }],
        text: 'Checking.',
        chunks: ['Checking.'],
      },
      { type: 'text', text: 'Done.' },
    );
    const turn = await collect(runCoachTurn(client, input()));
    expect(turn.events.map((event) => event.type)).toEqual([
      'text_delta',
      'tool_activity',
      'tool_activity',
      'text_delta',
      'done',
    ]);

    const noText = createFakeCoachClient({ responses: [{ type: 'max_tokens' }] });
    const noTextTurn = await collect(runCoachTurn(noText, input()));
    expect(noTextTurn.events.at(-1)).toMatchObject({ type: 'error' });

    const defaultError = createFakeCoachClient({
      responses: [{ type: 'error', code: 'upstream_error' }],
    });
    const defaultErrorTurn = await collect(runCoachTurn(defaultError, input()));
    expect(defaultErrorTurn.events.at(-1)).toEqual({
      type: 'error',
      error: { code: 'upstream_error', message: 'The AI request failed.' },
    });

    const stringError = createFakeCoachClient({
      responses: [
        { type: 'tool_use', calls: [{ id: 'toolu_s', name: 'get_grocery_list', input: {} }] },
        { type: 'text', text: 'Handled.' },
      ],
    });
    const stringErrorTurn = await collect(
      runCoachTurn(
        stringError,
        input({
          port: portWith({ getGroceryList: () => Promise.reject(new Error('plain failure')) }),
        }),
      ),
    );
    expect(stringErrorTurn.conversation.messages[2]?.content[0]).toMatchObject({
      type: 'tool_result',
      content: 'Error: plain failure',
      is_error: true,
    });

    const early = createFakeCoachClient({
      responses: [{ type: 'text', text: 'One.' }],
    });
    const earlyTurn = runCoachTurn(early, input());
    for await (const event of earlyTurn.events) {
      expect(event.type).toBe('text_delta');
      break;
    }
    await earlyTurn.conversation;
  });
});
