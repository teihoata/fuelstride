import { eq } from 'drizzle-orm';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { hashToken } from '../src/crypto.js';
import { accessTokens } from '../src/db/schema.js';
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

interface AccessTokenBody {
  id: string;
  name: string;
  scopes: string[];
  createdAt: string;
  lastUsedAt?: string;
}

interface AccessTokenListBody {
  items: AccessTokenBody[];
  nextCursor: string | null;
}

interface AccessTokenCreateBody {
  token: AccessTokenBody;
  secret: string;
}

describe('personal access token routes', () => {
  let harness: TestHarness;
  let user: SignedUpUser;

  beforeEach(async () => {
    harness = await createHarness();
    user = await signUp(harness);
  });

  afterEach(async () => {
    await harness.close();
  });

  async function createToken(
    body: unknown,
    token = user.accessToken,
  ): Promise<{ status: number; body: AccessTokenCreateBody }> {
    const response = await apiRequest(harness.app, '/v1/access-tokens', {
      method: 'POST',
      token,
      body,
    });
    return { status: response.status, body: await readJson<AccessTokenCreateBody>(response) };
  }

  it('creates a token with scopes, shows the secret once and stores only its hash', async () => {
    const created = await createToken({
      name: 'Training agent',
      scopes: ['read:training', 'read:recovery', 'read:training'],
    });
    expect(created.status).toBe(201);
    expect(created.body.secret).toMatch(/^fsk_[A-Za-z0-9_-]{43}$/);
    expect(created.body.token.id).toMatch(
      /^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/,
    );
    expect(created.body.token).toMatchObject({
      name: 'Training agent',
      scopes: ['read:training', 'read:recovery'],
      createdAt: '2026-12-21T00:00:00.000Z',
    });
    expect(created.body.token).not.toHaveProperty('lastUsedAt');

    const rows = await harness.db
      .select()
      .from(accessTokens)
      .where(eq(accessTokens.id, created.body.token.id));
    expect(rows).toHaveLength(1);
    expect(rows[0]?.tokenHash).toBe(hashToken(created.body.secret));
    expect(rows[0]?.tokenHash).not.toBe(created.body.secret);
    expect(JSON.stringify(rows[0])).not.toContain(created.body.secret);

    const linked = await apiRequest(harness.app, '/v1/access-tokens', { token: user.accessToken });
    const text = await linked.text();
    expect(text).not.toContain(created.body.secret);
    expect(text).not.toContain('secret');
    expect(text).not.toContain('tokenHash');
  });

  it('lists only the signed-in user tokens with cursor pagination', async () => {
    const first = await createToken({ name: 'First', scopes: ['read:training'] });
    harness.clock.advance(1_000);
    const second = await createToken({ name: 'Second', scopes: ['read:grocery'] });
    harness.clock.advance(1_000);
    const third = await createToken({ name: 'Third', scopes: ['read:nutrition'] });

    harness.clock.advance(1_000);
    const other = await signUp(harness, 'other.person@example.test');
    await createToken({ name: 'Other user token', scopes: ['read:training'] }, other.accessToken);

    const pageOneResponse = await apiRequest(harness.app, '/v1/access-tokens?limit=2', {
      token: user.accessToken,
    });
    expect(pageOneResponse.status).toBe(200);
    const pageOne = await readJson<AccessTokenListBody>(pageOneResponse);
    expect(pageOne.items.map((item) => item.name)).toEqual(['First', 'Second']);
    expect(pageOne.nextCursor).toBe(second.body.token.id);

    const pageTwoResponse = await apiRequest(
      harness.app,
      `/v1/access-tokens?limit=2&cursor=${second.body.token.id}`,
      { token: user.accessToken },
    );
    const pageTwo = await readJson<AccessTokenListBody>(pageTwoResponse);
    expect(pageTwo.items.map((item) => item.name)).toEqual(['Third']);
    expect(pageTwo.nextCursor).toBeNull();
    expect(pageTwo.items[0]?.id).toBe(third.body.token.id);
    expect(pageOne.items[0]?.id).toBe(first.body.token.id);
  });

  it('validates token creation and pagination', async () => {
    const noName = await apiRequest(harness.app, '/v1/access-tokens', {
      method: 'POST',
      token: user.accessToken,
      body: { name: '', scopes: ['read:training'] },
    });
    expect(noName.status).toBe(400);

    const noScopes = await apiRequest(harness.app, '/v1/access-tokens', {
      method: 'POST',
      token: user.accessToken,
      body: { name: 'Agent', scopes: [] },
    });
    expect(noScopes.status).toBe(400);

    const badScope = await apiRequest(harness.app, '/v1/access-tokens', {
      method: 'POST',
      token: user.accessToken,
      body: { name: 'Agent', scopes: ['read:everything'] },
    });
    expect(badScope.status).toBe(400);
    expect((await readJson<ErrorBody>(badScope)).error.code).toBe('validation_error');

    const extraField = await apiRequest(harness.app, '/v1/access-tokens', {
      method: 'POST',
      token: user.accessToken,
      body: { name: 'Agent', scopes: ['read:training'], secret: 'made-up' },
    });
    expect(extraField.status).toBe(400);

    const badCursor = await apiRequest(harness.app, '/v1/access-tokens?cursor=not-a-uuid', {
      token: user.accessToken,
    });
    expect(badCursor.status).toBe(400);
    expect((await readJson<ErrorBody>(badCursor)).error.code).toBe('validation_error');
  });

  it('requires a session and revokes only the owner token', async () => {
    const noAuthList = await apiRequest(harness.app, '/v1/access-tokens');
    expect(noAuthList.status).toBe(401);
    const noAuthCreate = await apiRequest(harness.app, '/v1/access-tokens', {
      method: 'POST',
      body: { name: 'Agent', scopes: ['read:training'] },
    });
    expect(noAuthCreate.status).toBe(401);

    const created = await createToken({ name: 'To revoke', scopes: ['read:training'] });
    const other = await signUp(harness, 'other.person@example.test');
    const notOwner = await apiRequest(harness.app, `/v1/access-tokens/${created.body.token.id}`, {
      method: 'DELETE',
      token: other.accessToken,
    });
    expect(notOwner.status).toBe(404);

    const noAuthDelete = await apiRequest(
      harness.app,
      `/v1/access-tokens/${created.body.token.id}`,
      { method: 'DELETE' },
    );
    expect(noAuthDelete.status).toBe(401);

    const deleted = await apiRequest(harness.app, `/v1/access-tokens/${created.body.token.id}`, {
      method: 'DELETE',
      token: user.accessToken,
    });
    expect(deleted.status).toBe(204);
    expect(await deleted.text()).toBe('');

    const missing = await apiRequest(harness.app, `/v1/access-tokens/${created.body.token.id}`, {
      method: 'DELETE',
      token: user.accessToken,
    });
    expect(missing.status).toBe(404);
    expect((await readJson<ErrorBody>(missing)).error.code).toBe('not_found');

    const list = await apiRequest(harness.app, '/v1/access-tokens', { token: user.accessToken });
    await expect(readJson<AccessTokenListBody>(list)).resolves.toEqual({
      items: [],
      nextCursor: null,
    });
  });
});
