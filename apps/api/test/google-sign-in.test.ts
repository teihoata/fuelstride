import { createHash, randomBytes } from 'node:crypto';

import { afterEach, describe, expect, it } from 'vitest';

import { GOOGLE_AUTHORIZATION_URL } from '../src/auth/google.js';
import { loadConfig } from '../src/config.js';
import { hashToken } from '../src/crypto.js';
import { createDataJobHandlers, PURGE_EXPIRED_RECORDS_JOB } from '../src/data/jobs.js';
import { googleSignInAttempts, refreshTokens, users } from '../src/db/schema.js';
import { enqueueJob, JobRunner } from '../src/jobs/runner.js';
import { CLIENT_ID, CLIENT_SECRET, FakeGoogle } from './google-fake.js';
import {
  apiRequest,
  BASE_TEST_ENV,
  createHarness,
  MutableClock,
  readJson,
  signUp,
  type HarnessOptions,
  type TestHarness,
} from './harness.js';

const EMAIL = 'alex.tane@example.test';

const GOOGLE_ENV = {
  GOOGLE_SIGNIN_CLIENT_ID: CLIENT_ID,
  GOOGLE_SIGNIN_CLIENT_SECRET: CLIENT_SECRET,
  PUBLIC_URL: 'https://api.example.test',
  AUTH_ALLOWED_EMAILS: ` ${EMAIL.toUpperCase()} , sam@example.test`,
};

const harnesses: TestHarness[] = [];

afterEach(async () => {
  await Promise.all(harnesses.splice(0).map((harness) => harness.close()));
});

interface Session {
  accessToken: string;
  refreshToken: string;
  user: { id: string; email: string };
}

async function setUp(env: NodeJS.ProcessEnv = {}, options: HarnessOptions = {}) {
  const clock = new MutableClock();
  const google = await FakeGoogle.create(clock.now);
  const harness = await createHarness({
    ...options,
    clock,
    googleFetch: google.fetch,
    env: { ...GOOGLE_ENV, ...env },
    rateLimits: { authMax: 1000, ...options.rateLimits },
  });
  harnesses.push(harness);
  return { harness, google, clock };
}

type Setup = Awaited<ReturnType<typeof setUp>>;

function pkce() {
  const codeVerifier = randomBytes(32).toString('base64url');
  const codeChallenge = createHash('sha256').update(codeVerifier).digest('base64url');
  return { codeVerifier, codeChallenge };
}

async function start({ harness, google }: Setup) {
  const { codeVerifier, codeChallenge } = pkce();
  const response = await apiRequest(harness.app, '/v1/auth/google/start', {
    method: 'POST',
    body: { codeChallenge },
  });
  expect(response.status).toBe(200);
  const body = await readJson<{ authorizationUrl: string; state: string }>(response);
  const url = new URL(body.authorizationUrl);
  google.nonce = url.searchParams.get('nonce') ?? '';
  return { ...body, url, codeVerifier };
}

/** Calls the callback as Google's redirect would, and reads where it sends the browser. */
async function callback({ harness }: Setup, query: Record<string, string>) {
  const response = await apiRequest(
    harness.app,
    `/v1/auth/google/callback?${new URLSearchParams(query).toString()}`,
  );
  expect(response.status).toBe(302);
  expect(response.headers.get('cache-control')).toBe('no-store');
  const location = new URL(response.headers.get('location') ?? '');
  expect(`${location.protocol}//${location.host}${location.pathname}`).toBe(
    'fuelstride://auth/callback',
  );
  return Object.fromEntries(location.searchParams);
}

async function complete({ harness }: Setup, code: string, codeVerifier: string) {
  return apiRequest(harness.app, '/v1/auth/google/complete', {
    method: 'POST',
    body: { code, codeVerifier },
  });
}

/** Start and callback; returns the one-time code. */
async function reachCode(setup: Setup) {
  const attempt = await start(setup);
  const result = await callback(setup, { code: 'google-code', state: attempt.state });
  expect(result).toEqual({ code: expect.any(String) as string, state: attempt.state });
  return { ...attempt, code: result.code ?? '' };
}

async function signIn(setup: Setup): Promise<Session> {
  const { code, codeVerifier } = await reachCode(setup);
  const response = await complete(setup, code, codeVerifier);
  expect(response.status).toBe(200);
  return readJson<Session>(response);
}

/** Runs a whole callback that must be refused with `error`. */
async function refusal(setup: Setup) {
  const attempt = await start(setup);
  const result = await callback(setup, { code: 'google-code', state: attempt.state });
  expect(result.state).toBe(attempt.state);
  expect(result.code).toBeUndefined();
  return result.error;
}

function refresh({ harness }: Setup, refreshToken: string) {
  return apiRequest(harness.app, '/v1/auth/refresh', { method: 'POST', body: { refreshToken } });
}

