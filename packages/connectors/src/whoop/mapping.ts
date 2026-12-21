import {
  MetricSampleSchema,
  SleepSessionSchema,
  WorkoutSchema,
  type MetricSample,
  type MetricType,
  type SleepSession,
  type Sport,
  type Workout,
} from '@fuelstride/core';

import { deterministicUuidV7 } from '../ids.js';
import { parseProviderPayload } from '../parse.js';
import type { WhoopCycle, WhoopRecovery, WhoopSleep, WhoopWorkout } from './schemas.js';

const WHOOP_SPORT_MAP: Readonly<Record<string, Sport>> = {
  running: 'run',
  trail_running: 'trail_run',
  trail_run: 'trail_run',
  cycling: 'ride',
  mountain_biking: 'ride',
  bmx: 'ride',
  unicycling: 'ride',
  spin: 'virtual_ride',
  indoor_cycling: 'virtual_ride',
  virtual_cycling: 'virtual_ride',
  swimming: 'swim',
  swimming_pool: 'swim',
  open_water_swimming: 'open_water_swim',
  walking: 'walk',
  hiking: 'hike',
  hiking_rucking: 'hike',
  rucking: 'hike',
  rowing: 'row',
  indoor_rowing: 'row',
  weightlifting: 'strength',
  powerlifting: 'strength',
  bodybuilding: 'strength',
  strength_training: 'strength',
  yoga: 'yoga',
  pilates: 'pilates',
  barre: 'pilates',
  hiit: 'hiit',
  high_intensity_interval_training: 'hiit',
  functional_fitness: 'hiit',
  box_fitness: 'hiit',
  cross_training: 'hiit',
  crossfit: 'hiit',
  obstacle_course_racing: 'hiit',
  skiing: 'ski',
  cross_country_skiing: 'ski',
  downhill_skiing: 'ski',
  snowboarding: 'ski',
  kayaking: 'paddle',
  paddleboarding: 'paddle',
  paddle_tennis: 'paddle',
  canoeing: 'paddle',
  surfing: 'paddle',
  baseball: 'team_sport',
  basketball: 'team_sport',
  field_hockey: 'team_sport',
  football: 'team_sport',
  soccer: 'team_sport',
  ice_hockey: 'team_sport',
  lacrosse: 'team_sport',
  rugby: 'team_sport',
  softball: 'team_sport',
  squash: 'team_sport',
  tennis: 'team_sport',
  volleyball: 'team_sport',
  water_polo: 'team_sport',
  cricket: 'team_sport',
  pickleball: 'team_sport',
  gaelic_football: 'team_sport',
};

function normalizeSportName(name: string): string {
  return name
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
}

/** Maps a WHOOP `sport_name` to a core Sport, falling back to `other`. */
export function mapWhoopSport(sportName: string): Sport {
  return WHOOP_SPORT_MAP[normalizeSportName(sportName)] ?? 'other';
}

function toUtcIso(value: string): string {
  return new Date(value).toISOString();
}

function metricSample(
  userId: string,
  sourceRecordId: string,
  type: MetricType,
  value: number,
  startTime: string,
  endTime: string,
): MetricSample {
  return parseProviderPayload(
    MetricSampleSchema,
    {
      id: deterministicUuidV7(sourceRecordId),
      userId,
      source: 'whoop',
      sourceRecordId,
      type,
      value,
      startTime,
      endTime,
    },
    `WHOOP metric ${sourceRecordId}`,
    'whoop',
  );
}

/**
 * Cycles become strain, average heart rate and step samples. The cycle
 * `kilojoule` field covers the whole cycle including resting energy, and core
 * has no total-energy metric type, so it is not misreported as active energy.
 */
export function mapWhoopCycle(item: WhoopCycle, userId: string): MetricSample[] {
  if (item.score === undefined || item.score === null) return [];
  const startTime = toUtcIso(item.start);
  const endTime = item.end === undefined || item.end === null ? startTime : toUtcIso(item.end);
  const base = `whoop:cycle:${String(item.id)}`;
  const samples: MetricSample[] = [
    metricSample(userId, `${base}:strain`, 'strain_score', item.score.strain, startTime, endTime),
    metricSample(
      userId,
      `${base}:average_hr`,
      'heart_rate_bpm',
      item.score.average_heart_rate,
      startTime,
      endTime,
    ),
  ];
  if (typeof item.step_count === 'number') {
    samples.push(
      metricSample(userId, `${base}:steps`, 'steps', item.step_count, startTime, endTime),
    );
  }
  return samples;
}

export interface SleepWindow {
  startTime: string;
  endTime: string;
}

/**
 * Recovery maps score, HRV, resting heart rate and SpO2. WHOOP reports skin
 * temperature as an absolute Celsius value (for example 33.7), while the core
 * `skin_temp_delta_c` metric is a deviation from baseline, so absolute skin
 * temperature is not written into a delta field.
 */
