import { describe, expect, it } from 'vitest';

import { DailySummarySchema, type MetricType } from '../src/schemas/health.js';
import { addDays, buildDailySummaries, trimp } from '../src/training/index.js';
import { accepts } from './helpers.js';
import { makeSample, makeSleep, makeWorkout, uuid } from './training-helpers.js';

describe('buildDailySummaries', () => {
  it('returns no summaries with no data and no range', () => {
    expect(
      buildDailySummaries({
        workouts: [],
        samples: [],
        sleep: [],
        timeZone: 'Pacific/Auckland',
      }),
    ).toEqual([]);
  });

  it('assigns workouts, samples and sleep to local days across a time-zone boundary', () => {
    const summaries = buildDailySummaries({
      workouts: [
        makeWorkout({
          id: uuid(101),
          sourceRecordId: 'late-19th',
          startTime: '2026-12-19T10:30:00Z', // 23:30 on 19/12 in Auckland
          endTime: '2026-12-19T11:00:00Z',
          durationS: 1800,
          rpe: 4,
        }),
        makeWorkout({
          id: uuid(102),
          sourceRecordId: 'early-20th',
          startTime: '2026-12-19T11:30:00Z', // 00:30 on 20/12 in Auckland
          endTime: '2026-12-19T12:00:00Z',
          durationS: 1800,
          rpe: 2,
        }),
      ],
      samples: [
        makeSample({
          id: uuid(201),
          sourceRecordId: 'steps-19',
          type: 'steps',
          value: 4000,
          startTime: '2026-12-19T10:30:00Z',
          endTime: '2026-12-19T10:45:00Z',
        }),
        makeSample({
          id: uuid(202),
          sourceRecordId: 'steps-20',
          type: 'steps',
          value: 5000,
          startTime: '2026-12-19T11:30:00Z',
          endTime: '2026-12-19T11:45:00Z',
        }),
      ],
      sleep: [
        makeSleep({
          id: uuid(301),
          sourceRecordId: 'sleep-1',
          startTime: '2026-12-19T10:00:00Z', // 23:00 on 19/12 local
          endTime: '2026-12-19T20:00:00Z', // 09:00 on 20/12 local
          stagesS: { awake: 1800, light: 18000, deep: 7200, rem: 7200 },
        }),
      ],
      timeZone: 'Pacific/Auckland',
    });

    expect(summaries.map((day) => day.date)).toEqual(['2026-12-19', '2026-12-20']);
    expect(summaries[0]).toMatchObject({ date: '2026-12-19', load: 120, steps: 4000 });
    expect(summaries[0]?.sleepS).toBeUndefined();
    expect(summaries[1]).toMatchObject({
      date: '2026-12-20',
      load: 60,
      steps: 5000,
      sleepS: 32_400,
    });
    for (const summary of summaries) accepts(DailySummarySchema, summary);
  });

  it('aggregates samples of every supported type with documented rules', () => {
    const day = '2026-12-20';
    const at = (hour: number, key: number, type: MetricType, value: number) =>
      makeSample({
        id: uuid(400 + key),
        sourceRecordId: `s-${String(key)}`,
        type,
        value,
        startTime: `${day}T${String(hour).padStart(2, '0')}:00:00Z`,
        endTime: `${day}T${String(hour + 1).padStart(2, '0')}:00:00Z`,
      });

    const summaries = buildDailySummaries({
      workouts: [],
      samples: [
        at(1, 1, 'steps', 100),
        at(2, 2, 'steps', 101),
        at(3, 3, 'active_energy_kj', 500),
        at(4, 4, 'active_energy_kj', 250.5),
        at(5, 5, 'resting_hr', 50),
        at(6, 6, 'resting_hr', 52),
        at(7, 7, 'hrv_rmssd_ms', 60),
        at(8, 8, 'hrv_rmssd_ms', 70),
        at(9, 9, 'hrv_sdnn_ms', 40),
        at(10, 10, 'weight_kg', 72.5),
        makeSample({
          id: uuid(420),
          sourceRecordId: 'weight-late',
          type: 'weight_kg',
          value: 71.8,
          startTime: `${day}T11:00:00Z`,
          endTime: `${day}T12:00:00Z`,
        }),
        at(13, 11, 'vo2max', 51),
        at(14, 12, 'steps', -5),
        at(15, 13, 'active_energy_kj', -1),
        at(16, 14, 'resting_hr', 0),
        at(17, 15, 'hrv_rmssd_ms', -1),
        at(18, 16, 'weight_kg', 0),
        at(19, 17, 'steps', Number.NaN),
      ],
      sleep: [],
      timeZone: 'UTC',
      from: day,
      to: day,
    });

    expect(summaries).toHaveLength(1);
    const summary = summaries[0];
    expect(summary).toMatchObject({
      date: day,
      load: 0,
      steps: 201,
      restingHr: 51,
      hrvMs: 65,
      weightKg: 71.8,
    });
    expect(summary?.activeEnergyKJ).toBeCloseTo(750.5, 10);
    expect(summary?.sleepS).toBeUndefined();
    accepts(DailySummarySchema, summary);
  });

  it('uses SDNN when RMSSD is absent and breaks weight ties by record id', () => {
    const day = '2026-12-20';
    const summaries = buildDailySummaries({
      workouts: [],
      samples: [
        makeSample({
          id: uuid(430),
          sourceRecordId: 'sdnn',
          type: 'hrv_sdnn_ms',
          value: 45,
          startTime: `${day}T07:00:00Z`,
          endTime: `${day}T08:00:00Z`,
        }),
        makeSample({
          id: uuid(431),
          sourceRecordId: 'k1',
          type: 'weight_kg',
          value: 70,
          startTime: `${day}T09:00:00Z`,
          endTime: `${day}T10:00:00Z`,
        }),
        makeSample({
          id: uuid(432),
          sourceRecordId: 'k2',
          type: 'weight_kg',
          value: 73,
          startTime: `${day}T09:00:00Z`,
          endTime: `${day}T10:00:00Z`,
        }),
      ],
      sleep: [],
      timeZone: 'UTC',
      from: day,
      to: day,
    });
    expect(summaries[0]?.hrvMs).toBe(45);
    expect(summaries[0]?.weightKg).toBe(73);
  });

  it('uses stages excluding awake, elapsed time without stages, and dedupes records', () => {
    const summaries = buildDailySummaries({
      workouts: [],
      samples: [
        makeSample({
          id: uuid(440),
          sourceRecordId: 'dup-steps',
          type: 'steps',
          value: 1000,
          startTime: '2026-12-20T01:00:00Z',
          endTime: '2026-12-20T02:00:00Z',
        }),
        makeSample({
          id: uuid(441),
          sourceRecordId: 'dup-steps',
          type: 'steps',
          value: 9999,
          startTime: '2026-12-20T01:00:00Z',
          endTime: '2026-12-20T02:00:00Z',
        }),
      ],
      sleep: [
        makeSleep({
          id: uuid(450),
          sourceRecordId: 'staged',
          startTime: '2026-12-19T22:00:00Z',
          endTime: '2026-12-20T06:00:00Z',
          stagesS: { awake: 600, light: 10_000, deep: 5000, rem: 5000 },
        }),
        makeSleep({
          id: uuid(451),
          sourceRecordId: 'staged',
          startTime: '2026-12-19T22:00:00Z',
          endTime: '2026-12-20T06:00:00Z',
          stagesS: { awake: 600, light: 10_000, deep: 5000, rem: 5000 },
        }),
        makeSleep({
          id: uuid(452),
          sourceRecordId: 'unstaged',
          startTime: '2026-12-20T07:00:00Z',
          endTime: '2026-12-20T08:00:00Z',
        }),
      ],
      timeZone: 'UTC',
      from: '2026-12-20',
      to: '2026-12-20',
    });
    expect(summaries[0]?.steps).toBe(1000);
    expect(summaries[0]?.sleepS).toBe(23_600);
  });

  it('dedupes workouts before summing load and uses the load context', () => {
    const start = '2026-12-20T06:00:00Z';
    const end = '2026-12-20T06:30:00Z';
    const garmin = makeWorkout({
      id: uuid(500),
      source: 'garmin',
      sourceRecordId: 'g1',
      startTime: start,
      endTime: end,
      durationS: 1800,
      rpe: 6,
    });
    const strava = makeWorkout({
      id: uuid(501),
      source: 'strava',
      sourceRecordId: 's1',
      startTime: start,
      endTime: end,
      durationS: 1800,
      rpe: 10,
    });
    const hrWorkout = makeWorkout({
      id: uuid(502),
      source: 'garmin',
      sourceRecordId: 'g2',
      startTime: '2026-12-20T08:00:00Z',
      endTime: '2026-12-20T09:00:00Z',
      durationS: 3600,
      avgHr: 150,
    });

    const summaries = buildDailySummaries({
      workouts: [strava, garmin, hrWorkout],
      samples: [],
      sleep: [],
      timeZone: 'UTC',
      loadContext: { maxHr: 190, restingHr: 50, sex: 'male' },
    });
    const expectedHr = trimp({
      durationS: 3600,
      avgHr: 150,
      maxHr: 190,
      restingHr: 50,
      sex: 'male',
    });
    expect(summaries).toHaveLength(1);
    expect(summaries[0]?.load).toBeCloseTo(180 + expectedHr, 10);
  });

  it('computes readiness per day and uses days before from as history', () => {
    const start = '2026-12-13';
    const workouts = Array.from({ length: 8 }, (_, index) =>
      makeWorkout({
        id: uuid(600 + index),
        sourceRecordId: `w-${String(index)}`,
        startTime: `${addDays(start, index)}T06:00:00Z`,
        endTime: `${addDays(start, index)}T07:00:00Z`,
        durationS: 3600,
        rpe: 5,
      }),
    );
    const all = buildDailySummaries({
      workouts,
      samples: [],
      sleep: [],
      timeZone: 'UTC',
    });
    expect(all).toHaveLength(8);
    expect(all.slice(0, 6).map((day) => day.readiness?.status)).toEqual(
      Array.from({ length: 6 }, () => 'insufficient_data'),
    );
    expect(all[6]?.readiness?.status).toBe('ok');
    expect(all[7]?.readiness?.status).toBe('ok');

    const sliced = buildDailySummaries({
      workouts,
      samples: [],
      sleep: [],
      timeZone: 'UTC',
      from: '2026-12-20',
      to: '2026-12-20',
    });
    expect(sliced.map((day) => day.date)).toEqual(['2026-12-20']);
    expect(sliced[0]?.readiness?.status).toBe('ok');
  });

  it('builds dense summaries over a no-data range and handles one-sided bounds', () => {
    const dense = buildDailySummaries({
      workouts: [],
      samples: [],
      sleep: [],
      timeZone: 'UTC',
      from: '2026-12-18',
      to: '2026-12-20',
    });
    expect(dense.map((day) => [day.date, day.load])).toEqual([
      ['2026-12-18', 0],
      ['2026-12-19', 0],
      ['2026-12-20', 0],
    ]);
    expect(dense[0]?.readiness).toEqual({ status: 'insufficient_data' });

    expect(
      buildDailySummaries({
        workouts: [],
        samples: [],
        sleep: [],
        timeZone: 'UTC',
        from: '2026-12-20',
      }).map((day) => day.date),
    ).toEqual(['2026-12-20']);
    expect(
      buildDailySummaries({
        workouts: [],
        samples: [],
        sleep: [],
        timeZone: 'UTC',
        to: '2026-12-20',
      }).map((day) => day.date),
    ).toEqual(['2026-12-20']);

    const dataDay = makeWorkout({
      id: uuid(700),
      sourceRecordId: 'only',
      startTime: '2026-12-15T06:00:00Z',
      endTime: '2026-12-15T07:00:00Z',
      durationS: 3600,
      rpe: 5,
    });
    expect(
      buildDailySummaries({
        workouts: [dataDay],
        samples: [],
        sleep: [],
        timeZone: 'UTC',
        from: '2026-12-17',
      }).map((day) => day.date),
    ).toEqual(['2026-12-17']);
    expect(
      buildDailySummaries({
        workouts: [dataDay],
        samples: [],
        sleep: [],
        timeZone: 'UTC',
        to: '2026-12-13',
      }).map((day) => day.date),
    ).toEqual(['2026-12-13']);
  });

  it('passes the sleep need through to readiness', () => {
    const summaries = buildDailySummaries({
      workouts: [],
      samples: [],
      sleep: [
        makeSleep({
          id: uuid(800),
          sourceRecordId: 'night',
          startTime: '2026-12-19T12:00:00Z',
          endTime: '2026-12-19T19:00:00Z', // 7 hours
        }),
      ],
      timeZone: 'UTC',
      sleepNeedS: 25_200,
    });
    expect(summaries[0]?.sleepS).toBe(25_200);
    expect(summaries[0]?.readiness).toEqual({ status: 'insufficient_data' });
  });

  it.each([
    { name: 'invalid startTime without stages', start: 'not-a-date', end: '2026-12-19T20:00:00Z' },
    { name: 'invalid endTime', start: '2026-12-19T12:00:00Z', end: 'not-a-date' },
    { name: 'end before start', start: '2026-12-19T20:00:00Z', end: '2026-12-19T12:00:00Z' },
  ])('rejects a sleep session with $name', ({ start, end }) => {
    expect(() =>
      buildDailySummaries({
        workouts: [],
        samples: [],
        sleep: [
          makeSleep({
            id: uuid(850),
            sourceRecordId: 'bad-sleep',
            startTime: start,
            endTime: end,
          }),
        ],
        timeZone: 'UTC',
      }),
    ).toThrow(RangeError);
  });

  it('validates the time zone and range', () => {
    expect(() =>
      buildDailySummaries({ workouts: [], samples: [], sleep: [], timeZone: 'Not/AZone' }),
    ).toThrow(RangeError);
    expect(() =>
      buildDailySummaries({
        workouts: [],
        samples: [],
        sleep: [],
        timeZone: 'UTC',
        from: '2026-13-01',
      }),
    ).toThrow(RangeError);
    expect(() =>
      buildDailySummaries({
        workouts: [],
        samples: [],
        sleep: [],
        timeZone: 'UTC',
        to: '2026-12-40',
      }),
    ).toThrow(RangeError);
    expect(() =>
      buildDailySummaries({
        workouts: [],
        samples: [],
        sleep: [],
        timeZone: 'UTC',
        from: '2026-12-21',
        to: '2026-12-20',
      }),
    ).toThrow(RangeError);
  });
});

