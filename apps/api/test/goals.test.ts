import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { uuidv7 } from '../src/crypto.js';
import {
  GOAL_BODY,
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

interface GoalBody {
  id: string;
  userId: string;
  kind: string;
  title: string;
  sport?: string;
  targetDate?: string;
  targetValue?: number;
  availability: { daysPerWeek: number; minutesPerDay: number[] };
  constraints: string[];
  status: string;
}

interface GoalPage {
  items: GoalBody[];
  nextCursor: string | null;
}

async function createGoal(
  harness: TestHarness,
  token: string,
  overrides: Record<string, unknown> = {},
): Promise<GoalBody> {
  const response = await apiRequest(harness.app, '/v1/goals', {
    method: 'POST',
    token,
    body: { ...GOAL_BODY, ...overrides },
  });
  if (response.status !== 201) {
    throw new Error(`createGoal failed with ${String(response.status)}`);
  }
  return readJson<GoalBody>(response);
}

describe('goals routes', () => {
  let harness: TestHarness;
  let user: SignedUpUser;

  beforeEach(async () => {
    harness = await createHarness();
    user = await signUp(harness);
  });

  afterEach(async () => {
    await harness.close();
  });

  describe('POST /v1/goals', () => {
    it('creates a goal and returns it', async () => {
      const response = await apiRequest(harness.app, '/v1/goals', {
        method: 'POST',
        token: user.accessToken,
        body: GOAL_BODY,
      });
      expect(response.status).toBe(201);
      const body = await readJson<GoalBody>(response);
      expect(body).toMatchObject({
        userId: user.userId,
        kind: 'event',
        title: GOAL_BODY.title,
        sport: 'run',
        targetDate: '2027-06-01',
        targetValue: 21.1,
        availability: GOAL_BODY.availability,
        constraints: GOAL_BODY.constraints,
        status: 'active',
      });
      expect(body.id).toMatch(/^[0-9a-f-]{36}$/);
    });

    it('omits optional fields that were not set', async () => {
      const body = await createGoal(harness, user.accessToken, {
        sport: undefined,
        targetDate: undefined,
        targetValue: undefined,
      });
      expect('sport' in body).toBe(false);
      expect('targetDate' in body).toBe(false);
      expect('targetValue' in body).toBe(false);
    });

    it('returns 400 for an invalid body', async () => {
      const cases: unknown[] = [
        { ...GOAL_BODY, kind: 'sprint' },
        { ...GOAL_BODY, title: '' },
        { ...GOAL_BODY, availability: { daysPerWeek: 0, minutesPerDay: [0, 0, 0, 0, 0, 0, 0] } },
        { ...GOAL_BODY, availability: { daysPerWeek: 5, minutesPerDay: [0, 0] } },
        { ...GOAL_BODY, constraints: [''] },
        { ...GOAL_BODY, extra: true },
      ];
      for (const body of cases) {
        const response = await apiRequest(harness.app, '/v1/goals', {
          method: 'POST',
          token: user.accessToken,
          body,
        });
        expect(response.status).toBe(400);
        const error = await readJson<ErrorBody>(response);
        expect(error.error.code).toBe('validation_error');
      }
    });

    it('requires auth and rate limits per user', async () => {
      const noAuth = await apiRequest(harness.app, '/v1/goals', {
        method: 'POST',
        body: GOAL_BODY,
      });
      expect(noAuth.status).toBe(401);
      const invalidToken = await apiRequest(harness.app, '/v1/goals', {
        method: 'POST',
        token: 'bad',
        body: GOAL_BODY,
      });
      expect(invalidToken.status).toBe(401);

      const other = await createHarness({ rateLimits: { userMax: 1, ipMax: 100 } });
      try {
        const otherUser = await signUp(other);
        const first = await apiRequest(other.app, '/v1/goals', {
          method: 'POST',
          token: otherUser.accessToken,
          body: GOAL_BODY,
        });
        expect(first.status).toBe(201);
        const second = await apiRequest(other.app, '/v1/goals', {
          method: 'POST',
          token: otherUser.accessToken,
          body: GOAL_BODY,
        });
        expect(second.status).toBe(429);
      } finally {
        await other.close();
      }
    });
  });

  describe('GET /v1/goals', () => {
    it('lists goals newest first with cursor pagination', async () => {
      const first = await createGoal(harness, user.accessToken, { title: 'Goal one' });
      harness.clock.advance(1000);
      const second = await createGoal(harness, user.accessToken, {
        title: 'Goal two',
        kind: 'weight',
        sport: undefined,
      });
      harness.clock.advance(1000);
      const third = await createGoal(harness, user.accessToken, {
        title: 'Goal three',
        status: undefined,
      });

      const pageOne = await apiRequest(harness.app, '/v1/goals?limit=2', {
        token: user.accessToken,
      });
      expect(pageOne.status).toBe(200);
      const pageOneBody = await readJson<GoalPage>(pageOne);
      expect(pageOneBody.items.map((item) => item.id)).toEqual([third.id, second.id]);
      expect(pageOneBody.nextCursor).toBe(second.id);

      const pageTwo = await apiRequest(
        harness.app,
        `/v1/goals?limit=2&cursor=${pageOneBody.nextCursor ?? ''}`,
        { token: user.accessToken },
      );
      const pageTwoBody = await readJson<GoalPage>(pageTwo);
      expect(pageTwoBody.items.map((item) => item.id)).toEqual([first.id]);
      expect(pageTwoBody.nextCursor).toBeNull();

      const filtered = await apiRequest(harness.app, '/v1/goals?kind=weight&status=active', {
        token: user.accessToken,
      });
      const filteredBody = await readJson<GoalPage>(filtered);
      expect(filteredBody.items.map((item) => item.id)).toEqual([second.id]);

      const archived = await apiRequest(harness.app, '/v1/goals?status=archived', {
        token: user.accessToken,
      });
      await expect(readJson<GoalPage>(archived)).resolves.toEqual({
        items: [],
        nextCursor: null,
      });
    });

    it('accepts default paging and coerces numeric limits', async () => {
      await createGoal(harness, user.accessToken);
      const response = await apiRequest(harness.app, '/v1/goals?limit=1', {
        token: user.accessToken,
      });
      expect(response.status).toBe(200);
      const body = await readJson<GoalPage>(response);
      expect(body.items).toHaveLength(1);
      expect(body.nextCursor).toBeNull();
    });

    it('returns 400 for invalid query parameters', async () => {
      const cases = [
        '?limit=0',
        '?limit=101',
        '?limit=abc',
        '?limit=1.5',
        '?kind=wrong',
        '?status=wrong',
        '?cursor=',
        '?cursor=not-a-uuid',
        '?unknown=1',
      ];
      for (const query of cases) {
        const response = await apiRequest(harness.app, `/v1/goals${query}`, {
          token: user.accessToken,
        });
        expect(response.status, query).toBe(400);
        const body = await readJson<ErrorBody>(response);
        expect(body.error.code).toBe('validation_error');
        expect(body.error.details).toEqual(
          expect.arrayContaining([expect.objectContaining({ source: 'query' })]),
        );
      }
    });

    it('only returns the signed-in user goals', async () => {
      await createGoal(harness, user.accessToken);
      const other = await signUp(harness, 'other@example.test');
      const response = await apiRequest(harness.app, '/v1/goals', {
        token: other.accessToken,
      });
      await expect(readJson<GoalPage>(response)).resolves.toEqual({ items: [], nextCursor: null });
    });

    it('requires auth and rate limits per user', async () => {
      const noAuth = await apiRequest(harness.app, '/v1/goals');
      expect(noAuth.status).toBe(401);

      const other = await createHarness({ rateLimits: { userMax: 1, ipMax: 100 } });
      try {
        const otherUser = await signUp(other);
        const first = await apiRequest(other.app, '/v1/goals', {
          token: otherUser.accessToken,
        });
        expect(first.status).toBe(200);
        const second = await apiRequest(other.app, '/v1/goals', {
          token: otherUser.accessToken,
        });
        expect(second.status).toBe(429);
      } finally {
        await other.close();
      }
    });
  });

  describe('PATCH /v1/goals/:id', () => {
    it('updates the goal', async () => {
      const goal = await createGoal(harness, user.accessToken);
      const response = await apiRequest(harness.app, `/v1/goals/${goal.id}`, {
        method: 'PATCH',
        token: user.accessToken,
        body: {
          kind: 'weight',
          title: 'Updated title',
          sport: 'ride',
          targetDate: '2027-07-01',
          status: 'achieved',
          targetValue: 10.5,
          constraints: ['Keep it easy'],
          availability: { daysPerWeek: 3, minutesPerDay: [30, 0, 30, 0, 30, 0, 0] },
        },
      });
      expect(response.status).toBe(200);
      const body = await readJson<GoalBody>(response);
      expect(body).toMatchObject({
        id: goal.id,
        kind: 'weight',
        title: 'Updated title',
        sport: 'ride',
        targetDate: '2027-07-01',
        status: 'achieved',
        targetValue: 10.5,
        constraints: ['Keep it easy'],
      });

      const partial = await apiRequest(harness.app, `/v1/goals/${goal.id}`, {
        method: 'PATCH',
        token: user.accessToken,
        body: { title: 'Only the title' },
      });
      expect(partial.status).toBe(200);
      const partialBody = await readJson<GoalBody>(partial);
      expect(partialBody.title).toBe('Only the title');
      expect(partialBody.kind).toBe('weight');
    });

    it('returns 400 for invalid params or body', async () => {
      const goal = await createGoal(harness, user.accessToken);
      const badId = await apiRequest(harness.app, '/v1/goals/not-a-uuid', {
        method: 'PATCH',
        token: user.accessToken,
        body: { title: 'x' },
      });
      expect(badId.status).toBe(400);
      const badParams = await readJson<ErrorBody>(badId);
      expect(badParams.error.details).toEqual(
        expect.arrayContaining([expect.objectContaining({ source: 'params' })]),
      );

      const empty = await apiRequest(harness.app, `/v1/goals/${goal.id}`, {
        method: 'PATCH',
        token: user.accessToken,
        body: {},
      });
      expect(empty.status).toBe(400);
      const invalid = await apiRequest(harness.app, `/v1/goals/${goal.id}`, {
        method: 'PATCH',
        token: user.accessToken,
        body: { status: 'unknown' },
      });
      expect(invalid.status).toBe(400);
    });

    it('returns 404 for a missing goal or another user goal', async () => {
      const missing = await apiRequest(harness.app, `/v1/goals/${uuidv7()}`, {
        method: 'PATCH',
        token: user.accessToken,
        body: { title: 'x' },
      });
      expect(missing.status).toBe(404);
      const missingBody = await readJson<ErrorBody>(missing);
      expect(missingBody.error.code).toBe('not_found');

      const goal = await createGoal(harness, user.accessToken);
      const other = await signUp(harness, 'other@example.test');
      const forbidden = await apiRequest(harness.app, `/v1/goals/${goal.id}`, {
        method: 'PATCH',
        token: other.accessToken,
        body: { title: 'x' },
      });
      expect(forbidden.status).toBe(404);
    });

    it('requires auth and rate limits per user', async () => {
      const goal = await createGoal(harness, user.accessToken);
      const noAuth = await apiRequest(harness.app, `/v1/goals/${goal.id}`, {
        method: 'PATCH',
        body: { title: 'x' },
      });
      expect(noAuth.status).toBe(401);

      const other = await createHarness({ rateLimits: { userMax: 1, ipMax: 100 } });
      try {
        const otherUser = await signUp(other);
        const theirGoal = await createGoal(other, otherUser.accessToken);
        other.limiter.reset();
        const first = await apiRequest(other.app, `/v1/goals/${theirGoal.id}`, {
          method: 'PATCH',
          token: otherUser.accessToken,
          body: { title: 'first' },
        });
        expect(first.status).toBe(200);
        const second = await apiRequest(other.app, `/v1/goals/${theirGoal.id}`, {
          method: 'PATCH',
          token: otherUser.accessToken,
          body: { title: 'second' },
        });
        expect(second.status).toBe(429);
      } finally {
        await other.close();
      }
    });
  });

  describe('DELETE /v1/goals/:id', () => {
    it('deletes the goal and returns 204', async () => {
      const goal = await createGoal(harness, user.accessToken);
      const response = await apiRequest(harness.app, `/v1/goals/${goal.id}`, {
        method: 'DELETE',
        token: user.accessToken,
      });
      expect(response.status).toBe(204);
      await expect(response.text()).resolves.toBe('');

      const again = await apiRequest(harness.app, `/v1/goals/${goal.id}`, {
        method: 'DELETE',
        token: user.accessToken,
      });
      expect(again.status).toBe(404);
    });

    it('returns 404 for another user goal and 400 for an invalid id', async () => {
      const goal = await createGoal(harness, user.accessToken);
      const other = await signUp(harness, 'other@example.test');
      const forbidden = await apiRequest(harness.app, `/v1/goals/${goal.id}`, {
        method: 'DELETE',
        token: other.accessToken,
      });
      expect(forbidden.status).toBe(404);

      const badId = await apiRequest(harness.app, '/v1/goals/not-a-uuid', {
        method: 'DELETE',
        token: user.accessToken,
      });
      expect(badId.status).toBe(400);
      const body = await readJson<ErrorBody>(badId);
      expect(body.error.code).toBe('validation_error');
    });

    it('requires auth and rate limits per user', async () => {
      const goal = await createGoal(harness, user.accessToken);
      const noAuth = await apiRequest(harness.app, `/v1/goals/${goal.id}`, {
        method: 'DELETE',
      });
      expect(noAuth.status).toBe(401);

      const other = await createHarness({ rateLimits: { userMax: 1, ipMax: 100 } });
      try {
        const otherUser = await signUp(other);
        const theirGoal = await createGoal(other, otherUser.accessToken);
        other.limiter.reset();
        const first = await apiRequest(other.app, `/v1/goals/${theirGoal.id}`, {
          method: 'DELETE',
          token: otherUser.accessToken,
        });
        expect(first.status).toBe(204);
        const second = await apiRequest(other.app, `/v1/goals/${theirGoal.id}`, {
          method: 'DELETE',
          token: otherUser.accessToken,
        });
        expect(second.status).toBe(429);
      } finally {
        await other.close();
      }
    });
  });

  describe('PATCH /v1/goals/:id clearing values', () => {
    const patch = (id: string, body: unknown) =>
      apiRequest(harness.app, `/v1/goals/${id}`, {
        method: 'PATCH',
        token: user.accessToken,
        body,
      });

    async function stored(id: string): Promise<GoalBody | undefined> {
      const response = await apiRequest(harness.app, '/v1/goals', { token: user.accessToken });
      return (await readJson<GoalPage>(response)).items.find((goal) => goal.id === id);
    }

    it('removes the values named in clear, in the answer and in the store', async () => {
      const goal = await createGoal(harness, user.accessToken);
      const response = await patch(goal.id, { clear: ['sport', 'targetDate', 'targetValue'] });
      expect(response.status).toBe(200);
      for (const body of [await readJson<GoalBody>(response), await stored(goal.id)]) {
        expect(body).not.toHaveProperty('sport');
        expect(body).not.toHaveProperty('targetDate');
        expect(body).not.toHaveProperty('targetValue');
        expect(body?.title).toBe(goal.title);
      }
    });

    it('refuses to set and clear the same value, or to clear nothing', async () => {
      const goal = await createGoal(harness, user.accessToken);
      expect((await patch(goal.id, { clear: ['sport'], sport: 'ride' })).status).toBe(400);
      expect((await patch(goal.id, { clear: [] })).status).toBe(400);
      expect((await patch(goal.id, { clear: ['title'] })).status).toBe(400);
    });

    it('drops a target value when the goal type changes without a new one', async () => {
      const goal = await createGoal(harness, user.accessToken, {
        kind: 'weight',
        targetValue: 70,
      });
      const response = await patch(goal.id, { kind: 'event' });
      expect(await readJson<GoalBody>(response)).not.toHaveProperty('targetValue');
      expect(await stored(goal.id)).not.toHaveProperty('targetValue');
    });

    it('keeps a target value when the goal type is sent unchanged, or with a new value', async () => {
      const goal = await createGoal(harness, user.accessToken, {
        kind: 'weight',
        targetValue: 70,
      });
      await patch(goal.id, { kind: 'weight', title: 'Lighter' });
      expect((await stored(goal.id))?.targetValue).toBe(70);
      await patch(goal.id, { kind: 'performance', targetValue: 250 });
      expect((await stored(goal.id))?.targetValue).toBe(250);
    });
  });

  describe('GET /v1/goals/current', () => {
    const current = async (token = user.accessToken) => {
      const response = await apiRequest(harness.app, '/v1/goals/current', { token });
      expect(response.status).toBe(200);
      return readJson<{ goal: GoalBody | null }>(response);
    };

    it('says null when there is no active goal', async () => {
      expect(await current()).toEqual({ goal: null });
    });

    it('is the active goal changed most recently, which is what targets use', async () => {
      const first = await createGoal(harness, user.accessToken, { title: 'First' });
      harness.clock.advance(1000);
      const second = await createGoal(harness, user.accessToken, { title: 'Second' });
      expect((await current()).goal?.id).toBe(second.id);
      harness.clock.advance(1000);
      await apiRequest(harness.app, `/v1/goals/${first.id}`, {
        method: 'PATCH',
        token: user.accessToken,
        body: { title: 'First again' },
      });
      expect((await current()).goal?.id).toBe(first.id);
    });

    it('leaves out goals that are not active and other people\'s', async () => {
      const goal = await createGoal(harness, user.accessToken);
      await apiRequest(harness.app, `/v1/goals/${goal.id}`, {
        method: 'PATCH',
        token: user.accessToken,
        body: { status: 'archived' },
      });
      const other = await signUp(harness, 'other@example.test');
      await createGoal(harness, other.accessToken);
      expect(await current()).toEqual({ goal: null });
    });
  });

  it('moves energy targets to a changed goal on the next request', async () => {
    await apiRequest(harness.app, '/v1/me', {
      method: 'PATCH',
      token: user.accessToken,
      body: { birthYear: 1990, sex: 'female', heightCm: 170, weightKg: 75 },
    });
    const goal = await createGoal(harness, user.accessToken, { kind: 'weight', targetValue: 68 });
    const energy = async () => {
      const response = await apiRequest(
        harness.app,
        '/v1/nutrition/targets?from=2027-01-04&to=2027-01-04',
        { token: user.accessToken },
      );
      return (await readJson<{ targets: { energyKJ: number }[] }>(response)).targets[0]?.energyKJ;
    };
    const losing = await energy();
    await apiRequest(harness.app, `/v1/goals/${goal.id}`, {
      method: 'PATCH',
      token: user.accessToken,
      body: { clear: ['targetValue'] },
    });
    expect(await energy()).toBeGreaterThan(losing ?? Infinity);
  });
});