function getMe({ harness }: Setup, token: string) {
  return apiRequest(harness.app, '/v1/me', { token });
}

describe('Google sign-in', () => {
  it('signs a new person in through start, callback and complete', async () => {
    const setup = await setUp();
    const attempt = await start(setup);
    expect(`${attempt.url.origin}${attempt.url.pathname}`).toBe(GOOGLE_AUTHORIZATION_URL);
    expect(Object.fromEntries(attempt.url.searchParams)).toMatchObject({
      client_id: CLIENT_ID,
      redirect_uri: 'https://api.example.test/v1/auth/google/callback',
      response_type: 'code',
      scope: 'openid email',
      state: attempt.state,
      code_challenge_method: 'S256',
      prompt: 'select_account',
    });
    const result = await callback(setup, { code: 'google-code', state: attempt.state });

    const sent = setup.google.tokenRequests[0];
    expect(sent?.get('code')).toBe('google-code');
    expect(sent?.get('client_secret')).toBe(CLIENT_SECRET);
    expect(sent?.get('redirect_uri')).toBe('https://api.example.test/v1/auth/google/callback');
    const sentChallenge = createHash('sha256')
      .update(sent?.get('code_verifier') ?? '')
      .digest('base64url');
    expect(sentChallenge).toBe(attempt.url.searchParams.get('code_challenge'));

    const response = await complete(setup, result.code ?? '', attempt.codeVerifier);
    expect(response.status).toBe(200);
    const session = await readJson<Session>(response);
    expect(session.user.email).toBe(EMAIL);
    expect((await getMe(setup, session.accessToken)).status).toBe(200);
    expect((await refresh(setup, session.refreshToken)).status).toBe(200);
  });

  it('keeps only hashes, an encrypted verifier and no raw values in the database or log', async () => {
    const setup = await setUp();
    const { code, state, codeVerifier } = await reachCode(setup);
    const rows = await setup.harness.db.select().from(googleSignInAttempts);
    expect(rows[0]?.stateHash).toBe(hashToken(state));
    expect(rows[0]?.codeHash).toBe(hashToken(code));
    const stored = JSON.stringify(rows);
    const verifier = setup.google.tokenRequests[0]?.get('code_verifier') ?? '';
    for (const secret of [state, code, codeVerifier, verifier]) {
      expect(stored).not.toContain(secret);
    }
    await complete(setup, code, codeVerifier);
    const logged = JSON.stringify(setup.harness.logs);
    for (const secret of [state, code, codeVerifier, verifier, EMAIL, 'google-code']) {
      expect(logged.toLowerCase()).not.toContain(secret.toLowerCase());
    }
  });

  it('refuses a replayed state', async () => {
    const setup = await setUp();
    const { state } = await reachCode(setup);
    expect(await callback(setup, { code: 'google-code', state })).toEqual({
      error: 'expired',
      state,
    });
    expect(setup.google.tokenRequests).toHaveLength(1);
  });

  it('refuses an expired state', async () => {
    const setup = await setUp();
    const { state } = await start(setup);
    setup.clock.advance(10 * 60 * 1000);
    expect(await callback(setup, { code: 'google-code', state })).toEqual({
      error: 'expired',
      state,
    });
    expect(setup.google.tokenRequests).toHaveLength(0);
  });

  it('leaves out a state it does not recognise', async () => {
    const setup = await setUp();
    expect(await callback(setup, { code: 'google-code', state: 'made-up' })).toEqual({
      error: 'failed',
    });
    expect(await callback(setup, {})).toEqual({ error: 'failed' });
  });

  it('spends the one-time code on first use', async () => {
    const setup = await setUp();
    const { code, codeVerifier } = await reachCode(setup);
    expect((await complete(setup, code, codeVerifier)).status).toBe(200);
    expect((await complete(setup, code, codeVerifier)).status).toBe(401);
  });

  it('refuses a wrong verifier, and the code is then spent', async () => {
    const setup = await setUp();
    const { code, codeVerifier } = await reachCode(setup);
    expect((await complete(setup, code, pkce().codeVerifier)).status).toBe(401);
    expect((await complete(setup, code, codeVerifier)).status).toBe(401);
    expect((await complete(setup, 'made-up', codeVerifier)).status).toBe(401);
  });

  it('refuses a one-time code after two minutes', async () => {
    const setup = await setUp();
    const { code, codeVerifier } = await reachCode(setup);
    setup.clock.advance(2 * 60 * 1000);
    expect((await complete(setup, code, codeVerifier)).status).toBe(401);
  });

  it.each([
    ['a signature from another key', (google: FakeGoogle) => (google.signWithWrongKey = true)],
    ['another issuer', (google: FakeGoogle) => (google.overrides = { iss: 'https://evil.test' })],
    ['another audience', (google: FakeGoogle) => (google.overrides = { aud: 'someone-else' })],
    [
      'a second audience with another authorised party',
      (google: FakeGoogle) =>
        (google.overrides = { aud: [CLIENT_ID, 'someone-else'], azp: 'someone-else' }),
    ],
    ['another nonce', (google: FakeGoogle) => (google.overrides = { nonce: 'not-ours' })],
    ['an expired token', (google: FakeGoogle) => (google.overrides = { exp: 1 })],
    ['no expiry', (google: FakeGoogle) => (google.overrides = { exp: undefined })],
    ['Google unreachable', (google: FakeGoogle) => (google.down = true)],
  ])('fails on %s', async (_name, spoil) => {
    const setup = await setUp();
    spoil(setup.google);
    expect(await refusal(setup)).toBe('failed');
    expect(await setup.harness.db.select().from(users)).toHaveLength(0);
  });

  it('accepts the string form of email_verified and refuses an unverified email', async () => {
    const setup = await setUp();
    setup.google.identity.email_verified = false;
    expect(await refusal(setup)).toBe('not_allowed');
    setup.google.identity.email_verified = 'false';
    expect(await refusal(setup)).toBe('not_allowed');
    expect(await setup.harness.db.select().from(users)).toHaveLength(0);
    setup.google.identity.email_verified = 'true';
    expect((await signIn(setup)).user.email).toBe(EMAIL);
  });

  it('reports a cancelled or refused consent screen', async () => {
    const setup = await setUp();
    const cancelled = await start(setup);
    expect(await callback(setup, { error: 'access_denied', state: cancelled.state })).toEqual({
      error: 'cancelled',
      state: cancelled.state,
    });
    const broken = await start(setup);
    expect(await callback(setup, { error: 'server_error', state: broken.state })).toEqual({
      error: 'failed',
      state: broken.state,
    });
    const empty = await start(setup);
    expect(await callback(setup, { state: empty.state })).toEqual({
      error: 'failed',
      state: empty.state,
    });
  });

  it('refuses an account that is not on the list', async () => {
    const setup = await setUp();
    setup.google.identity.email = 'stranger@example.test';
    expect(await refusal(setup)).toBe('not_allowed');
    expect(await setup.harness.db.select().from(users)).toHaveLength(0);
  });

  it('lets anyone in with *', async () => {
    const setup = await setUp({ AUTH_ALLOWED_EMAILS: '*' });
    setup.google.identity.email = 'stranger@example.test';
    expect((await signIn(setup)).user.email).toBe('stranger@example.test');
  });

  it('links an existing email account and then matches it by Google id', async () => {
    const setup = await setUp();
    const existing = await signUp(setup.harness, EMAIL);
    expect((await signIn(setup)).user.id).toBe(existing.userId);
    // The same Google account with a new address is still the same person.
    setup.google.identity.email = 'sam@example.test';
    expect((await signIn(setup)).user.id).toBe(existing.userId);
    expect(await setup.harness.db.select().from(users)).toHaveLength(1);
  });

  it('refuses an email already linked to a different Google account', async () => {
    const setup = await setUp();
    await signIn(setup);
    setup.google.identity.sub = 'google-sub-2';
    expect(await refusal(setup)).toBe('not_allowed');
    const rows = await setup.harness.db.select().from(users);
    expect(rows.map((row) => row.googleSub)).toEqual(['google-sub-1']);
  });

  it('cleans up expired attempts on the next start and in the daily purge', async () => {
    const setup = await setUp();
    await reachCode(setup);
    setup.clock.advance(11 * 60 * 1000);
    await start(setup);
    expect(await setup.harness.db.select().from(googleSignInAttempts)).toHaveLength(1);
    setup.clock.advance(11 * 60 * 1000);
    const { db, logger } = setup.harness;
    await enqueueJob(db, { kind: PURGE_EXPIRED_RECORDS_JOB, payload: {} }, setup.clock.now());
    const runner = new JobRunner({
      db,
      logger,
      handlers: createDataJobHandlers(db),
      now: setup.clock.now,
    });
    await runner.processNext();
    expect(await db.select().from(googleSignInAttempts)).toHaveLength(0);
  });

  it('sends a rate-limited callback back to the app', async () => {
    const setup = await setUp({}, { rateLimits: { authMax: 1 } });
    await callback(setup, {});
    expect(await callback(setup, {})).toEqual({ error: 'failed' });
  });
});

