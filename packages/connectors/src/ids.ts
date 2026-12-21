import { createHash } from 'node:crypto';

/**
 * Deterministic UUID v7-shaped identifier for a provider record. The bits are
 * derived from the stable record key (source and sourceRecordId), so syncing
 * the same record twice produces the same `id`. The version and variant bits
 * are set so the value passes the core `Uuid` schema.
 */
export function deterministicUuidV7(key: string): string {
  const bytes = Buffer.from(createHash('sha256').update(key).digest().subarray(0, 16));
  bytes[6] = ((bytes[6] ?? 0) & 0x0f) | 0x70;
  bytes[8] = ((bytes[8] ?? 0) & 0x3f) | 0x80;
  const hex = bytes.toString('hex');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}
