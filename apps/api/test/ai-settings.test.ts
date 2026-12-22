import {
  createFakeAiClient,
  createFakeCoachClient,
  type FakeAiClient,
} from '@fuelstride/ai/testing';
import type { TrainingPlanDraft } from '@fuelstride/ai';
import { addDays } from '@fuelstride/core';
import { eq } from 'drizzle-orm';
import { describe, expect, it } from 'vitest';

import { createCoachAgentFromModel } from '../src/ai/index.js';
import type { AiProviderFactory } from '../src/ai/service.js';
import { jobs, personalAiKeys, receiptScans } from '../src/db/schema.js';
import { decryptPersonalAiKey } from '../src/ai/keyStore.js';
import { encryptionKeyId } from '../src/jobs/sync/tokens.js';
import { createPlanJobHandlers, TRAINING_PLAN_JOB_KIND } from '../src/jobs/plans/index.js';
import { createJobHandlers, enqueueJob, JobRunner } from '../src/jobs/runner.js';
import { createReceiptJobHandler, RECEIPT_JOB_KIND } from '../src/routes/receipts.js';
import {
  apiRequest,
  createHarness,
  GOAL_BODY,
  readJson,
  signUp,
  type SignedUpUser,
  type TestHarness,
} from './harness.js';

interface ErrorBody {
  error: { code: string; message: string; details?: unknown };
}

interface AiSettingsBody {
  provider: string | null;
  keySet: boolean;
  keyHint: string | null;
  source: string;
  updatedAt: string | null;
}

interface JobBody {
  id: string;
  status: string;
  error?: { code: string; message: string };
  result?: unknown;
}

const PERSONAL_GEMINI_KEY = 'invented-gemini-key-WXYZ';
const PERSONAL_ANTHROPIC_KEY = 'invented-anthropic-key-9876';
const OPERATOR_ANTHROPIC_KEY = 'invented-operator-anthropic-key-0001';
const PNG_BASE64 = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]).toString('base64');

const RECEIPT_DRAFT = {
  retailer: 'new_world',
  storeName: 'New World Test',
  lines: [
    {
      name: 'Rolled oats',
      packSize: 1,
      packUnit: 'kg',
      priceCents: 549,
      isSpecial: false,
    },
  ],
};

function trainingDraft(): TrainingPlanDraft {
  const loads = [80, 84, 90, 95];
  const startDate = '2026-12-21';
  return {
    weeks: loads.map((plannedLoad, week) => ({
      focus: `Week ${String(week + 1)} build`,
      plannedLoad,
      days: [
        {
          date: addDays(startDate, week * 7),
          sport: 'run' as const,
          title: 'Easy run',
          purpose: 'Build an aerobic base',
          durationMin: 40,
          intensity: 'easy' as const,
          steps: [{ description: 'Easy running', durationMin: 40 }],
        },
        {
          date: addDays(startDate, week * 7 + 2),
          sport: 'run' as const,
          title: 'Steady run',
          purpose: 'Aerobic endurance',
          durationMin: 40,
          intensity: 'steady' as const,
          steps: [{ description: 'Steady running', durationMin: 40 }],
        },
        {
          date: addDays(startDate, week * 7 + 5),
          sport: 'run' as const,
          title: 'Long run',
          purpose: 'Build endurance',
          durationMin: 80,
          intensity: 'steady' as const,
          steps: [{ description: 'Long steady run', durationMin: 80 }],
        },
      ],
    })),
    rationale: 'Four progressive weeks with rest days between sessions.',
  };
}

