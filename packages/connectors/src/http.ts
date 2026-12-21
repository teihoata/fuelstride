import { ConnectorError } from './errors.js';
import type { ProviderId } from './types.js';

export type FetchLike = (input: string | URL | Request, init?: RequestInit) => Promise<Response>;

export interface HttpClientOptions {
  /** Injectable for tests and the fixture harness; defaults to global fetch. */
  fetch?: FetchLike;
  /** Injectable so retry tests never wait. */
  sleep?: (ms: number) => Promise<void>;
  timeoutMs?: number;
  maxRetries?: number;
  retryBaseMs?: number;
  retryMaxMs?: number;
  now?: () => Date;
  random?: () => number;
  provider?: ProviderId;
}

export interface HttpRequest {
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  url: string;
  headers?: Record<string, string>;
  query?: Record<string, string | number | boolean | undefined>;
  form?: Record<string, string>;
  json?: unknown;
  timeoutMs?: number;
  maxRetries?: number;
}

export interface HttpResponse {
  status: number;
  headers: Headers;
  /** Parsed JSON value when the response is JSON, text otherwise, undefined when empty. */
  body: unknown;
  text: string;
}

interface RawResponse {
  status: number;
  headers: Headers;
  text: string;
}

/**
 * Whether a provider HTTP response is worth retrying. Adapters retry rate
 * limits and server errors with backoff (honouring `Retry-After`); every
 * other status is a final answer.
 */
export function isRetryableStatus(status: number): boolean {
  return status === 429 || (status >= 500 && status <= 599);
}

/**
 * Parses `Retry-After` as delay-seconds or an HTTP date into milliseconds.
 * Returns undefined when the header is absent or not a valid value.
 */
export function parseRetryAfter(value: string | null, now: Date = new Date()): number | undefined {
  if (value === null) return undefined;
  const trimmed = value.trim();
  if (trimmed.length === 0) return undefined;
  if (/^-?\d+$/.test(trimmed)) {
    if (trimmed.startsWith('-')) return undefined;
    const seconds = Number(trimmed);
    return Number.isFinite(seconds) ? seconds * 1000 : undefined;
  }
  const dateMs = Date.parse(trimmed);
  if (Number.isNaN(dateMs)) return undefined;
  return Math.max(0, dateMs - now.getTime());
}

function truncate(text: string, limit = 200): string {
  return text.length > limit ? `${text.slice(0, limit)}...` : text;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function extractProviderMessage(text: string): string | undefined {
  const trimmed = text.trim();
  if (trimmed.length === 0) return undefined;
  let parsed: unknown;
  try {
    parsed = JSON.parse(trimmed);
  } catch {
    return truncate(trimmed);
  }
  if (isRecord(parsed)) {
    for (const key of ['detail', 'error_description', 'message', 'title', 'error']) {
      const value = parsed[key];
      if (typeof value === 'string' && value.trim().length > 0) return truncate(value.trim());
    }
  }
  return truncate(trimmed);
}

function parseSuccessBody(
  text: string,
  headers: Headers,
  label: string,
  provider?: ProviderId,
): unknown {
  const trimmed = text.trim();
  if (trimmed.length === 0) return undefined;
  const contentType = headers.get('content-type') ?? '';
  const looksJson =
    contentType.toLowerCase().includes('json') ||
    trimmed.startsWith('{') ||
    trimmed.startsWith('[');
  if (!looksJson) return text;
  try {
    return JSON.parse(trimmed) as unknown;
  } catch (error) {
    throw new ConnectorError('invalid_response', `${label} returned invalid JSON`, {
      provider,
      cause: error,
    });
  }
}

function defaultSleep(ms: number): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}

/**
 * Fetch-based HTTP client for provider APIs. Applies a timeout to every
 * request, retries 429 and 5xx responses up to `maxRetries` times, honours
 * `Retry-After`, and maps failures to typed `ConnectorError`s.
 */
export class HttpClient {
  private readonly fetchImpl: FetchLike;
  private readonly sleep: (ms: number) => Promise<void>;
  private readonly timeoutMs: number;
  private readonly maxRetries: number;
  private readonly retryBaseMs: number;
  private readonly retryMaxMs: number;
  private readonly now: () => Date;
  private readonly random: () => number;
  private readonly provider: ProviderId | undefined;

  constructor(options: HttpClientOptions = {}) {
    this.fetchImpl = options.fetch ?? globalThis.fetch.bind(globalThis);
    this.sleep = options.sleep ?? defaultSleep;
    this.timeoutMs = options.timeoutMs ?? 10_000;
    this.maxRetries = options.maxRetries ?? 3;
    this.retryBaseMs = options.retryBaseMs ?? 500;
    this.retryMaxMs = options.retryMaxMs ?? 30_000;
    this.now = options.now ?? (() => new Date());
    this.random = options.random ?? Math.random;
    this.provider = options.provider;
  }

