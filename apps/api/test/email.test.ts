import { describe, expect, it } from 'vitest';

import { loadConfig } from '../src/config.js';
import {
  createEmailSender,
  LoggingEmailSender,
  maskEmail,
  RESEND_EMAIL_ENDPOINT,
  ResendEmailSender,
} from '../src/email.js';
import { BASE_TEST_ENV, createCapturingLogger } from './harness.js';

describe('email senders', () => {
  it('masks email addresses in logs', () => {
    expect(maskEmail('alex.tane@example.test')).toBe('a***@***');
    expect(maskEmail('@example.test')).toBe('***');
    expect(maskEmail('not-an-email')).toBe('***');
  });

  it('logs email content without the full address in the logging sender', async () => {
    const { logger, entries } = createCapturingLogger();
    const sender = new LoggingEmailSender(logger);
    await sender.send({ to: 'alex.tane@example.test', subject: 'Code', text: 'Use 123456' });
    const logged = JSON.stringify(entries);
    expect(logged).toContain('email (logging sender)');
    expect(logged).toContain('a***@***');
    expect(logged).toContain('123456');
    expect(logged).not.toContain('alex.tane@example.test');
  });

  it('sends through the Resend HTTP API', async () => {
    const requests: { url: string; init: RequestInit | undefined; body: string }[] = [];
    const fakeFetch: typeof fetch = (input, init) => {
      const url =
        typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
      const body = typeof init?.body === 'string' ? init.body : '';
      requests.push({ url, init, body });
      return Promise.resolve(new Response(JSON.stringify({ id: 'email-1' }), { status: 200 }));
    };
    const sender = new ResendEmailSender({
      apiKey: 're_test_key',
      from: 'Fuelstride <noreply@example.test>',
      fetchImpl: fakeFetch,
    });
    await sender.send({ to: 'alex.tane@example.test', subject: 'Sign in', text: 'Code 123456' });
    expect(requests).toHaveLength(1);
    expect(requests[0]?.url).toBe(RESEND_EMAIL_ENDPOINT);
    expect(requests[0]?.init?.method).toBe('POST');
    const headers = requests[0]?.init?.headers as Record<string, string>;
    expect(headers.authorization).toBe('Bearer re_test_key');
    expect(headers['content-type']).toBe('application/json');
    expect(JSON.parse(requests[0]?.body ?? '{}') as unknown).toEqual({
      from: 'Fuelstride <noreply@example.test>',
      to: ['alex.tane@example.test'],
      subject: 'Sign in',
      text: 'Code 123456',
    });
  });

  it('throws when the Resend HTTP API rejects the email', async () => {
    const sender = new ResendEmailSender({
      apiKey: 're_test_key',
      from: 'noreply@example.test',
      fetchImpl: () => Promise.resolve(new Response('nope', { status: 500 })),
    });
    await expect(
      sender.send({ to: 'alex.tane@example.test', subject: 'Sign in', text: 'Code 123456' }),
    ).rejects.toThrow('Email API returned HTTP 500');
  });

  it('picks the sender from config', () => {
    const { logger } = createCapturingLogger();
    const logConfig = loadConfig(BASE_TEST_ENV);
    expect(createEmailSender(logConfig, logger)).toBeInstanceOf(LoggingEmailSender);

    const disabledConfig = loadConfig({
      ...BASE_TEST_ENV,
      NODE_ENV: 'production',
      EMAIL_PROVIDER: undefined,
    });
    expect(disabledConfig.email).toBeNull();
    expect(createEmailSender(disabledConfig, logger)).toBeNull();

    const resendConfig = loadConfig({
      ...BASE_TEST_ENV,
      EMAIL_PROVIDER: 'resend',
      RESEND_API_KEY: 're_test_key',
      EMAIL_FROM: 'noreply@example.test',
    });
    expect(createEmailSender(resendConfig, logger)).toBeInstanceOf(ResendEmailSender);
  });
});
