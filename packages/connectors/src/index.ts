/**
 * Whether a provider HTTP response is worth retrying. Adapters retry rate limits and server
 * errors with backoff (honouring `Retry-After`); every other status is a final answer.
 */
export function isRetryableStatus(status: number): boolean {
  return status === 429 || (status >= 500 && status <= 599);
}