  async request(request: HttpRequest): Promise<HttpResponse> {
    const url = new URL(request.url);
    if (request.query !== undefined) {
      for (const [key, value] of Object.entries(request.query)) {
        if (value !== undefined) url.searchParams.set(key, String(value));
      }
    }
    const maxRetries = request.maxRetries ?? this.maxRetries;
    for (let attempt = 0; ; attempt += 1) {
      const response = await this.sendOnce(request, url);
      if (!isRetryableStatus(response.status) || attempt >= maxRetries) {
        return this.finish(request, url, response);
      }
      const retryAfterMs = parseRetryAfter(response.headers.get('retry-after'), this.now());
      const delayMs = retryAfterMs ?? this.backoffDelay(attempt);
      await this.sleep(delayMs);
    }
  }

  private async sendOnce(request: HttpRequest, url: URL): Promise<RawResponse> {
    if (request.form !== undefined && request.json !== undefined) {
      throw new ConnectorError('invalid_request', 'Request cannot have both form and json bodies', {
        provider: this.provider,
      });
    }
    const method = request.method ?? 'GET';
    const headers = new Headers();
    if (request.headers !== undefined) {
      for (const [key, value] of Object.entries(request.headers)) headers.set(key, value);
    }
    let body: string | undefined;
    if (request.form !== undefined) {
      body = new URLSearchParams(request.form).toString();
      if (!headers.has('content-type')) {
        headers.set('content-type', 'application/x-www-form-urlencoded');
      }
    } else if (request.json !== undefined) {
      body = JSON.stringify(request.json);
      if (!headers.has('content-type')) headers.set('content-type', 'application/json');
    }
    const timeoutMs = request.timeoutMs ?? this.timeoutMs;
    const controller = new AbortController();
    const timer = setTimeout(() => {
      controller.abort();
    }, timeoutMs);
    try {
      const response = await this.fetchImpl(url.toString(), {
        method,
        headers,
        body,
        signal: controller.signal,
      });
      const text = await response.text();
      return { status: response.status, headers: response.headers, text };
    } catch (error) {
      const target = `${url.origin}${url.pathname}`;
      if (controller.signal.aborted) {
        throw new ConnectorError(
          'provider_down',
          `Request to ${target} timed out after ${String(timeoutMs)}ms`,
          { provider: this.provider, cause: error },
        );
      }
      const detail = error instanceof Error ? error.message : String(error);
      throw new ConnectorError('provider_down', `Request to ${target} failed: ${detail}`, {
        provider: this.provider,
        cause: error,
      });
    } finally {
      clearTimeout(timer);
    }
  }

  private finish(request: HttpRequest, url: URL, response: RawResponse): HttpResponse {
    if (response.status >= 200 && response.status < 300) {
      const label = `${request.method ?? 'GET'} ${url.pathname}`;
      const body = parseSuccessBody(response.text, response.headers, label, this.provider);
      return { status: response.status, headers: response.headers, body, text: response.text };
    }
    const detail = extractProviderMessage(response.text);
    const suffix = detail === undefined ? '' : `: ${detail}`;
    const base = { provider: this.provider, status: response.status };
    if (response.status === 401 || response.status === 403) {
      throw new ConnectorError(
        'auth_expired',
        `Provider rejected the access token (${String(response.status)})${suffix}`,
        base,
      );
    }
    if (response.status === 429) {
      const retryAfterMs = parseRetryAfter(response.headers.get('retry-after'), this.now());
      const retryAfterSeconds =
        retryAfterMs === undefined ? undefined : Math.ceil(retryAfterMs / 1000);
      throw new ConnectorError('rate_limited', `Provider rate limit reached (429)${suffix}`, {
        ...base,
        retryAfterSeconds,
      });
    }
    if (response.status >= 500 && response.status <= 599) {
      throw new ConnectorError(
        'provider_down',
        `Provider unavailable (${String(response.status)})${suffix}`,
        base,
      );
    }
    throw new ConnectorError(
      'provider_rejected',
      `Provider rejected the request (${String(response.status)})${suffix}`,
      base,
    );
  }

  private backoffDelay(attempt: number): number {
    const base = Math.min(this.retryMaxMs, this.retryBaseMs * 2 ** attempt);
    const factor = 0.5 + this.random() * 0.5;
    return Math.round(base * factor);
  }
}
