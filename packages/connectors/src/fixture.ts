import type { FetchLike } from './http.js';

export interface FixtureResponse {
  /** Defaults to 200. */
  status?: number;
  headers?: Record<string, string>;
  /** JSON value (serialised by the harness) or a raw string body. */
  body?: unknown;
}

export interface FixtureExchange {
  /** HTTP method; defaults to GET. */
  method?: string;
  /**
   * Full URL, or a path with query beginning with `/`. Query parameter order
   * is ignored when matching.
   */
  url: string;
  response: FixtureResponse;
}

export interface RecordedRequest {
  method: string;
  url: string;
  headers: Record<string, string>;
  body?: string;
}

function normalizeUrl(raw: string, origin: string): string {
  const url = new URL(raw, origin);
  const entries = [...url.searchParams.entries()].sort(([keyA, valueA], [keyB, valueB]) =>
    keyA === keyB ? valueA.localeCompare(valueB) : keyA.localeCompare(keyB),
  );
  const query = new URLSearchParams(entries).toString();
  return `${url.origin}${url.pathname}${query.length > 0 ? `?${query}` : ''}`;
}

function headerRecord(headers: Headers): Record<string, string> {
  const record: Record<string, string> = {};
  headers.forEach((value, key) => {
    record[key.toLowerCase()] = value;
  });
  return record;
}

function bodyText(body: RequestInit['body']): string | undefined {
  if (body === null || body === undefined) return undefined;
  if (typeof body === 'string') return body;
  if (body instanceof URLSearchParams) return body.toString();
  if (body instanceof Uint8Array) return new TextDecoder().decode(body);
  if (body instanceof ArrayBuffer) return new TextDecoder().decode(new Uint8Array(body));
  return undefined;
}

/**
 * Replays recorded provider responses in order without touching the network.
 * Each exchange is consumed once; a request with no matching exchange throws
 * so tests fail loudly on an unexpected call.
 */
export class FixtureHarness {
  private readonly exchanges: FixtureExchange[];
  private readonly consumed = new Set<number>();
  readonly requests: RecordedRequest[] = [];

  constructor(exchanges: readonly FixtureExchange[]) {
    this.exchanges = exchanges.map((exchange) => ({ ...exchange }));
  }

  readonly fetch: FetchLike = (input, init) => {
    const inputUrl =
      typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
    const requestUrl = new URL(inputUrl);
    const method = (
      init?.method ?? (input instanceof Request ? input.method : 'GET')
    ).toUpperCase();
    const headers = new Headers(
      init?.headers ?? (input instanceof Request ? input.headers : undefined),
    );
    const recordedBody = bodyText(init?.body);
    this.requests.push({
      method,
      url: requestUrl.toString(),
      headers: headerRecord(headers),
      ...(recordedBody === undefined ? {} : { body: recordedBody }),
    });
    const target = normalizeUrl(requestUrl.toString(), requestUrl.origin);
    const index = this.exchanges.findIndex((exchange, candidateIndex) => {
      if (this.consumed.has(candidateIndex)) return false;
      const exchangeMethod = (exchange.method ?? 'GET').toUpperCase();
      return exchangeMethod === method && normalizeUrl(exchange.url, requestUrl.origin) === target;
    });
    if (index === -1) {
      return Promise.reject(
        new Error(`FixtureHarness: no recorded response for ${method} ${requestUrl.toString()}`),
      );
    }
    this.consumed.add(index);
    const exchange = this.exchanges[index];
    if (exchange === undefined) {
      return Promise.reject(new Error(`FixtureHarness: missing exchange at ${String(index)}`));
    }
    const status = exchange.response.status ?? 200;
    const responseHeaders = new Headers(exchange.response.headers);
    let responseBody: string | null = null;
    if (exchange.response.body !== undefined) {
      if (typeof exchange.response.body === 'string') {
        responseBody = exchange.response.body;
      } else {
        responseBody = JSON.stringify(exchange.response.body);
        if (!responseHeaders.has('content-type')) {
          responseHeaders.set('content-type', 'application/json');
        }
      }
    }
    return Promise.resolve(new Response(responseBody, { status, headers: responseHeaders }));
  };

  /** Throws if any recorded exchange was never requested. */
  assertAllConsumed(): void {
    const unused = this.exchanges
      .map((exchange, index) => ({ exchange, index }))
      .filter(({ index }) => !this.consumed.has(index))
      .map(({ exchange }) => `${exchange.method ?? 'GET'} ${exchange.url}`);
    if (unused.length > 0) {
      throw new Error(`FixtureHarness: unused recorded responses: ${unused.join(', ')}`);
    }
  }
}

export function createFixtureFetch(exchanges: readonly FixtureExchange[]): FetchLike {
  return new FixtureHarness(exchanges).fetch;
}