describe('buildDailySummaries with two sources reporting the same day', () => {
  const day = { startTime: '2026-12-19T11:00:00Z', endTime: '2026-12-20T11:00:00Z' };
  const sample = (n: number, source: 'garmin' | 'apple_health', type: MetricType, value: number) =>
    makeSample({ id: uuid(n), source, sourceRecordId: `r-${String(n)}`, type, value, ...day });
  const night = (
    n: number,
    source: 'garmin' | 'apple_health',
    startTime: string,
    endTime: string,
  ) => makeSleep({ id: uuid(n), source, sourceRecordId: `s-${String(n)}`, startTime, endTime });
  const build = (input: Partial<Parameters<typeof buildDailySummaries>[0]>) =>
    buildDailySummaries({
      workouts: [],
      samples: [],
      sleep: [],
      timeZone: 'Pacific/Auckland',
      ...input,
    });

  it('takes the fullest source for steps and energy instead of adding them', () => {
    const [summary] = build({
      samples: [
        sample(1, 'garmin', 'steps', 9000),
        sample(2, 'apple_health', 'steps', 4000),
        sample(3, 'apple_health', 'steps', 6000),
        sample(4, 'garmin', 'active_energy_kj', 2000),
        sample(5, 'apple_health', 'active_energy_kj', 1500),
      ],
    });
    expect(summary).toMatchObject({ steps: 10_000, activeEnergyKJ: 2000 });
  });

  it('counts a night seen twice once, from the higher-priority source, and keeps naps', () => {
    const [summary] = build({
      sleep: [
        night(1, 'garmin', '2026-12-19T10:00:00Z', '2026-12-19T18:00:00Z'),
        // The same night copied into the phone's health store, in two pieces.
        night(2, 'apple_health', '2026-12-19T10:00:00Z', '2026-12-19T14:00:00Z'),
        night(3, 'apple_health', '2026-12-19T14:00:00Z', '2026-12-19T18:30:00Z'),
        night(4, 'apple_health', '2026-12-20T01:00:00Z', '2026-12-20T01:30:00Z'),
      ],
    });
    expect(summary).toMatchObject({ date: '2026-12-20', sleepS: 8 * 3600 + 1800 });
  });
});
