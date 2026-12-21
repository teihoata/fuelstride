import type { ProviderId } from './types.js';

/**
 * Typed connector failures. The API maps `auth_expired` to `needs_reauth`,
 * `rate_limited` to a retry later with backoff, and `provider_down` to a
 * retry with backoff; the rest describe a bad request, bad payload or bad
 * webhook and are not retried.
 */
export const CONNECTOR_ERROR_CODES = [
  'auth_expired',
  'rate_limited',
  'provider_down',
  'invalid_request',
  'provider_rejected',
  'invalid_response',
  'invalid_state',
  'invalid_webhook',
  'missing_configuration',
] as const;
export type ConnectorErrorCode = (typeof CONNECTOR_ERROR_CODES)[number];

export interface ConnectorErrorOptions {
  provider?: ProviderId;
  status?: number;
  retryAfterSeconds?: number;
  cause?: unknown;
}

export class ConnectorError extends Error {
  readonly code: ConnectorErrorCode;
  readonly provider: ProviderId | undefined;
  readonly status: number | undefined;
  readonly retryAfterSeconds: number | undefined;

  constructor(code: ConnectorErrorCode, message: string, options: ConnectorErrorOptions = {}) {
    super(message, options.cause === undefined ? undefined : { cause: options.cause });
    this.name = 'ConnectorError';
    this.code = code;
    this.provider = options.provider;
    this.status = options.status;
    this.retryAfterSeconds = options.retryAfterSeconds;
  }
}

export function isConnectorError(error: unknown): error is ConnectorError {
  return error instanceof ConnectorError;
}
