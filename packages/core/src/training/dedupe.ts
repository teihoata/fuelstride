import type { SourceId, Sport, Workout } from '../schemas/health.js';
import { hasComparableLoad } from './load.js';

/**
 * Cross-source workout deduplication, following docs/ARCHITECTURE.md §3.2.
 *
 * `(userId, source, sourceRecordId)` is unique. The same workout recorded by
 * two sources is merged when it has the same user, the same sport family, start
 * times within 120 seconds and durations within 10% (relative to the longer
 * duration).
 *
 * Sport families:
 *   run + trail_run, ride + virtual_ride, swim + open_water_swim,
 *   walk + hike, yoga + pilates; every other sport is its own family.
 *
 * When fields conflict, the highest-priority source wins, and lower-priority
 * records only fill fields the winner left empty:
 *   0. device-native cloud: garmin, oura, whoop, polar, withings, google_health
 *   1. file import
 *   2. health store: apple_health, health_connect
 *   3. manual
 *   4. strava
 *
 * `manual` is not named in §3.2; it sits between the health stores and Strava
 * so the documented order of the named tiers is preserved.
 *
 * A record joins a group when it matches any member of that group, so a chain
 * of drift across three or more sources remains one session. The highest-
 * priority member is used for conflicting fields. Output order is start time,
 * then source priority, then id.
 */

export type SportFamily =
  | 'run'
  | 'ride'
  | 'swim'
  | 'walk'
  | 'row'
  | 'strength'
  | 'mobility'
  | 'hiit'
  | 'ski'
  | 'paddle'
  | 'team_sport'
  | 'other';

const SPORT_FAMILIES: Record<Sport, SportFamily> = {
  run: 'run',
  trail_run: 'run',
  ride: 'ride',
  virtual_ride: 'ride',
  swim: 'swim',
  open_water_swim: 'swim',
  walk: 'walk',
  hike: 'walk',
  row: 'row',
  strength: 'strength',
  yoga: 'mobility',
  pilates: 'mobility',
  hiit: 'hiit',
  ski: 'ski',
  paddle: 'paddle',
  team_sport: 'team_sport',
  other: 'other',
};

/** Priority tier of a source for conflicting workout fields (lower wins). */
export const SOURCE_PRIORITY: Record<SourceId, number> = {
  garmin: 0,
  oura: 0,
  whoop: 0,
  polar: 0,
  withings: 0,
  google_health: 0,
  file_import: 1,
  apple_health: 2,
  health_connect: 2,
  manual: 3,
  strava: 4,
};

/** Maximum start-time difference for two records to describe the same session. */
export const DUPLICATE_START_TOLERANCE_S = 120;

/** Maximum relative duration difference for two records to be duplicates. */
export const DUPLICATE_DURATION_TOLERANCE = 0.1;

export function sportFamily(sport: Sport): SportFamily {
  return SPORT_FAMILIES[sport];
}

/**
 * Whether two workout records describe the same session under the §3.2 rule.
 */
export function areDuplicateWorkouts(a: Workout, b: Workout): boolean {
  if (a.userId !== b.userId) return false;
  if (a.source === b.source && a.sourceRecordId === b.sourceRecordId) return true;
  if (sportFamily(a.sport) !== sportFamily(b.sport)) return false;

  const startDifferenceS = Math.abs(Date.parse(a.startTime) - Date.parse(b.startTime)) / 1000;
  if (startDifferenceS > DUPLICATE_START_TOLERANCE_S) return false;

  const longer = Math.max(a.durationS, b.durationS);
  const durationDifference = Math.abs(a.durationS - b.durationS);
  return durationDifference <= DUPLICATE_DURATION_TOLERANCE * longer;
}

function compareForGrouping(a: Workout, b: Workout): number {
  const start = Date.parse(a.startTime) - Date.parse(b.startTime);
  if (start !== 0) return start;
  const priority = SOURCE_PRIORITY[a.source] - SOURCE_PRIORITY[b.source];
  if (priority !== 0) return priority;
  return a.id.localeCompare(b.id);
}

function compareByPriority(a: Workout, b: Workout): number {
  const priority = SOURCE_PRIORITY[a.source] - SOURCE_PRIORITY[b.source];
  if (priority !== 0) return priority;
  const start = Date.parse(a.startTime) - Date.parse(b.startTime);
  if (start !== 0) return start;
  return a.id.localeCompare(b.id);
}

function compareForOutput(a: Workout, b: Workout): number {
  const start = Date.parse(a.startTime) - Date.parse(b.startTime);
  if (start !== 0) return start;
  const priority = SOURCE_PRIORITY[a.source] - SOURCE_PRIORITY[b.source];
  if (priority !== 0) return priority;
  return a.id.localeCompare(b.id);
}

function mergeGroup(group: readonly Workout[]): Workout {
  const primary = group[0];
  if (!primary) {
    throw new RangeError('A workout group must not be empty');
  }
  const pick = <K extends keyof Workout>(key: K): Workout[K] | undefined => {
    for (const member of group) {
      if (member[key] !== undefined) return member[key];
    }
    return undefined;
  };

  return {
    ...primary,
    originApp: pick('originApp'),
    originDevice: pick('originDevice'),
    movingS: pick('movingS'),
    distanceM: pick('distanceM'),
    elevationGainM: pick('elevationGainM'),
    energyKJ: pick('energyKJ'),
    avgHr: pick('avgHr'),
    maxHr: pick('maxHr'),
    avgPowerW: pick('avgPowerW'),
    normPowerW: pick('normPowerW'),
    avgCadence: pick('avgCadence'),
    hrZoneSeconds: pick('hrZoneSeconds'),
    rpe: pick('rpe'),
    // WHOOP's strain is not a load (load.ts), so it must not travel onto another source's record.
    load: group.find(hasComparableLoad)?.load,
    notes: pick('notes'),
  };
}

/**
 * Merge duplicate workouts from different sources into one record per session.
 * Deterministic: output is sorted by start time, then source priority, then id.
 */
export function dedupeWorkouts(workouts: readonly Workout[]): Workout[] {
  const ordered = [...workouts].sort(compareForGrouping);
  const groups: Workout[][] = [];

  for (const workout of ordered) {
    let matched = false;
    for (const group of groups) {
      if (group.some((member) => areDuplicateWorkouts(member, workout))) {
        group.push(workout);
        matched = true;
        break;
      }
    }
    if (!matched) groups.push([workout]);
  }

  return groups
    .map((group) => mergeGroup([...group].sort(compareByPriority)))
    .sort(compareForOutput);
}
