import type {
  DailySummary,
  MetricSample,
  SleepSession,
  SourceId,
  Workout,
} from '../schemas/health.js';
import { LocalDate } from '../schemas/primitives.js';
import { dailyLoadSeries } from './analytics.js';
import { assertTimeZone, eachLocalDate, localDateInTimeZone } from './dates.js';
import { dedupeWorkouts, SOURCE_PRIORITY } from './dedupe.js';
import type { SessionLoadContext } from './load.js';
import { readiness, type ReadinessDay } from './readiness.js';

/**
 * Daily summaries, per local calendar day in the user's time zone.
 *
 * - Workouts are deduplicated across sources and assigned to the local day of
 *   their start time; daily load is the sum of their session loads.
 * - Metric samples are assigned to the local day of their start time. Steps and
 *   active energy are summed per source and the day takes the largest source
 *   total, because two sources (a watch's cloud account and a phone health
 *   store it writes to) report the same movement; resting heart rate, HRV and
 *   weight are averaged (weight uses the latest reading of the day). `hrv_rmssd_ms` is preferred
 *   over `hrv_sdnn_ms` when both exist on a day.
 * - The iPhone sends Apple Health steps and energy as one total an hour (`sourceRecordId`
 *   `hour-…`). Where an hour has one, the raw samples an earlier version sent for that hour are
 *   already in it and are not added.
 * - Sleep sessions are assigned to the local day on which they end, because
 *   last night's sleep belongs to the morning. Duration is the sum of light,
 *   deep and REM stages when stages exist (awake time excluded), otherwise the
 *   session's elapsed time. Sessions that overlap in time are one night seen
 *   by several sources: only the highest-priority source (as for workouts) is
 *   counted for it. Where that source itself recorded the time twice (two
 *   trackers, or an export import and a health store), one session counts: one
 *   with stages over one without, then the longer.
 * - Readiness is computed for every day from the history up to and including
 *   that day; days before seven days of data exist return `insufficient_data`.
 * - The output is dense (rest days have load 0) and sorted by date. Records
 *   sharing `(source, sourceRecordId)` are treated as the same record.
 */

export interface BuildDailySummariesInput {
  workouts: readonly Workout[];
  samples: readonly MetricSample[];
  sleep: readonly SleepSession[];
  timeZone: string;
  /** First local date to return; earlier data still feeds readiness baselines. */
  from?: string;
  /** Last local date to return; defaults to the last date with data. */
  to?: string;
  loadContext?: SessionLoadContext;
  sleepNeedS?: number;
}

interface RecordKey {
  id: string;
  source: string;
  sourceRecordId: string;
}

interface SampleDay {
  steps: Map<SourceId, number>;
  activeEnergyKJ: Map<SourceId, number>;
  restingHr: number[];
  hrvRmssd: number[];
  hrvSdnn: number[];
  weights: { endMs: number; sourceRecordId: string; value: number }[];
}

function emptySampleDay(): SampleDay {
  return {
    steps: new Map(),
    activeEnergyKJ: new Map(),
    restingHr: [],
    hrvRmssd: [],
    hrvSdnn: [],
    weights: [],
  };
}

function uniqueRecords<T extends RecordKey>(records: readonly T[]): T[] {
  const sorted = [...records].sort(
    (a, b) =>
      a.source.localeCompare(b.source) ||
      a.sourceRecordId.localeCompare(b.sourceRecordId) ||
      a.id.localeCompare(b.id),
  );
  const seen = new Set<string>();
  const result: T[] = [];
  for (const record of sorted) {
    const key = `${record.source}\u0000${record.sourceRecordId}`;
    if (seen.has(key)) continue;
    seen.add(key);
    result.push(record);
  }
  return result;
}

function requireDate(value: string, label: string): void {
  if (!LocalDate.safeParse(value).success) {
    throw new RangeError(`${label} must be a local date in YYYY-MM-DD form: ${value}`);
  }
}

function mean(values: readonly number[]): number | undefined {
  if (values.length === 0) return undefined;
  return values.reduce((total, value) => total + value, 0) / values.length;
}

function parseSleepInstant(value: string, label: string): number {
  const ms = Date.parse(value);
  if (Number.isNaN(ms)) {
    throw new RangeError(`Sleep session ${label} must be an ISO 8601 instant: ${value}`);
  }
  return ms;
}

function sleepDurationS(session: SleepSession, startMs: number, endMs: number): number {
  if (endMs < startMs) {
    throw new RangeError('Sleep session endTime must be on or after startTime');
  }
  if (session.stagesS) {
    return session.stagesS.light + session.stagesS.deep + session.stagesS.rem;
  }
  return (endMs - startMs) / 1000;
}

