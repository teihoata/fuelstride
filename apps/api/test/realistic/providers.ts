/**
 * The two ways the invented person's data arrives: Garmin Connect Personal API responses, for the
 * real adapter and sync job, and Apple Health batches shaped like the iPhone app's, for
 * `POST /v1/ingest/batch`.
 */
import type { FetchLike } from '@fuelstride/connectors';
import type { MetricSample, MetricType, SleepSession, Sport, Workout } from '@fuelstride/core';

import { localInstant, sessionsVisible, type Person, type Session } from './person.js';

/** A stable id for the nth record of a kind: the same person always sends the same ids. */
function appleId(kind: number, n: number): string {
  return `01936c8e-1c2a-7000-${String(9000 + kind)}-${String(n).padStart(12, '0')}`;
}

const GARMIN_TYPES: Record<Session['kind'], string> = {
  run: 'running',
  long_run: 'running',
  tempo: 'running',
  strength: 'strength_training',
  ride: 'cycling',
  walk: 'walking',
};

const SPORT_OF: Record<Session['kind'], Sport> = {
  run: 'run',
  long_run: 'run',
  tempo: 'run',
  strength: 'strength',
  ride: 'ride',
  walk: 'walk',
};

function gmt(instant: string): string {
  return instant.slice(0, 19).replace('T', ' ');
}

function activity(item: Session): unknown {
  return {
    activityId: item.id,
    activityName: item.kind === 'strength' ? 'Strength' : 'Auckland',
    startTimeGMT: gmt(item.start),
    activityType: { typeKey: GARMIN_TYPES[item.kind] },
    distance: item.distanceM,
    duration: item.durationS,
    elapsedDuration: item.elapsedS,
    movingDuration: item.durationS,
    elevationGain: item.elevationGainM,
    calories: item.activeKcal + Math.round(item.durationS / 60),
    bmrCalories: Math.round(item.durationS / 60),
    averageHR: item.avgHr,
    maxHR: item.maxHr,
    hrTimeInZone_1: item.zones?.[0],
    hrTimeInZone_2: item.zones?.[1],
    hrTimeInZone_3: item.zones?.[2],
    hrTimeInZone_4: item.zones?.[3],
    hrTimeInZone_5: item.zones?.[4],
  };
}

export interface FakeGarmin {
  fetch: FetchLike;
  paths: string[];
}

/** Answers the adapter's requests from the person, as the watch had uploaded it by `asOf()`. */
export function fakeGarmin(person: Person, clock: () => Date, asOf: () => string): FakeGarmin {
  const garmin: FakeGarmin = {
    paths: [],
    fetch: (input) => {
      const url = new URL(input instanceof Request ? input.url : input.toString());
      garmin.paths.push(url.pathname);
      if (url.pathname.endsWith('/token')) {
        const exp = Math.floor(clock().getTime() / 1000) + 86_400;
        const claims = Buffer.from(JSON.stringify({ exp })).toString('base64url');
        return Promise.resolve(new Response(`header.${claims}.signature`));
      }
      const today = asOf();
      const [pathFrom, pathTo] = url.pathname.split('/').slice(-2);
      const isDate = (value: string | undefined) => /^\d{4}-\d{2}-\d{2}$/.test(value ?? '');
      const from = url.searchParams.get('startDate') ?? (isDate(pathFrom) ? pathFrom : '');
      const to = url.searchParams.get('endDate') ?? (isDate(pathTo) ? pathTo : '');
      const inRange = (date: string) => date >= (from ?? '') && date <= (to ?? '') && date <= today;
      const days = person.days.filter((day) => inRange(day.date));
      const worn = days.flatMap((day) =>
        day.wellness === undefined ? [] : [{ date: day.date, ...day.wellness }],
      );

      if (url.pathname.includes('activitylist')) {
        const start = Number(url.searchParams.get('start') ?? 0);
        const limit = Number(url.searchParams.get('limit') ?? 20);
        const listed = sessionsVisible(person, today)
          .filter((item) => inRange(item.date))
          .reverse();
        return Promise.resolve(Response.json(listed.slice(start, start + limit).map(activity)));
      }
      if (url.pathname.includes('dailysummaries')) {
        return Promise.resolve(
          Response.json({
            data: worn.map((day) => ({
              calendarDate: day.date,
              includesWellnessData: true,
              movement: { steps: { value: day.steps } },
              calories: { burnedActive: day.activeKcal, burnedResting: day.restingKcal },
              heartRate: { restingValue: day.restingHr },
            })),
          }),
        );
      }
      if (url.pathname.includes('dailySleep')) {
        return Promise.resolve(
          Response.json(
            worn.map((day) => ({
              calendarDate: day.date,
              sleepStartTimestampGMT: Date.parse(day.sleep.start),
              sleepEndTimestampGMT: Date.parse(day.sleep.end),
              deepSleepSeconds: day.sleep.deep,
              lightSleepSeconds: day.sleep.light,
              remSleepSeconds: day.sleep.rem,
              awakeSleepSeconds: day.sleep.awake,
              sleepScores: { overall: { value: day.sleepScore } },
            })),
          ),
        );
      }
      if (url.pathname.includes('hrv-service')) {
        return Promise.resolve(
          Response.json({
            hrvSummaries: worn.map((day) => ({ calendarDate: day.date, lastNightAvg: day.hrvMs })),
          }),
        );
      }
      if (url.pathname.includes('weight-service')) {
        return Promise.resolve(
          Response.json({
            dailyWeightSummaries: days.flatMap((day) =>
              day.weightKg === undefined
                ? []
                : [
                    {
                      summaryDate: day.date,
                      allWeightMetrics: [
                        {
                          calendarDate: day.date,
                          timestampGMT: Date.parse(localInstant(day.date, 6)),
                          weight: day.weightKg * 1000,
                        },
                      ],
                    },
                  ],
            ),
          }),
        );
      }
      return Promise.resolve(Response.json([]));
    },
  };
  return garmin;
}

