import {
  SOURCE_IDS,
  canServeExternalAgents,
  canUseForAi,
  localDateInTimeZone,
  policyFor,
  type AiConsent,
  type MetricType,
  type SourceId,
} from '@fuelstride/core';
import { eq } from 'drizzle-orm';

import type { Database } from '../db/client.js';
import { consents } from '../db/schema.js';
import {
  emptyHealthDataSet,
  loadHealthData,
  utcBoundsForLocalDates,
  type HealthDataSet,
  type UtcRange,
} from './store.js';

export interface PolicySelectOptions {
  /** Current time, used for source retention limits. */
  now?: Date;
  /** Optional inclusive local start date. Requires `timeZone`. */
  from?: string;
  /** Optional inclusive local end date. Requires `timeZone`. */
  to?: string;
  /** User's IANA time zone for local-date range filtering. */
  timeZone?: string;
  /** When set, only samples of these types are read. */
  sampleTypes?: readonly MetricType[];
}

const DAY_MS = 86_400_000;

/** Whether a record from `source` is still inside the source's retention window. */
export function isWithinRetention(source: SourceId, startTime: string, now: Date): boolean {
  const maxDays = policyFor(source).maxRetentionDays;
  if (maxDays === null) return true;
  const startMs = Date.parse(startTime);
  if (Number.isNaN(startMs)) return false;
  return startMs >= now.getTime() - maxDays * DAY_MS;
}

function applyRetention(data: HealthDataSet, now: Date): HealthDataSet {
  return {
    workouts: data.workouts.filter((workout) =>
      isWithinRetention(workout.source, workout.startTime, now),
    ),
    samples: data.samples.filter((sample) =>
      isWithinRetention(sample.source, sample.startTime, now),
    ),
    sleepSessions: data.sleepSessions.filter((session) =>
      isWithinRetention(session.source, session.startTime, now),
    ),
  };
}

function rangeBounds(options: PolicySelectOptions): UtcRange | undefined {
  if (options.from === undefined && options.to === undefined) return undefined;
  if (options.timeZone === undefined) {
    throw new RangeError('timeZone is required when selecting a local date range');
  }
  const from = options.from ?? options.to;
  const to = options.to ?? options.from;
  if (from === undefined || to === undefined) return undefined;
  if (to < from) throw new RangeError('from must be on or before to');
  return utcBoundsForLocalDates(from, to);
}

function inLocalRange(instant: string, options: PolicySelectOptions): boolean {
  if (options.from === undefined && options.to === undefined) return true;
  if (options.timeZone === undefined) {
    throw new RangeError('timeZone is required when selecting a local date range');
  }
  const date = localDateInTimeZone(instant, options.timeZone);
  if (options.from !== undefined && date < options.from) return false;
  if (options.to !== undefined && date > options.to) return false;
  return true;
}

function applyLocalRange(data: HealthDataSet, options: PolicySelectOptions): HealthDataSet {
  if (options.from === undefined && options.to === undefined) return data;
  return {
    workouts: data.workouts.filter((workout) => inLocalRange(workout.startTime, options)),
    samples: data.samples.filter((sample) => inLocalRange(sample.startTime, options)),
    sleepSessions: data.sleepSessions.filter((session) => inLocalRange(session.endTime, options)),
  };
}

async function loadConsent(db: Database, userId: string): Promise<AiConsent | null> {
  const rows = await db
    .select({ aiProcessing: consents.aiProcessing, aiSources: consents.aiSources })
    .from(consents)
    .where(eq(consents.userId, userId))
    .limit(1);
  return rows[0] ?? null;
}

function selectDataset(
  db: Database,
  userId: string,
  sources: readonly SourceId[],
  options: PolicySelectOptions,
): Promise<HealthDataSet> {
  const bounds = rangeBounds(options);
  return loadHealthData(db, userId, {
    sources,
    ...(options.sampleTypes === undefined ? {} : { sampleTypes: options.sampleTypes }),
    ...(bounds === undefined ? {} : { start: bounds.start, end: bounds.end }),
  });
}

/**
 * Every record the user may see in their own app. Display is not AI use, so it does not need AI
 * consent, but a source's retention limit still applies (for example Strava rows older than seven
 * days, even before the daily purge runs).
 */
export async function selectForDisplay(
  db: Database,
  userId: string,
  options: PolicySelectOptions = {},
): Promise<HealthDataSet> {
  const now = options.now ?? new Date();
  const data = await selectDataset(db, userId, SOURCE_IDS, options);
  return applyLocalRange(applyRetention(data, now), options);
}

/**
 * Records that may be sent to an AI model for this user. Requires AI processing consent and a
 * per-source opt-in, and never returns a source whose policy forbids AI use (Strava).
 */
export async function selectForAi(
  db: Database,
  userId: string,
  options: PolicySelectOptions = {},
): Promise<HealthDataSet> {
  const consent = await loadConsent(db, userId);
  if (!consent?.aiProcessing) return emptyHealthDataSet();
  const allowed = SOURCE_IDS.filter((source) => canUseForAi(source, consent));
  if (allowed.length === 0) return emptyHealthDataSet();
  const data = await selectDataset(db, userId, allowed, options);
  return applyLocalRange(applyRetention(data, options.now ?? new Date()), options);
}

/**
 * Records that may be served to external agents over /mcp. Requires AI consent with a per-source
 * opt-in, the source policy's `externalAgents` allow, and therefore never returns Strava or Garmin
 * rows.
 */
export async function selectForExternalAgents(
  db: Database,
  userId: string,
  options: PolicySelectOptions = {},
): Promise<HealthDataSet> {
  const consent = await loadConsent(db, userId);
  if (!consent?.aiProcessing) return emptyHealthDataSet();
  const allowed = SOURCE_IDS.filter(
    (source) => canServeExternalAgents(source) && canUseForAi(source, consent),
  );
  if (allowed.length === 0) return emptyHealthDataSet();
  const data = await selectDataset(db, userId, allowed, options);
  return applyLocalRange(applyRetention(data, options.now ?? new Date()), options);
}