function addForSource(totals: Map<SourceId, number>, source: SourceId, value: number): void {
  totals.set(source, (totals.get(source) ?? 0) + value);
}

function largestTotal(totals: Map<SourceId, number> | undefined): number | undefined {
  if (totals === undefined || totals.size === 0) return undefined;
  return Math.max(...totals.values());
}

interface TimedSleep {
  source: SourceId;
  startMs: number;
  endMs: number;
  durationS: number;
  hasStages: boolean;
}

/** Drops raw Apple Health samples for any hour that also has that metric's hourly total. */
function withoutSupersededSamples(samples: readonly MetricSample[]): MetricSample[] {
  const key = (sample: MetricSample) =>
    `${sample.type}|${String(Math.floor(Date.parse(sample.startTime) / 3_600_000))}`;
  const isHourly = (sample: MetricSample) => sample.sourceRecordId.startsWith('hour-');
  const totalled = new Set(
    samples.filter((sample) => sample.source === 'apple_health' && isHourly(sample)).map(key),
  );
  return samples.filter(
    (sample) => sample.source !== 'apple_health' || isHourly(sample) || !totalled.has(key(sample)),
  );
}

/** One session for each stretch of sleep, however many times one source recorded it. */
function withoutOverlaps(sessions: readonly TimedSleep[]): TimedSleep[] {
  const ranked = [...sessions].sort(
    (a, b) => Number(b.hasStages) - Number(a.hasStages) || b.durationS - a.durationS,
  );
  const kept: TimedSleep[] = [];
  for (const candidate of ranked) {
    const overlaps = kept.some(
      (other) => candidate.startMs < other.endMs && other.startMs < candidate.endMs,
    );
    if (!overlaps) kept.push(candidate);
  }
  return kept;
}

/** Groups sessions that overlap in time, then keeps one source's sessions from each group. */
function onePerNight(sessions: readonly TimedSleep[]): TimedSleep[] {
  const groups: TimedSleep[][] = [];
  let groupEndMs = Number.NEGATIVE_INFINITY;
  for (const session of [...sessions].sort((a, b) => a.startMs - b.startMs)) {
    const group = groups[groups.length - 1];
    if (group !== undefined && session.startMs < groupEndMs) group.push(session);
    else groups.push([session]);
    groupEndMs = Math.max(groupEndMs, session.endMs);
  }
  return groups.flatMap((group) => {
    const totals = new Map<SourceId, number>();
    for (const session of group) addForSource(totals, session.source, session.durationS);
    const [best] = [...totals].sort(
      ([a, aTotal], [b, bTotal]) =>
        SOURCE_PRIORITY[a] - SOURCE_PRIORITY[b] || bTotal - aTotal || a.localeCompare(b),
    );
    return withoutOverlaps(group.filter((session) => session.source === best?.[0]));
  });
}

/**
 * Build one `DailySummary` per local day from workouts, metric samples and
 * sleep. Returns an empty list when there is no data and no date range.
 */
