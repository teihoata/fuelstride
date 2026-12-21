/**
 * Every source Fuelstride can receive health and training data from, as listed in
 * `docs/ARCHITECTURE.md` §3.2. The matching Zod schema arrives with the core domain schemas.
 */
export const SOURCE_IDS = [
  'apple_health',
  'health_connect',
  'strava',
  'garmin',
  'oura',
  'whoop',
  'polar',
  'withings',
  'google_health',
  'file_import',
  'manual',
] as const;

export type SourceId = (typeof SOURCE_IDS)[number];
