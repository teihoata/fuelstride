/** A 15-minute and daily limit/usage pair parsed from Strava's headers. */
export interface StravaRateLimitPair {
  limit15Min: number;
  limitDaily: number;
  usage15Min: number;
  usageDaily: number;
}

export interface StravaRateLimit {
  /** `X-RateLimit-Limit` and `X-RateLimit-Usage` (overall application quota). */
  overall: StravaRateLimitPair | null;
  /** `X-ReadRateLimit-Limit` and `X-ReadRateLimit-Usage` (non-upload quota). */
  read: StravaRateLimitPair | null;
}

function parsePair(value: string | null): [number, number] | null {
  if (value === null) return null;
  const parts = value.split(',').map((part) => part.trim());
  if (parts.length !== 2) return null;
  const first = Number(parts[0]);
  const second = Number(parts[1]);
  if (!Number.isInteger(first) || !Number.isInteger(second) || first < 0 || second < 0) {
    return null;
  }
  return [first, second];
}

function parseBucket(
  headers: Headers,
  limitHeader: string,
  usageHeader: string,
): StravaRateLimitPair | null {
  const limit = parsePair(headers.get(limitHeader));
  const usage = parsePair(headers.get(usageHeader));
  if (limit === null || usage === null) return null;
  return {
    limit15Min: limit[0],
    limitDaily: limit[1],
    usage15Min: usage[0],
    usageDaily: usage[1],
  };
}

/**
 * Parses Strava's four rate-limit headers: `X-RateLimit-Limit`,
 * `X-RateLimit-Usage`, `X-ReadRateLimit-Limit` and `X-ReadRateLimit-Usage`,
 * each a comma-separated 15-minute and daily integer pair.
 */
export function parseStravaRateLimit(headers: Headers): StravaRateLimit {
  return {
    overall: parseBucket(headers, 'x-ratelimit-limit', 'x-ratelimit-usage'),
    read: parseBucket(headers, 'x-readratelimit-limit', 'x-readratelimit-usage'),
  };
}