describe('the allowed list', () => {
  it('ends the access of an address that is removed', async () => {
    const setup = await setUp();
    const session = await signIn(setup);
    const pending = await reachCode(setup);
    const pat = await apiRequest(setup.harness.app, '/v1/access-tokens', {
      method: 'POST',
      token: session.accessToken,
      body: { name: 'Agent', scopes: ['read:training'] },
    });
    const { secret } = await readJson<{ secret: string }>(pat);

    // The same database behind a server restarted with a different list.
    setup.harness.config.allowedEmails = new Set(['sam@example.test']);

    expect((await getMe(setup, session.accessToken)).status).toBe(401);
    expect((await complete(setup, pending.code, pending.codeVerifier)).status).toBe(401);
    const mcp = await apiRequest(setup.harness.app, '/mcp', {
      method: 'POST',
      token: secret,
      body: { jsonrpc: '2.0', id: 1, method: 'tools/list' },
    });
    expect(mcp.status).toBe(401);
    expect((await refresh(setup, session.refreshToken)).status).toBe(401);
    const tokens = await setup.harness.db.select().from(refreshTokens);
    expect(tokens.some((token) => token.revokedAt !== null)).toBe(true);
    expect(await refusal(setup)).toBe('not_allowed');
  });

  it('applies to email codes without saying who is on it', async () => {
    const setup = await setUp();
    const response = await apiRequest(setup.harness.app, '/v1/auth/otp/request', {
      method: 'POST',
      body: { email: 'stranger@example.test' },
    });
    expect(response.status).toBe(202);
    expect(setup.harness.email.messages).toHaveLength(0);
  });

  it('refuses a code that was sent before the address was removed', async () => {
    const setup = await setUp();
    await apiRequest(setup.harness.app, '/v1/auth/otp/request', {
      method: 'POST',
      body: { email: EMAIL },
    });
    const code = setup.harness.email.lastCodeFor(EMAIL);
    setup.harness.config.allowedEmails = new Set();
    const response = await apiRequest(setup.harness.app, '/v1/auth/otp/verify', {
      method: 'POST',
      body: { email: EMAIL, code },
    });
    expect(response.status).toBe(401);
  });
});