export function mapWhoopRecovery(
  item: WhoopRecovery,
  userId: string,
  sleepWindow?: SleepWindow,
): MetricSample[] {
  if (item.score === undefined || item.score === null) return [];
  const fallbackTime = toUtcIso(item.created_at);
  const startTime = sleepWindow?.startTime ?? fallbackTime;
  const endTime = sleepWindow?.endTime ?? fallbackTime;
  const base = `whoop:recovery:${String(item.cycle_id)}`;
  const samples: MetricSample[] = [
    metricSample(
      userId,
      `${base}:recovery_score`,
      'recovery_score',
      item.score.recovery_score,
      startTime,
      endTime,
    ),
    metricSample(
      userId,
      `${base}:hrv_rmssd`,
      'hrv_rmssd_ms',
      item.score.hrv_rmssd_milli,
      startTime,
      endTime,
    ),
    metricSample(
      userId,
      `${base}:resting_hr`,
      'resting_hr',
      item.score.resting_heart_rate,
      startTime,
      endTime,
    ),
  ];
  if (typeof item.score.spo2_percentage === 'number') {
    samples.push(
      metricSample(
        userId,
        `${base}:spo2`,
        'spo2_pct',
        item.score.spo2_percentage,
        startTime,
        endTime,
      ),
    );
  }
  return samples;
}

export interface MappedWhoopSleep {
  sleepSession: SleepSession;
  samples: MetricSample[];
}

function millisToSeconds(value: number): number {
  return value / 1000;
}

export function mapWhoopSleep(item: WhoopSleep, userId: string): MappedWhoopSleep {
  const startTime = toUtcIso(item.start);
  const endTime = toUtcIso(item.end);
  const sourceRecordId = `whoop:sleep:${item.id}`;
  const score = item.score ?? undefined;
  const candidate: Record<string, unknown> = {
    id: deterministicUuidV7(sourceRecordId),
    userId,
    source: 'whoop',
    sourceRecordId,
    startTime,
    endTime,
  };
  if (score !== undefined) {
    const stages = score.stage_summary;
    candidate.stagesS = {
      awake: millisToSeconds(stages.total_awake_time_milli),
      light: millisToSeconds(stages.total_light_sleep_time_milli),
      deep: millisToSeconds(stages.total_slow_wave_sleep_time_milli),
      rem: millisToSeconds(stages.total_rem_sleep_time_milli),
    };
    if (typeof score.sleep_efficiency_percentage === 'number') {
      candidate.efficiencyPct = score.sleep_efficiency_percentage;
    }
  }
  const sleepSession = parseProviderPayload(
    SleepSessionSchema,
    candidate,
    `WHOOP sleep ${item.id}`,
    'whoop',
  );
  const samples: MetricSample[] = [];
  if (score !== undefined) {
    if (typeof score.sleep_performance_percentage === 'number') {
      samples.push(
        metricSample(
          userId,
          `${sourceRecordId}:sleep_score`,
          'sleep_score',
          score.sleep_performance_percentage,
          startTime,
          endTime,
        ),
      );
    }
    if (typeof score.respiratory_rate === 'number') {
      samples.push(
        metricSample(
          userId,
          `${sourceRecordId}:respiratory_rate`,
          'respiratory_rate',
          score.respiratory_rate,
          startTime,
          endTime,
        ),
      );
    }
  }
  return { sleepSession, samples };
}

function hrZonesFromDurations(
  zones: NonNullable<WhoopWorkout['score']>['zone_durations'],
): number[] | undefined {
  if (zones === undefined || zones === null) return undefined;
  const values = [
    zones.zone_one_milli,
    zones.zone_two_milli,
    zones.zone_three_milli,
    zones.zone_four_milli,
    zones.zone_five_milli,
  ];
  if (values.some((value) => typeof value !== 'number')) return undefined;
  return values.map((value) => millisToSeconds(value ?? 0));
}

export function mapWhoopWorkout(item: WhoopWorkout, userId: string): Workout {
  const startTime = toUtcIso(item.start);
  const endTime = toUtcIso(item.end);
  const sourceRecordId = `whoop:workout:${item.id}`;
  const candidate: Record<string, unknown> = {
    id: deterministicUuidV7(sourceRecordId),
    userId,
    source: 'whoop',
    sourceRecordId,
    originApp: 'WHOOP',
    sport: mapWhoopSport(item.sport_name),
    startTime,
    endTime,
    durationS: (Date.parse(endTime) - Date.parse(startTime)) / 1000,
  };
  const score = item.score ?? undefined;
  if (score !== undefined) {
    candidate.avgHr = score.average_heart_rate;
    candidate.maxHr = score.max_heart_rate;
    candidate.energyKJ = score.kilojoule;
    candidate.load = score.strain;
    if (typeof score.distance_meter === 'number') candidate.distanceM = score.distance_meter;
    if (typeof score.altitude_gain_meter === 'number' && score.altitude_gain_meter >= 0) {
      candidate.elevationGainM = score.altitude_gain_meter;
    }
    const zones = hrZonesFromDurations(score.zone_durations);
    if (zones !== undefined) candidate.hrZoneSeconds = zones;
  }
  return parseProviderPayload(WorkoutSchema, candidate, `WHOOP workout ${item.id}`, 'whoop');
}