export function buildDailySummaries(input: BuildDailySummariesInput): DailySummary[] {
  const { timeZone, from, to } = input;
  assertTimeZone(timeZone);
  if (from !== undefined) requireDate(from, 'from');
  if (to !== undefined) requireDate(to, 'to');
  if (from !== undefined && to !== undefined && from > to) {
    throw new RangeError('from must be on or before to');
  }

  const workouts = dedupeWorkouts(input.workouts);
  const samples = withoutSupersededSamples(uniqueRecords(input.samples));
  const sleepSessions = uniqueRecords(input.sleep);

  const sampleDays = new Map<string, SampleDay>();
  const dataDates: string[] = [];

  for (const sample of samples) {
    const date = localDateInTimeZone(sample.startTime, timeZone);
    dataDates.push(date);
    const day = sampleDays.get(date) ?? emptySampleDay();
    switch (sample.type) {
      case 'steps':
        if (Number.isFinite(sample.value) && sample.value >= 0) {
          addForSource(day.steps, sample.source, sample.value);
        }
        break;
      case 'active_energy_kj':
        if (Number.isFinite(sample.value) && sample.value >= 0) {
          addForSource(day.activeEnergyKJ, sample.source, sample.value);
        }
        break;
      case 'resting_hr':
        if (Number.isFinite(sample.value) && sample.value > 0) day.restingHr.push(sample.value);
        break;
      case 'hrv_rmssd_ms':
        if (Number.isFinite(sample.value) && sample.value >= 0) day.hrvRmssd.push(sample.value);
        break;
      case 'hrv_sdnn_ms':
        if (Number.isFinite(sample.value) && sample.value >= 0) day.hrvSdnn.push(sample.value);
        break;
      case 'weight_kg':
        if (Number.isFinite(sample.value) && sample.value > 0) {
          day.weights.push({
            endMs: Date.parse(sample.endTime),
            sourceRecordId: sample.sourceRecordId,
            value: sample.value,
          });
        }
        break;
      default:
        break;
    }
    sampleDays.set(date, day);
  }

  const sleepByDate = new Map<string, number>();
  const timedSleep = sleepSessions.map((session): TimedSleep => {
    const startMs = parseSleepInstant(session.startTime, 'startTime');
    const endMs = parseSleepInstant(session.endTime, 'endTime');
    return {
      source: session.source,
      startMs,
      endMs,
      durationS: sleepDurationS(session, startMs, endMs),
      hasStages: session.stagesS !== undefined,
    };
  });
  for (const session of onePerNight(timedSleep)) {
    const date = localDateInTimeZone(new Date(session.endMs).toISOString(), timeZone);
    dataDates.push(date);
    sleepByDate.set(date, (sleepByDate.get(date) ?? 0) + session.durationS);
  }

  for (const workout of workouts) {
    dataDates.push(localDateInTimeZone(workout.startTime, timeZone));
  }

  const anchors = [...dataDates];
  if (from !== undefined) anchors.push(from);
  if (to !== undefined) anchors.push(to);
  if (anchors.length === 0) return [];

  let computeStart = anchors[0];
  let computeEnd = anchors[0];
  for (const date of anchors) {
    if (computeStart === undefined || date < computeStart) computeStart = date;
    if (computeEnd === undefined || date > computeEnd) computeEnd = date;
  }
  if (computeStart === undefined || computeEnd === undefined) return [];

  const loadDays = dailyLoadSeries(workouts, {
    timeZone,
    from: computeStart,
    to: computeEnd,
    ...(input.loadContext ?? {}),
  });
  const loadByDate = new Map(loadDays.map((day) => [day.date, day.load]));

  const history: ReadinessDay[] = [];
  const summaries: DailySummary[] = [];
  for (const date of eachLocalDate(computeStart, computeEnd)) {
    const samplesForDay = sampleDays.get(date);
    const load = loadByDate.get(date) ?? 0;
    const summary: DailySummary = { date, load };

    const steps = largestTotal(samplesForDay?.steps);
    if (steps !== undefined) summary.steps = Math.round(steps);
    const activeEnergyKJ = largestTotal(samplesForDay?.activeEnergyKJ);
    if (activeEnergyKJ !== undefined) summary.activeEnergyKJ = activeEnergyKJ;
    const restingHr = samplesForDay ? mean(samplesForDay.restingHr) : undefined;
    if (restingHr !== undefined) summary.restingHr = restingHr;

    let hrvMs: number | undefined;
    if (samplesForDay) {
      hrvMs =
        samplesForDay.hrvRmssd.length > 0
          ? mean(samplesForDay.hrvRmssd)
          : mean(samplesForDay.hrvSdnn);
    }
    if (hrvMs !== undefined) summary.hrvMs = hrvMs;

    const sleepS = sleepByDate.get(date);
    if (sleepS !== undefined) summary.sleepS = sleepS;

    let weightSample: { endMs: number; sourceRecordId: string; value: number } | undefined;
    for (const candidate of samplesForDay?.weights ?? []) {
      if (
        !weightSample ||
        candidate.endMs > weightSample.endMs ||
        (candidate.endMs === weightSample.endMs &&
          candidate.sourceRecordId > weightSample.sourceRecordId)
      ) {
        weightSample = candidate;
      }
    }
    if (weightSample) summary.weightKg = weightSample.value;

    history.push({
      date,
      ...(hrvMs === undefined ? {} : { hrvMs }),
      ...(restingHr === undefined ? {} : { restingHr }),
      ...(sleepS === undefined ? {} : { sleepS }),
      load,
    });
    // Scoring is the costly part, so it is only done for the days asked for.
    if ((from !== undefined && date < from) || (to !== undefined && date > to)) continue;
    summary.readiness = readiness({
      date,
      history,
      ...(input.sleepNeedS === undefined ? {} : { sleepNeedS: input.sleepNeedS }),
    });
    summaries.push(summary);
  }

  return summaries;
}