export interface AppleBatch {
  workouts?: Workout[];
  samples?: MetricSample[];
  sleep?: SleepSession[];
}

export interface AppleOptions {
  /** Include the workouts Garmin Connect writes to Apple Health, or only Apple's own records. */
  garminWorkouts: boolean;
}

/**
 * What the iPhone sends for this person: workouts, hourly step and energy totals, resting heart
 * rate, SDNN, weight and sleep, in batches of at most 500 records.
 */
export function appleBatches(person: Person, userId: string, options: AppleOptions): AppleBatch[] {
  const workouts: Workout[] = [];
  const samples: MetricSample[] = [];
  const sleep: SleepSession[] = [];
  const sample = (
    sourceRecordId: string,
    type: MetricType,
    value: number,
    startTime: string,
    endTime: string,
  ) => {
    samples.push({
      id: appleId(1, samples.length),
      userId,
      source: 'apple_health',
      sourceRecordId,
      type,
      value,
      startTime,
      endTime,
    });
  };

  if (options.garminWorkouts) {
    for (const item of sessionsVisible(person, person.today)) {
      const sourceRecordId = `HK-WORKOUT-${String(item.id)}`;
      workouts.push({
        id: appleId(2, item.id),
        userId,
        source: 'apple_health',
        sourceRecordId,
        originApp: 'Garmin Connect',
        sport: SPORT_OF[item.kind],
        startTime: item.start,
        endTime: new Date(Date.parse(item.start) + item.elapsedS * 1000).toISOString(),
        durationS: item.durationS,
        ...(item.distanceM > 0 ? { distanceM: item.distanceM } : {}),
        energyKJ: Math.round(item.activeKcal * 4.184),
        ...(item.avgHr === undefined ? {} : { avgHr: item.avgHr }),
        ...(item.maxHr === undefined ? {} : { maxHr: item.maxHr }),
      });
    }
  }

  for (const day of person.days) {
    const wellness = day.wellness;
    if (wellness !== undefined) {
      // Twelve waking hours of totals, as the app sends them: one a clock hour.
      for (let hour = 8; hour < 20; hour += 1) {
        const start = localInstant(day.date, hour);
        const end = localInstant(day.date, hour + 1);
        const hourKey = String(Date.parse(start) / 1000);
        sample(`hour-steps-${hourKey}`, 'steps', Math.floor(wellness.steps / 12), start, end);
        sample(
          `hour-active_energy_kj-${hourKey}`,
          'active_energy_kj',
          (wellness.activeKcal * 4.184) / 12,
          start,
          end,
        );
      }
      const morning = localInstant(day.date, 6);
      sample(`rhr-${day.date}`, 'resting_hr', wellness.restingHr, morning, morning);
      sample(`sdnn-${day.date}`, 'hrv_sdnn_ms', wellness.hrvMs + 8, morning, morning);
      const id = `HK-SLEEP-${day.date}`;
      sleep.push({
        id: appleId(3, sleep.length),
        userId,
        source: 'apple_health',
        sourceRecordId: id,
        startTime: wellness.sleep.start,
        endTime: wellness.sleep.end,
        stagesS: {
          awake: wellness.sleep.awake,
          light: wellness.sleep.light,
          deep: wellness.sleep.deep,
          rem: wellness.sleep.rem,
        },
      });
    }
    if (day.weightKg !== undefined) {
      const at = localInstant(day.date, 6);
      sample(`weight-${day.date}`, 'weight_kg', day.weightKg, at, at);
    }
  }

  const batches: AppleBatch[] = [];
  for (let from = 0; from < workouts.length; from += 500) {
    batches.push({ workouts: workouts.slice(from, from + 500) });
  }
  for (let from = 0; from < samples.length; from += 500) {
    batches.push({ samples: samples.slice(from, from + 500) });
  }
  for (let from = 0; from < sleep.length; from += 500) {
    batches.push({ sleep: sleep.slice(from, from + 500) });
  }
  return batches;
}
