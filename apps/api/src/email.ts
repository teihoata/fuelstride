import type { Logger } from 'pino';

import type { Config } from './config.js';

export interface EmailMessage {
  to: string;
  subject: string;
  text: string;
}

/** The port every outbound email goes through. */
export interface EmailSender {
  send(message: EmailMessage): Promise<void>;
}

/** Masks an address so logs never hold a personal email address. */
export function maskEmail(address: string): string {
  const at = address.indexOf('@');
  if (at <= 0) return '***';
  return `${address.slice(0, 1)}***@***`;
}

/** Development sender: logs the email content (never the full address) instead of sending it. */
export class LoggingEmailSender implements EmailSender {
  private readonly logger: Logger;

  constructor(logger: Logger) {
    this.logger = logger;
  }

  send(message: EmailMessage): Promise<void> {
    this.logger.info(
      { to: maskEmail(message.to), subject: message.subject, text: message.text },
      'email (logging sender)',
    );
    return Promise.resolve();
  }
}

export const RESEND_EMAIL_ENDPOINT = 'https://api.resend.com/emails';

/** Sends email through Resend's HTTP API (https://resend.com/docs/api-reference/emails/send-email). */
export class ResendEmailSender implements EmailSender {
  private readonly apiKey: string;
  private readonly from: string;
  private readonly fetchImpl: typeof fetch;

  constructor(options: { apiKey: string; from: string; fetchImpl?: typeof fetch }) {
    this.apiKey = options.apiKey;
    this.from = options.from;
    this.fetchImpl = options.fetchImpl ?? fetch;
  }

  async send(message: EmailMessage): Promise<void> {
    const response = await this.fetchImpl(RESEND_EMAIL_ENDPOINT, {
      method: 'POST',
      headers: {
        authorization: `Bearer ${this.apiKey}`,
        'content-type': 'application/json',
      },
      body: JSON.stringify({
        from: this.from,
        to: [message.to],
        subject: message.subject,
        text: message.text,
      }),
    });
    if (!response.ok) {
      throw new Error(`Email API returned HTTP ${String(response.status)}`);
    }
  }
}

/** Picks the email sender from config; null means email features are switched off. */
export function createEmailSender(
  config: Config,
  logger: Logger,
  fetchImpl?: typeof fetch,
): EmailSender | null {
  if (config.email === null) return null;
  if (config.email.provider === 'log') return new LoggingEmailSender(logger);
  return new ResendEmailSender({ apiKey: config.email.apiKey, from: config.email.from, fetchImpl });
}