async function methods(harness: TestHarness) {
  return readJson(await apiRequest(harness.app, '/v1/auth/methods'));
}

describe('what is switched on', () => {
  it('reports Google and email codes', async () => {
    const setup = await setUp();
    expect(await methods(setup.harness)).toEqual({ google: true, emailCode: true });
  });

  it('answers cleanly with everything off', async () => {
    const harness = await createHarness({
      emailSender: null,
      env: { NODE_ENV: 'production', EMAIL_PROVIDER: undefined },
    });
    harnesses.push(harness);
    expect(await methods(harness)).toEqual({ google: false, emailCode: false });
    const started = await apiRequest(harness.app, '/v1/auth/google/start', {
      method: 'POST',
      body: { codeChallenge: pkce().codeChallenge },
    });
    expect(started.status).toBe(503);
    const back = await apiRequest(harness.app, '/v1/auth/google/callback?state=x&code=y');
    expect(back.headers.get('location')).toBe('fuelstride://auth/callback?error=failed');
  });

  const production = { ...BASE_TEST_ENV, ...GOOGLE_ENV, NODE_ENV: 'production' };
  const googleWarnings = (env: NodeJS.ProcessEnv) => {
    const config = loadConfig(env);
    const warnings = config.warnings.filter((line) => line.startsWith('Google sign-in'));
    return { on: config.googleSignIn !== null, warnings: warnings.length };
  };

  it.each([undefined, '', ' , '])(
    'stays off in production with the list %j, with one warning',
    (list) => {
      expect(googleWarnings({ ...production, AUTH_ALLOWED_EMAILS: list })).toEqual({
        on: false,
        warnings: 1,
      });
    },
  );

  it('needs the client id, secret and public address', () => {
    expect(googleWarnings(production)).toEqual({ on: true, warnings: 0 });
    for (const name of ['GOOGLE_SIGNIN_CLIENT_ID', 'GOOGLE_SIGNIN_CLIENT_SECRET', 'PUBLIC_URL']) {
      expect(googleWarnings({ ...production, [name]: '' })).toEqual({ on: false, warnings: 1 });
    }
  });

  it('tells an unset list from one that names nobody', () => {
    expect(loadConfig(BASE_TEST_ENV).allowedEmails).toBeNull();
    expect(loadConfig({ ...BASE_TEST_ENV, AUTH_ALLOWED_EMAILS: '' }).allowedEmails).toEqual(
      new Set(),
    );
  });

  it('takes PUBLIC_URL only as an origin', () => {
    const load = (PUBLIC_URL: string) => loadConfig({ ...BASE_TEST_ENV, PUBLIC_URL }).publicUrl;
    expect(load('https://api.example.test/')).toBe('https://api.example.test');
    for (const bad of ['api.example.test', 'https://api.example.test/path', 'ftp://a.test']) {
      expect(() => load(bad)).toThrow('PUBLIC_URL');
    }
  });
});
