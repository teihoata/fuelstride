import type { MetricSample, MetricType, SleepSession, SourceId, Workout } from '@fuelstride/core';
import { and, asc, eq, gte, inArray, lte, type SQL } from 'drizzle-orm';

import type { Database } from '../db/client.js';
import {
  metricSamples,
  profiles,
  sleepSessions,
  workouts,
  type MetricSampleRow,
  type SleepSessionRow,
  type WorkoutRow,
} from '../db/schema.js';

/** Health records filtered by the data policy for one caller. */
export interface HealthDataSet {
  workouts: Workout[];
  samples: MetricSample[];
  sleepSessions: SleepSession[];
}

export function emptyHealthDataSet(): HealthDataSet {
  return { workouts: [], samples: [], sleepSessions: [] };
}

export function toWorkout(row: WorkoutRow): Workout {
  const workout: Workout = {
    id: row.id,
    userId: row.userId,
    source: row.source,
    sourceRecordId: row.sourceRecordId,
    sport: row.sport,
    startTime: row.startTime.toISOString(),
    endTime: row.endTime.toISOString(),
    durationS: row.durationS,
  };
  if (row.originApp !== null) workout.originApp = row.originApp;
  if (row.originDevice !== null) workout.originDevice = row.originDevice;
  if (row.movingS !== null) workout.movingS = row.movingS;
  // Zero means the source measured no distance (a strength session), so there is none to show.
  if (row.distanceM !== null && row.distanceM > 0) workout.distanceM = row.distanceM;
  if (row.elevationGainM !== null) workout.elevationGainM = row.elevationGainM;
  if (row.energyKJ !== null) workout.energyKJ = row.energyKJ;
  if (row.avgHr !== null) workout.avgHr = row.avgHr;
  if (row.maxHr !== null) workout.maxHr = row.maxHr;
  if (row.avgPowerW !== null) workout.avgPowerW = row.avgPowerW;
  if (row.normPowerW !== null) workout.normPowerW = row.normPowerW;
  if (row.avgCadence !== null) workout.avgCadence = row.avgCadence;
  if (row.hrZoneSeconds !== null) workout.hrZoneSeconds = row.hrZoneSeconds;
  if (row.rpe !== null) workout.rpe = row.rpe;
  if (row.load !== null) workout.load = row.load;
  if (row.notes !== null) workout.notes = row.notes;
  return workout;
}

export function toMetricSample(row: MetricSampleRow): MetricSample {
  return {
    id: row.id,
    userId: row.userId,
    source: row.source,
    sourceRecordId: row.sourceRecordId,
    type: row.type,
    value: row.value,
    startTime: row.startTime.toISOString(),
    endTime: row.endTime.toISOString(),
  };
}

export function toSleepSession(row: SleepSessionRow): SleepSession {
  const session: SleepSession = {
    id: row.id,
    userId: row.userId,
    source: row.source,
    sourceRecordId: row.sourceRecordId,
    startTime: row.startTime.toISOString(),
    endTime: row.endTime.toISOString(),
  };
  if (row.stagesS !== null) session.stagesS = row.stagesS;
  if (row.efficiencyPct !== null) session.efficiencyPct = row.efficiencyPct;
  return session;
}

/**
 * UTC bounds that safely enclose every local calendar day from `from` through `to` in any time
 * zone (offsets range from UTC-12 to UTC+14, including daylight-saving shifts). Callers still
 * filter by the exact local date in the user's time zone; these bounds only let Postgres use the
 * time-range indexes.
 */
export interface UtcRange {
  start: Date;
  end: Date;
}

const DAY_MS = 86_400_000;

export function utcBoundsForLocalDates(from: string, to: string): UtcRange {
  const fromMs = Date.parse(`${from}T00:00:00.000Z`);
  const toMs = Date.parse(`${to}T00:00:00.000Z`);
  if (Number.isNaN(fromMs) || Number.isNaN(toMs)) {
    throw new RangeError(`Invalid local date range: ${from}..${to}`);
  }
  return { start: new Date(fromMs - 2 * DAY_MS), end: new Date(toMs + 3 * DAY_MS) };
}

export interface HealthDataQuery {
  /** When set, only these sources are queried. */
  sources?: readonly SourceId[];
  /** When set, only samples of these types are read. */
  sampleTypes?: readonly MetricType[];
  /** Inclusive UTC lower bound for record start/end times. */
  start?: Date;
  /** Exclusive UTC upper bound for record start/end times. */
  end?: Date;
}

/** Loads the user's health records, optionally narrowed by source and a UTC time window. */
export async function loadHealthData(
  db: Database,
  userId: string,
  query: HealthDataQuery = {},
): Promise<HealthDataSet> {
  const allowedSources = query.sources;
  if (allowedSources?.length === 0) {
    return emptyHealthDataSet();
  }

  const workoutFilters: SQL[] = [eq(workouts.userId, userId)];
  const sampleFilters: SQL[] = [eq(metricSamples.userId, userId)];
  const sleepFilters: SQL[] = [eq(sleepSessions.userId, userId)];

  if (allowedSources !== undefined) {
    workoutFilters.push(inArray(workouts.source, allowedSources));
    sampleFilters.push(inArray(metricSamples.source, allowedSources));
    sleepFilters.push(inArray(sleepSessions.source, allowedSources));
  }
  if (query.sampleTypes !== undefined) {
    sampleFilters.push(inArray(metricSamples.type, query.sampleTypes));
  }
  if (query.start !== undefined) {
    workoutFilters.push(gte(workouts.startTime, query.start));
    sampleFilters.push(gte(metricSamples.startTime, query.start));
    sleepFilters.push(gte(sleepSessions.endTime, query.start));
  }
  if (query.end !== undefined) {
    workoutFilters.push(lte(workouts.startTime, query.end));
    sampleFilters.push(lte(metricSamples.startTime, query.end));
    sleepFilters.push(lte(sleepSessions.endTime, query.end));
  }

  const [workoutRows, sampleRows, sleepRows] = await Promise.all([
    db
      .select()
      .from(workouts)
      .where(and(...workoutFilters))
      .orderBy(asc(workouts.startTime), asc(workouts.id)),
    db
      .select()
      .from(metricSamples)
      .where(and(...sampleFilters))
      .orderBy(asc(metricSamples.startTime), asc(metricSamples.id)),
    db
      .select()
      .from(sleepSessions)
      .where(and(...sleepFilters))
      .orderBy(asc(sleepSessions.endTime), asc(sleepSessions.id)),
  ]);

  return {
    workouts: workoutRows.map(toWorkout),
    samples: sampleRows.map(toMetricSample),
    sleepSessions: sleepRows.map(toSleepSession),
  };
}

/** The user's configured IANA time zone for day boundaries and local-date queries. */
export async function profileTimeZone(db: Database, userId: string): Promise<string> {
  const rows = await db
    .select({ timeZone: profiles.timeZone })
    .from(profiles)
    .where(eq(profiles.userId, userId))
    .limit(1);
  const row = rows[0];
  if (row === undefined) throw new Error('Profile is missing for the signed-in user');
  return row.timeZone;
}