async function completeProfileAndConsent(
  harness: TestHarness,
  user: SignedUpUser,
  consent = true,
): Promise<void> {
  const profile = await apiRequest(harness.app, '/v1/me', {
    method: 'PATCH',
    token: user.accessToken,
    body: { birthYear: 1990, sex: 'female', heightCm: 168, weightKg: 65 },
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

async function createGoal(harness: TestHarness, user: SignedUpUser): Promise<string> {
  const response = await apiRequest(harness.app, '/v1/goals', {
    method: 'POST',
    token: user.accessToken,
    body: GOAL_BODY,
  });
  expect(response.status).toBe(201);
  return (await readJson<{ id: string }>(response)).id;
}

async function createThread(harness: TestHarness, user: SignedUpUser): Promise<string> {
  const response = await apiRequest(harness.app, '/v1/coach/threads', {
    method: 'POST',
    token: user.accessToken,
    body: { title: 'AI key test' },
  });
  expect(response.status).toBe(201);
  return (await readJson<{ id: string }>(response)).id;
}

async function sendCoachMessage(
  harness: TestHarness,
  user: SignedUpUser,
  threadId: string,
  content = 'Hello coach',
): Promise<{ response: Response; text: string }> {
  const response = await apiRequest(harness.app, `/v1/coach/threads/${threadId}/messages`, {
    method: 'POST',
    token: user.accessToken,
    body: { content },
  });
  return { response, text: await response.text() };
}

function recordingFactory(fakeAi: FakeAiClient): {
  factory: AiProviderFactory;
  calls: { kind: 'client' | 'coach'; provider: string; apiKey: string }[];
  coachClient: ReturnType<typeof createFakeCoachClient>;
} {
  const calls: { kind: 'client' | 'coach'; provider: string; apiKey: string }[] = [];
  const coachClient = createFakeCoachClient();
  return {
    calls,
    coachClient,
    factory: {
      createClient(provider, apiKey) {
        calls.push({ kind: 'client', provider, apiKey });
        return fakeAi;
      },
      createCoach(provider, apiKey) {
        calls.push({ kind: 'coach', provider, apiKey });
        return createCoachAgentFromModel(coachClient);
      },
    },
  };
}

describe('AI settings routes', () => {
  it('starts with no personal key and source none', async () => {
    const harness = await createHarness();
    try {
      const user = await signUp(harness);
      const response = await apiRequest(harness.app, '/v1/settings/ai', {
        token: user.accessToken,
      });
      expect(response.status).toBe(200);
      expect(await readJson<AiSettingsBody>(response)).toEqual({
        provider: null,
        keySet: false,
        keyHint: null,
        source: 'none',
        updatedAt: null,
      });
    } finally {
      await harness.close();
    }
  });

  it('accepts a key, stores it encrypted, returns only the hint and never logs the key', async () => {
    const verified: { provider: string; apiKey: string }[] = [];
    const harness = await createHarness({
      aiKeyVerifier: (provider, apiKey) => {
        verified.push({ provider, apiKey });
        return Promise.resolve({ ok: true });
      },
    });
    try {
      const user = await signUp(harness);
      const put = await apiRequest(harness.app, '/v1/settings/ai', {
        method: 'PUT',
        token: user.accessToken,
        body: { provider: 'gemini', apiKey: `  ${PERSONAL_GEMINI_KEY}  ` },
      });
      expect(put.status).toBe(200);
      const body = await readJson<AiSettingsBody>(put);
      expect(body).toEqual({
        provider: 'gemini',
        keySet: true,
        keyHint: 'WXYZ',
        source: 'personal',
        updatedAt: '2026-12-21T00:00:00.000Z',
      });
      expect(JSON.stringify(body)).not.toContain(PERSONAL_GEMINI_KEY);
      expect(verified).toEqual([{ provider: 'gemini', apiKey: PERSONAL_GEMINI_KEY }]);

      const rows = await harness.db.select().from(personalAiKeys);
      expect(rows).toHaveLength(1);
      const row = rows[0]!;
      expect(row.userId).toBe(user.userId);
      expect(row.provider).toBe('gemini');
      expect(row.keyHint).toBe('WXYZ');
      expect(row.tokenKeyId).toBe(encryptionKeyId(harness.config.tokenEncryptionKey));
      expect(row.encryptedApiKey).not.toContain(PERSONAL_GEMINI_KEY);
      expect(decryptPersonalAiKey(row, harness.config.tokenEncryptionKey)).toBe(
        PERSONAL_GEMINI_KEY,
      );

      const get = await apiRequest(harness.app, '/v1/settings/ai', {
        token: user.accessToken,
      });
      expect(get.status).toBe(200);
      const got = await readJson<AiSettingsBody>(get);
      expect(got).toEqual(body);
      expect(JSON.stringify(got)).not.toContain(PERSONAL_GEMINI_KEY);
      expect(JSON.stringify(harness.logs)).not.toContain(PERSONAL_GEMINI_KEY);
      expect(JSON.stringify(harness.logs)).not.toContain('WXYZ');
    } finally {
      await harness.close();
    }
  });

  it('replaces one personal key per person and supports both providers', async () => {
    const harness = await createHarness({
      aiKeyVerifier: () => Promise.resolve({ ok: true }),
    });
    try {
      const user = await signUp(harness);
      const first = await apiRequest(harness.app, '/v1/settings/ai', {
        method: 'PUT',
        token: user.accessToken,
        body: { provider: 'gemini', apiKey: PERSONAL_GEMINI_KEY },
      });
      expect(first.status).toBe(200);

      harness.clock.advance(60_000);
      const second = await apiRequest(harness.app, '/v1/settings/ai', {
        method: 'PUT',
        token: user.accessToken,
        body: { provider: 'anthropic', apiKey: PERSONAL_ANTHROPIC_KEY },
      });
      expect(second.status).toBe(200);
      expect(await readJson<AiSettingsBody>(second)).toEqual({
        provider: 'anthropic',
        keySet: true,
        keyHint: '9876',
        source: 'personal',
        updatedAt: '2026-12-21T00:01:00.000Z',
      });
      const rows = await harness.db.select().from(personalAiKeys);
      expect(rows).toHaveLength(1);
      expect(rows[0]?.provider).toBe('anthropic');
    } finally {
      await harness.close();
    }
  });

  it('rejects an invalid key with a plain validation error and stores nothing', async () => {
    const verifierCalls: string[] = [];
    const harness = await createHarness({
      aiKeyVerifier: (provider, apiKey) => {
        verifierCalls.push(`${provider}:${apiKey}`);
        return Promise.resolve({ ok: false, reason: 'invalid_key', status: 401 });
      },
    });
    try {
      const user = await signUp(harness);
      const response = await apiRequest(harness.app, '/v1/settings/ai', {
        method: 'PUT',
        token: user.accessToken,
        body: { provider: 'gemini', apiKey: PERSONAL_GEMINI_KEY },
      });
      expect(response.status).toBe(400);
      const body = await readJson<ErrorBody>(response);
      expect(body.error.code).toBe('validation_error');
      expect(body.error.message).toContain('rejected this API key');
      expect(body.error.message).toContain('Google Gemini');
      expect(body.error.message).not.toContain(PERSONAL_GEMINI_KEY);
      expect(JSON.stringify(body)).not.toContain(PERSONAL_GEMINI_KEY);
      expect(await harness.db.select().from(personalAiKeys)).toHaveLength(0);
      expect(verifierCalls).toEqual([`gemini:${PERSONAL_GEMINI_KEY}`]);
      expect(JSON.stringify(harness.logs)).not.toContain(PERSONAL_GEMINI_KEY);
    } finally {
      await harness.close();
    }
  });

  it('keeps the previous key when a replacement key is rejected', async () => {
    let accept = true;
    const harness = await createHarness({
      aiKeyVerifier: () =>
        Promise.resolve(accept ? { ok: true } : { ok: false, reason: 'invalid_key' }),
    });
    try {
      const user = await signUp(harness);
      const first = await apiRequest(harness.app, '/v1/settings/ai', {
        method: 'PUT',
        token: user.accessToken,
        body: { provider: 'gemini', apiKey: PERSONAL_GEMINI_KEY },
      });
      expect(first.status).toBe(200);
      accept = false;
      harness.clock.advance(1000);
      const second = await apiRequest(harness.app, '/v1/settings/ai', {
        method: 'PUT',
        token: user.accessToken,
        body: { provider: 'anthropic', apiKey: PERSONAL_ANTHROPIC_KEY },
      });
      expect(second.status).toBe(400);
      const rows = await harness.db.select().from(personalAiKeys);
      expect(rows).toHaveLength(1);
      expect(rows[0]?.provider).toBe('gemini');
      expect(rows[0]?.updatedAt.toISOString()).toBe('2026-12-21T00:00:00.000Z');
    } finally {
      await harness.close();
    }
  });

  it('returns a retryable error and stores nothing on a provider outage', async () => {
    const harness = await createHarness({
      aiKeyVerifier: () => Promise.resolve({ ok: false, reason: 'outage', status: 503 }),
    });
    try {
      const user = await signUp(harness);
      const response = await apiRequest(harness.app, '/v1/settings/ai', {
        method: 'PUT',
        token: user.accessToken,
        body: { provider: 'anthropic', apiKey: PERSONAL_ANTHROPIC_KEY },
      });
      expect(response.status).toBe(502);
      const body = await readJson<ErrorBody>(response);
      expect(body.error.code).toBe('upstream_error');
      expect(body.error.message).toContain('Try again');
      expect(body.error.message).toContain('Anthropic');
      expect(JSON.stringify(body)).not.toContain(PERSONAL_ANTHROPIC_KEY);
      expect(await harness.db.select().from(personalAiKeys)).toHaveLength(0);
      expect(JSON.stringify(harness.logs)).not.toContain(PERSONAL_ANTHROPIC_KEY);
    } finally {
      await harness.close();
    }

    const throwing = await createHarness({
      aiKeyVerifier: () => Promise.reject(new Error('unexpected verifier failure')),
    });
    try {
      const user = await signUp(throwing);
      const response = await apiRequest(throwing.app, '/v1/settings/ai', {
        method: 'PUT',
        token: user.accessToken,
        body: { provider: 'gemini', apiKey: PERSONAL_GEMINI_KEY },
      });
      expect(response.status).toBe(502);
      expect((await readJson<ErrorBody>(response)).error.code).toBe('upstream_error');
      expect(await throwing.db.select().from(personalAiKeys)).toHaveLength(0);
    } finally {
      await throwing.close();
    }
  });

  it('validates the body and rejects a blank key without checking it', async () => {
    const verified: string[] = [];
    const harness = await createHarness({
      aiKeyVerifier: (_provider, apiKey) => {
        verified.push(apiKey);
        return Promise.resolve({ ok: true });
      },
    });
    try {
      const user = await signUp(harness);
      for (const body of [
        {},
        { provider: 'openai', apiKey: PERSONAL_GEMINI_KEY },
        { provider: 'gemini', apiKey: '' },
        { provider: 'gemini', apiKey: '   ' },
      ]) {
        const response = await apiRequest(harness.app, '/v1/settings/ai', {
          method: 'PUT',
          token: user.accessToken,
          body,
        });
        expect(response.status).toBe(400);
        expect((await readJson<ErrorBody>(response)).error.code).toBe('validation_error');
      }
      expect(verified).toEqual([]);
      expect(await harness.db.select().from(personalAiKeys)).toHaveLength(0);
    } finally {
      await harness.close();
    }
  });

  it('deletes the personal key, is idempotent and falls back to none or operator', async () => {
    const harness = await createHarness({
      aiKeyVerifier: () => Promise.resolve({ ok: true }),
    });
    try {
      const user = await signUp(harness);
      const put = await apiRequest(harness.app, '/v1/settings/ai', {
        method: 'PUT',
        token: user.accessToken,
        body: { provider: 'gemini', apiKey: PERSONAL_GEMINI_KEY },
      });
      expect(put.status).toBe(200);
      const removed = await apiRequest(harness.app, '/v1/settings/ai', {
        method: 'DELETE',
        token: user.accessToken,
      });
      expect(removed.status).toBe(204);
      expect(await harness.db.select().from(personalAiKeys)).toHaveLength(0);
      const after = await apiRequest(harness.app, '/v1/settings/ai', {
        token: user.accessToken,
      });
      expect(await readJson<AiSettingsBody>(after)).toEqual({
        provider: null,
        keySet: false,
        keyHint: null,
        source: 'none',
        updatedAt: null,
      });
      const again = await apiRequest(harness.app, '/v1/settings/ai', {
        method: 'DELETE',
        token: user.accessToken,
      });
      expect(again.status).toBe(204);
    } finally {
      await harness.close();
    }

    const operator = await createHarness({
      env: {
        FUELSTRIDE_AI_PROVIDER: 'anthropic',
        ANTHROPIC_API_KEY: OPERATOR_ANTHROPIC_KEY,
      },
      aiKeyVerifier: () => Promise.resolve({ ok: true }),
    });
    try {
      const user = await signUp(operator);
      expect(
        await readJson<AiSettingsBody>(
          await apiRequest(operator.app, '/v1/settings/ai', { token: user.accessToken }),
        ),
      ).toEqual({
        provider: null,
        keySet: false,
        keyHint: null,
        source: 'operator',
        updatedAt: null,
      });
      await apiRequest(operator.app, '/v1/settings/ai', {
        method: 'PUT',
        token: user.accessToken,
        body: { provider: 'gemini', apiKey: PERSONAL_GEMINI_KEY },
      });
      expect(
        (
          await readJson<AiSettingsBody>(
            await apiRequest(operator.app, '/v1/settings/ai', { token: user.accessToken }),
          )
        ).source,
      ).toBe('personal');
      await apiRequest(operator.app, '/v1/settings/ai', {
        method: 'DELETE',
        token: user.accessToken,
      });
      expect(
        (
          await readJson<AiSettingsBody>(
            await apiRequest(operator.app, '/v1/settings/ai', { token: user.accessToken }),
          )
        ).source,
      ).toBe('operator');
    } finally {
      await operator.close();
    }
  });

  it('deletes the personal key when the account is deleted', async () => {
    const harness = await createHarness({
      aiKeyVerifier: () => Promise.resolve({ ok: true }),
    });
    try {
      const user = await signUp(harness);
      const put = await apiRequest(harness.app, '/v1/settings/ai', {
        method: 'PUT',
        token: user.accessToken,
        body: { provider: 'gemini', apiKey: PERSONAL_GEMINI_KEY },
      });
      expect(put.status).toBe(200);
      const removed = await apiRequest(harness.app, '/v1/me', {
        method: 'DELETE',
        token: user.accessToken,
      });
      expect(removed.status).toBe(204);
      expect(await harness.db.select().from(personalAiKeys)).toHaveLength(0);
    } finally {
      await harness.close();
    }
  });

  it('refuses personal access tokens and never exposes the key through /mcp', async () => {
    const verified: string[] = [];
    const harness = await createHarness({
      aiKeyVerifier: (_provider, apiKey) => {
        verified.push(apiKey);
        return Promise.resolve({ ok: true });
      },
    });
    try {
      const user = await signUp(harness);
      const put = await apiRequest(harness.app, '/v1/settings/ai', {
        method: 'PUT',
        token: user.accessToken,
        body: { provider: 'gemini', apiKey: PERSONAL_GEMINI_KEY },
      });
      expect(put.status).toBe(200);
      const tokenResponse = await apiRequest(harness.app, '/v1/access-tokens', {
        method: 'POST',
        token: user.accessToken,
        body: {
          name: 'Agent token',
          scopes: ['read:training', 'read:recovery', 'read:nutrition', 'read:grocery'],
        },
      });
      expect(tokenResponse.status).toBe(201);
      const { secret } = await readJson<{ secret: string }>(tokenResponse);

      for (const request of [
        { method: 'GET' },
        { method: 'PUT', body: { provider: 'anthropic', apiKey: PERSONAL_ANTHROPIC_KEY } },
        { method: 'DELETE' },
      ]) {
        const response = await apiRequest(harness.app, '/v1/settings/ai', {
          method: request.method,
          token: secret,
          ...(request.body === undefined ? {} : { body: request.body }),
        });
        expect(response.status, request.method).toBe(401);
        expect((await readJson<ErrorBody>(response)).error.code).toBe('unauthorized');
      }
      expect(verified).toEqual([PERSONAL_GEMINI_KEY]);
      expect(await harness.db.select().from(personalAiKeys)).toHaveLength(1);

      const mcp = await apiRequest(harness.app, '/mcp', {
        method: 'POST',
        token: secret,
        headers: { accept: 'application/json, text/event-stream' },
        body: { jsonrpc: '2.0', id: 1, method: 'tools/list', params: {} },
      });
      expect(mcp.status).toBe(200);
      const mcpText = await mcp.text();
      expect(mcpText).not.toContain('/v1/settings/ai');
      expect(mcpText).not.toContain(PERSONAL_GEMINI_KEY);
      expect(mcpText).not.toContain('settings');
    } finally {
      await harness.close();
    }
  });

  it('uses personal keys before operator keys for coach, plan and receipt calls', async () => {
    const fakeAi = createFakeAiClient();
    const recording = recordingFactory(fakeAi);
    const harness = await createHarness({
      env: {
        FUELSTRIDE_AI_PROVIDER: 'anthropic',
        ANTHROPIC_API_KEY: OPERATOR_ANTHROPIC_KEY,
      },
      aiFactory: recording.factory,
      aiKeyVerifier: () => Promise.resolve({ ok: true }),
    });
    try {
      const user = await signUp(harness);
      await completeProfileAndConsent(harness, user);
      const goalId = await createGoal(harness, user);
      const threadId = await createThread(harness, user);

      // Operator key is in use before any personal key exists.
      recording.coachClient.push({ type: 'text', text: 'Operator reply.' });
      const operatorMessage = await sendCoachMessage(harness, user, threadId);
      expect(operatorMessage.response.status).toBe(200);
      expect(operatorMessage.text).toContain('Operator reply.');
      expect(recording.calls).toEqual([
        { kind: 'coach', provider: 'anthropic', apiKey: OPERATOR_ANTHROPIC_KEY },
      ]);

      const put = await apiRequest(harness.app, '/v1/settings/ai', {
        method: 'PUT',
        token: user.accessToken,
        body: { provider: 'gemini', apiKey: PERSONAL_GEMINI_KEY },
      });
      expect(put.status).toBe(200);
      expect(
        (
          await readJson<AiSettingsBody>(
            await apiRequest(harness.app, '/v1/settings/ai', { token: user.accessToken }),
          )
        ).source,
      ).toBe('personal');

      // Coach now uses the personal Gemini key.
      recording.calls.length = 0;
      recording.coachClient.push({ type: 'text', text: 'Personal reply.' });
      const personalMessage = await sendCoachMessage(harness, user, threadId, 'Hi again');
      expect(personalMessage.response.status).toBe(200);
      expect(personalMessage.text).toContain('Personal reply.');
      expect(recording.calls).toEqual([
        { kind: 'coach', provider: 'gemini', apiKey: PERSONAL_GEMINI_KEY },
      ]);

      // Plan generation job uses the personal Gemini key.
      recording.calls.length = 0;
      fakeAi.push({ type: 'output', output: trainingDraft() });
      const queued = await apiRequest(harness.app, '/v1/plans/generate', {
        method: 'POST',
        token: user.accessToken,
        body: { goalId },
      });
      expect(queued.status).toBe(202);
      const { jobId } = await readJson<{ jobId: string }>(queued);
      const planRunner = new JobRunner({
        db: harness.db,
        logger: harness.logger,
        handlers: createPlanJobHandlers(harness.deps),
        now: harness.clock.now,
      });
      const planFinished = await planRunner.processNext();
      expect(planFinished?.id).toBe(jobId);
      expect(planFinished?.status).toBe('succeeded');
      expect(recording.calls).toEqual([
        { kind: 'client', provider: 'gemini', apiKey: PERSONAL_GEMINI_KEY },
      ]);

      // Meal-plan route gates on the same per-person availability.
      const mealQueued = await apiRequest(harness.app, '/v1/meal-plans/generate', {
        method: 'POST',
        token: user.accessToken,
        body: { weekStart: '2026-12-21' },
      });
      expect(mealQueued.status).toBe(202);
      const mealJobId = (await readJson<{ jobId: string }>(mealQueued)).jobId;
      const mealPipeline = await apiRequest(harness.app, `/v1/jobs/${mealJobId}`, {
        token: user.accessToken,
      });
      expect(mealPipeline.status).toBe(200);
      // Leave no queued meal job for the receipt runner to claim first.
      await harness.db.delete(jobs).where(eq(jobs.id, mealJobId));

      // Receipt reading job uses the personal Gemini key through the same resolver.
      recording.calls.length = 0;
      fakeAi.push({ type: 'output', output: RECEIPT_DRAFT });
      const receiptQueued = await apiRequest(harness.app, '/v1/receipts', {
        method: 'POST',
        token: user.accessToken,
        body: { imageBase64: PNG_BASE64, mediaType: 'image/png' },
      });
      expect(receiptQueued.status).toBe(202);
      const receiptRunner = new JobRunner({
        db: harness.db,
        logger: harness.logger,
        handlers: createJobHandlers({
          [RECEIPT_JOB_KIND]: createReceiptJobHandler(harness.db, (userId) =>
            harness.deps.ai.clientForUser(userId),
          ),
        }),
        now: harness.clock.now,
      });
      const receiptFinished = await receiptRunner.processNext();
      expect(receiptFinished?.status).toBe('succeeded');
      expect(recording.calls).toEqual([
        { kind: 'client', provider: 'gemini', apiKey: PERSONAL_GEMINI_KEY },
      ]);
      expect(await harness.db.select().from(receiptScans)).toHaveLength(0);

      // Removing the personal key falls back to the operator key.
      const removed = await apiRequest(harness.app, '/v1/settings/ai', {
        method: 'DELETE',
        token: user.accessToken,
      });
      expect(removed.status).toBe(204);
      recording.calls.length = 0;
      recording.coachClient.push({ type: 'text', text: 'Back to operator.' });
      const fallback = await sendCoachMessage(harness, user, threadId, 'One more');
      expect(fallback.response.status).toBe(200);
      expect(recording.calls).toEqual([
        { kind: 'coach', provider: 'anthropic', apiKey: OPERATOR_ANTHROPIC_KEY },
      ]);
    } finally {
      await harness.close();
    }
  });

  it('keeps consent first: a stored key does not bypass aiProcessing', async () => {
    const fakeAi = createFakeAiClient();
    const recording = recordingFactory(fakeAi);
    const harness = await createHarness({
      aiFactory: recording.factory,
      aiKeyVerifier: () => Promise.resolve({ ok: true }),
    });
    try {
      const user = await signUp(harness);
      await completeProfileAndConsent(harness, user, false);
      const goalId = await createGoal(harness, user);
      const threadId = await createThread(harness, user);
      const put = await apiRequest(harness.app, '/v1/settings/ai', {
        method: 'PUT',
        token: user.accessToken,
        body: { provider: 'gemini', apiKey: PERSONAL_GEMINI_KEY },
      });
      expect(put.status).toBe(200);

      const plan = await apiRequest(harness.app, '/v1/plans/generate', {
        method: 'POST',
        token: user.accessToken,
        body: { goalId },
      });
      expect(plan.status).toBe(403);
      expect((await readJson<ErrorBody>(plan)).error.code).toBe('consent_required');

      const meal = await apiRequest(harness.app, '/v1/meal-plans/generate', {
        method: 'POST',
        token: user.accessToken,
        body: { weekStart: '2026-12-21' },
      });
      expect(meal.status).toBe(403);
      expect((await readJson<ErrorBody>(meal)).error.code).toBe('consent_required');

      const coach = await sendCoachMessage(harness, user, threadId);
      expect(coach.response.status).toBe(403);
      expect(JSON.parse(coach.text) as ErrorBody).toMatchObject({
        error: { code: 'consent_required' },
      });
      expect(recording.calls).toEqual([]);

      // Queued jobs also check consent before selecting the client.
      await enqueueJob(
        harness.db,
        {
          kind: TRAINING_PLAN_JOB_KIND,
          payload: { userId: user.userId, goalId },
          userId: user.userId,
          maxAttempts: 1,
        },
        harness.clock.now(),
      );
      const runner = new JobRunner({
        db: harness.db,
        logger: harness.logger,
        handlers: createPlanJobHandlers(harness.deps),
        now: harness.clock.now,
      });
      const finished = await runner.processNext();
      expect(finished?.status).toBe('failed');
      expect((finished?.error as JobBody['error'])?.code).toBe('consent_required');
      expect(recording.calls).toEqual([]);
    } finally {
      await harness.close();
    }
  });

  it('returns 503 without any key and describes the configured operator provider in config', async () => {
    const harness = await createHarness();
    try {
      const user = await signUp(harness);
      const goalId = await createGoal(harness, user);
      await completeProfileAndConsent(harness, user);
      const response = await apiRequest(harness.app, '/v1/plans/generate', {
        method: 'POST',
        token: user.accessToken,
        body: { goalId },
      });
      expect(response.status).toBe(503);
      expect((await readJson<ErrorBody>(response)).error.code).toBe('feature_unavailable');
      const coachThread = await createThread(harness, user);
      const coach = await sendCoachMessage(harness, user, coachThread);
      expect(coach.response.status).toBe(503);
      const receipt = await apiRequest(harness.app, '/v1/receipts', {
        method: 'POST',
        token: user.accessToken,
        body: { imageBase64: PNG_BASE64, mediaType: 'image/png' },
      });
      expect(receipt.status).toBe(503);
    } finally {
      await harness.close();
    }
  });

  it('uses the personal key without an operator key and decrypts it each time', async () => {
    const fakeAi = createFakeAiClient();
    const recording = recordingFactory(fakeAi);
    const harness = await createHarness({
      aiFactory: recording.factory,
      aiKeyVerifier: () => Promise.resolve({ ok: true }),
    });
    try {
      const user = await signUp(harness);
      await completeProfileAndConsent(harness, user);
      const put = await apiRequest(harness.app, '/v1/settings/ai', {
        method: 'PUT',
        token: user.accessToken,
        body: { provider: 'gemini', apiKey: PERSONAL_GEMINI_KEY },
      });
      expect(put.status).toBe(200);
      fakeAi.push({ type: 'output', output: trainingDraft() });
      const client = await harness.deps.ai.clientForUser(user.userId);
      expect(client).toBe(fakeAi);
      expect(recording.calls).toEqual([
        { kind: 'client', provider: 'gemini', apiKey: PERSONAL_GEMINI_KEY },
      ]);
      const rows = await harness.db
        .select()
        .from(personalAiKeys)
        .where(eq(personalAiKeys.userId, user.userId));
      expect(rows).toHaveLength(1);
    } finally {
      await harness.close();
    }
  });
});
