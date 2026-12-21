import { eq } from 'drizzle-orm';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { consents, profiles, users } from '../src/db/schema.js';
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

interface MeBody {
  user: { id: string; email: string; createdAt: string };
  profile: Record<string, unknown>;
}

interface ConsentBody {
  userId: string;
  aiProcessing: boolean;
  aiSources: string[];
  grantedAt: string;
}

describe('account routes', () => {
  let harness: TestHarness;
  let user: SignedUpUser;

  beforeEach(async () => {
    harness = await createHarness();
    user = await signUp(harness);
  });

  afterEach(async () => {
    await harness.close();
  });

  describe('GET /v1/me', () => {
    it('returns the signed-in user and default profile', async () => {
      const response = await apiRequest(harness.app, '/v1/me', { token: user.accessToken });
      expect(response.status).toBe(200);
      const body = await readJson<MeBody>(response);
      expect(body.user).toEqual({
        id: user.userId,
        email: user.email,
        createdAt: '2026-12-21T00:00:00.000Z',
      });
      expect(body.profile).toEqual({
        userId: user.userId,
        timeZone: 'Pacific/Auckland',
        locale: 'en-NZ',
        energyUnit: 'kJ',
        dietary: {
          pattern: 'omnivore',
          allergens: [],
          dislikes: [],
          cookingSkill: 'basic',
          maxWeeknightMinutes: 30,
        },
        householdSize: 1,
      });
    });

    it('returns 401 without a valid session', async () => {
      const missing = await apiRequest(harness.app, '/v1/me');
      expect(missing.status).toBe(401);
      expect(missing.headers.get('www-authenticate')).toBe('Bearer');
      const body = await readJson<ErrorBody>(missing);
      expect(body.error.code).toBe('unauthorized');

      const badScheme = await apiRequest(harness.app, '/v1/me', {
        headers: { authorization: 'Basic abc' },
      });
      expect(badScheme.status).toBe(401);
      const badToken = await apiRequest(harness.app, '/v1/me', { token: 'not.a.jwt' });
      expect(badToken.status).toBe(401);
    });

    it('returns 401 when the token is for a user that no longer exists', async () => {
      await harness.db.delete(users).where(eq(users.id, user.userId));
      const response = await apiRequest(harness.app, '/v1/me', { token: user.accessToken });
      expect(response.status).toBe(401);
    });

    it('rate limits per user', async () => {
      const other = await createHarness({ rateLimits: { userMax: 1, ipMax: 100 } });
      try {
        const otherUser = await signUp(other);
        const first = await apiRequest(other.app, '/v1/me', { token: otherUser.accessToken });
        expect(first.status).toBe(200);
        const second = await apiRequest(other.app, '/v1/me', { token: otherUser.accessToken });
        expect(second.status).toBe(429);
        expect(second.headers.get('ratelimit-limit')).toBe('1');
        const body = await readJson<ErrorBody>(second);
        expect(body.error.code).toBe('rate_limited');
      } finally {
        await other.close();
      }
    });
  });

  describe('PATCH /v1/me', () => {
    it('updates any profile field', async () => {
      const response = await apiRequest(harness.app, '/v1/me', {
        method: 'PATCH',
        token: user.accessToken,
        body: {
          displayName: 'Alex',
          birthYear: 1992,
          sex: 'unspecified',
          heightCm: 178.5,
          weightKg: 74.2,
          timeZone: 'Pacific/Auckland',
          locale: 'en-NZ',
          energyUnit: 'kcal',
          dietary: {
            pattern: 'vegetarian',
            allergens: ['peanuts'],
            dislikes: ['coriander'],
            cookingSkill: 'confident',
            maxWeeknightMinutes: 25,
          },
          householdSize: 3,
          weeklyGroceryBudgetCents: 22000,
        },
      });
      expect(response.status).toBe(200);
      const body = await readJson<MeBody>(response);
      expect(body.profile).toMatchObject({
        displayName: 'Alex',
        birthYear: 1992,
        sex: 'unspecified',
        heightCm: 178.5,
        weightKg: 74.2,
        energyUnit: 'kcal',
        householdSize: 3,
        weeklyGroceryBudgetCents: 22000,
        dietary: { pattern: 'vegetarian', allergens: ['peanuts'], maxWeeknightMinutes: 25 },
      });
    });

    it('accepts a single field update', async () => {
      const response = await apiRequest(harness.app, '/v1/me', {
        method: 'PATCH',
        token: user.accessToken,
        body: { displayName: 'Sam' },
      });
      expect(response.status).toBe(200);
      const body = await readJson<MeBody>(response);
      expect(body.profile.displayName).toBe('Sam');

      const otherField = await apiRequest(harness.app, '/v1/me', {
        method: 'PATCH',
        token: user.accessToken,
        body: { birthYear: 1991 },
      });
      expect(otherField.status).toBe(200);
      const otherBody = await readJson<MeBody>(otherField);
      expect(otherBody.profile.birthYear).toBe(1991);
      expect(otherBody.profile.displayName).toBe('Sam');
    });

    it('returns internal_error when the profile or consent row is missing', async () => {
      await harness.db.delete(profiles).where(eq(profiles.userId, user.userId));
      const missingProfile = await apiRequest(harness.app, '/v1/me', {
        token: user.accessToken,
      });
      expect(missingProfile.status).toBe(500);

      await harness.db.delete(consents).where(eq(consents.userId, user.userId));
      const missingConsent = await apiRequest(harness.app, '/v1/me/consent', {
        token: user.accessToken,
      });
      expect(missingConsent.status).toBe(500);
    });

    it('returns 400 for invalid updates', async () => {
      const empty = await apiRequest(harness.app, '/v1/me', {
        method: 'PATCH',
        token: user.accessToken,
        body: {},
      });
      expect(empty.status).toBe(400);

      const unknown = await apiRequest(harness.app, '/v1/me', {
        method: 'PATCH',
        token: user.accessToken,
        body: { nickname: 'Al' },
      });
      expect(unknown.status).toBe(400);

      const badValue = await apiRequest(harness.app, '/v1/me', {
        method: 'PATCH',
        token: user.accessToken,
        body: { householdSize: 0, sex: 'robot' },
      });
      expect(badValue.status).toBe(400);
      const body = await readJson<ErrorBody>(badValue);
      expect(body.error.code).toBe('validation_error');
    });

    it('requires auth and rate limits per user', async () => {
      const noAuth = await apiRequest(harness.app, '/v1/me', {
        method: 'PATCH',
        body: { displayName: 'Alex' },
      });
      expect(noAuth.status).toBe(401);

      const other = await createHarness({ rateLimits: { userMax: 1, ipMax: 100 } });
      try {
        const otherUser = await signUp(other);
        const first = await apiRequest(other.app, '/v1/me', {
          method: 'PATCH',
          token: otherUser.accessToken,
          body: { displayName: 'First' },
        });
        expect(first.status).toBe(200);
        const second = await apiRequest(other.app, '/v1/me', {
          method: 'PATCH',
          token: otherUser.accessToken,
          body: { displayName: 'Second' },
        });
        expect(second.status).toBe(429);
      } finally {
        await other.close();
      }
    });

    it('returns the default profile fields as null-free JSON', async () => {
      const rows = await harness.db.select().from(profiles).where(eq(profiles.userId, user.userId));
      expect(rows[0]?.displayName).toBeNull();
      const response = await apiRequest(harness.app, '/v1/me', { token: user.accessToken });
      const text = await response.text();
      expect(text).not.toContain('displayName');
      expect(text).not.toContain('birthYear');
    });
  });

  describe('consent routes', () => {
    it('returns and updates AI consent', async () => {
      const initial = await apiRequest(harness.app, '/v1/me/consent', {
        token: user.accessToken,
      });
      expect(initial.status).toBe(200);
      await expect(readJson<ConsentBody>(initial)).resolves.toEqual({
        userId: user.userId,
        aiProcessing: false,
        aiSources: [],
        grantedAt: '2026-12-21T00:00:00.000Z',
      });

      harness.clock.advance(60_000);
      const update = await apiRequest(harness.app, '/v1/me/consent', {
        method: 'PUT',
        token: user.accessToken,
        body: {
          aiProcessing: true,
          aiSources: ['apple_health', 'oura', 'apple_health'],
        },
      });
      expect(update.status).toBe(200);
      await expect(readJson<ConsentBody>(update)).resolves.toEqual({
        userId: user.userId,
        aiProcessing: true,
        aiSources: ['apple_health', 'oura'],
        grantedAt: '2026-12-21T00:01:00.000Z',
      });

      const reread = await apiRequest(harness.app, '/v1/me/consent', {
        token: user.accessToken,
      });
      await expect(readJson<ConsentBody>(reread)).resolves.toMatchObject({
        aiProcessing: true,
        aiSources: ['apple_health', 'oura'],
      });
    });

    it('validates consent updates', async () => {
      const invalidSource = await apiRequest(harness.app, '/v1/me/consent', {
        method: 'PUT',
        token: user.accessToken,
        body: { aiProcessing: true, aiSources: ['not_a_source'] },
      });
      expect(invalidSource.status).toBe(400);
      const missing = await apiRequest(harness.app, '/v1/me/consent', {
        method: 'PUT',
        token: user.accessToken,
        body: { aiProcessing: true },
      });
      expect(missing.status).toBe(400);
      const body = await readJson<ErrorBody>(missing);
      expect(body.error.code).toBe('validation_error');
    });

    it('requires auth and rate limits both consent routes', async () => {
      const noAuthGet = await apiRequest(harness.app, '/v1/me/consent');
      expect(noAuthGet.status).toBe(401);
      const noAuthPut = await apiRequest(harness.app, '/v1/me/consent', {
        method: 'PUT',
        body: { aiProcessing: true, aiSources: [] },
      });
      expect(noAuthPut.status).toBe(401);

      const other = await createHarness({ rateLimits: { userMax: 1, ipMax: 100 } });
      try {
        const otherUser = await signUp(other);
        const firstGet = await apiRequest(other.app, '/v1/me/consent', {
          token: otherUser.accessToken,
        });
        expect(firstGet.status).toBe(200);
        const secondGet = await apiRequest(other.app, '/v1/me/consent', {
          token: otherUser.accessToken,
        });
        expect(secondGet.status).toBe(429);
        other.limiter.reset();
        const firstPut = await apiRequest(other.app, '/v1/me/consent', {
          method: 'PUT',
          token: otherUser.accessToken,
          body: { aiProcessing: true, aiSources: [] },
        });
        expect(firstPut.status).toBe(200);
        const secondPut = await apiRequest(other.app, '/v1/me/consent', {
          method: 'PUT',
          token: otherUser.accessToken,
          body: { aiProcessing: false, aiSources: [] },
        });
        expect(secondPut.status).toBe(429);
      } finally {
        await other.close();
      }
    });
  });
});
