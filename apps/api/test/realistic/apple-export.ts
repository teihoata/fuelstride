/**
 * Writes an invented Apple Health export (`export.xml`, about 100 MB) for the realistic person, to
 * import on the iPhone. Steps, energy and heart rate are recorded as often as a phone and watch
 * record them, which is where a real export gets its size.
 *
 *     npx tsx test/realistic/apple-export.ts <folder>
 *
 * Zip the `apple_health_export` folder it makes, as the Health app does.
 */
import { closeSync, mkdirSync, openSync, writeSync } from 'node:fs';
import { join } from 'node:path';
import { localDateInTimeZone, startOfLocalDateInTimeZone } from '@fuelstride/core';

import { buildPerson, PERSON_TIME_ZONE, type Session } from './person.js';

const ACTIVITY: Record<Session['kind'], string> = {
  run: 'Running',
  long_run: 'Running',
  tempo: 'Running',
  strength: 'TraditionalStrengthTraining',
  ride: 'Cycling',
  walk: 'Walking',
};

const offsets = new Map<number, number>();

/** New Zealand's hours ahead of UTC around an instant: 13 in daylight saving, else 12. */
function hoursAhead(ms: number): number {
  const day = Math.floor(ms / 86_400_000);
  let hours = offsets.get(day);
  if (hours === undefined) {
    const local = localDateInTimeZone(new Date(ms).toISOString(), PERSON_TIME_ZONE);
    const midnight = Date.parse(startOfLocalDateInTimeZone(local, PERSON_TIME_ZONE));
    hours = 24 - (new Date(midnight).getUTCHours() || 24);
    offsets.set(day, hours);
  }
  return hours;
}

/** `2026-12-24 06:15:00 +1300`, the way the Health app writes times. */
function stamp(ms: number): string {
  const hours = hoursAhead(ms);
  const local = new Date(ms + hours * 3_600_000).toISOString();
  return `${local.slice(0, 10)} ${local.slice(11, 19)} +${String(hours)}00`;
}

export function writeExport(folder: string, now = new Date()): string {
  const person = buildPerson({ today: localDateInTimeZone(now.toISOString(), PERSON_TIME_ZONE) });
  const directory = join(folder, 'apple_health_export');
  mkdirSync(directory, { recursive: true });
  const path = join(directory, 'export.xml');
  const file = openSync(path, 'w');
  let pending = '';
  const line = (text: string) => {
    pending += `${text}\n`;
    if (pending.length > 1_000_000) {
      writeSync(file, pending);
      pending = '';
    }
  };
  const record = (
    type: string,
    source: string,
    unit: string,
    start: number,
    end: number,
    value: string | number,
  ) => {
    if (end > now.getTime()) return;
    line(
      ` <Record type="${type}" sourceName="${source}" sourceVersion="18.2" unit="${unit}" ` +
        `creationDate="${stamp(end)}" startDate="${stamp(start)}" endDate="${stamp(end)}" ` +
        `value="${String(value)}"/>`,
    );
  };

  line('<?xml version="1.0" encoding="UTF-8"?>');
  line('<HealthData locale="en_NZ">');
  line(` <ExportDate value="${stamp(now.getTime())}"/>`);
  for (const day of person.days) {
    const wellness = day.wellness;
    if (wellness === undefined) continue;
    const midnight = Date.parse(startOfLocalDateInTimeZone(day.date, PERSON_TIME_ZONE));
    const at = (hours: number) => midnight + Math.round(hours * 3_600_000);
    // Steps and energy every ten waking minutes; the day's totals are the person's.
    const slices = 14 * 6;
    for (let slice = 0; slice < slices; slice += 1) {
      const start = at(7 + slice / 6);
      const share = (total: number) =>
        Math.floor((total * (slice + 1)) / slices) - Math.floor((total * slice) / slices);
      record(
        'HKQuantityTypeIdentifierStepCount',
        'Mere’s Watch',
        'count',
        start,
        start + 600_000,
        share(wellness.steps),
      );
      record(
        'HKQuantityTypeIdentifierActiveEnergyBurned',
        'Mere’s Watch',
        'kcal',
        start,
        start + 600_000,
        share(wellness.activeKcal),
      );
      record(
        'HKQuantityTypeIdentifierBasalEnergyBurned',
        'Mere’s Watch',
        'kcal',
        start,
        start + 600_000,
        share(wellness.restingKcal),
      );
    }
    // A heart rate every 45 seconds, day and night.
    for (let second = 0; second < 86_400; second += 45) {
      const start = midnight + second * 1000;
      const beat = wellness.restingHr + 6 + Math.round(12 * Math.abs(Math.sin(second / 900)));
      record(
        'HKQuantityTypeIdentifierHeartRate',
        'Mere’s Watch',
        'count/min',
        start,
        start,
        beat,
      );
    }
    record(
      'HKQuantityTypeIdentifierRestingHeartRate',
      'Mere’s Watch',
      'count/min',
      at(6),
      at(6),
      wellness.restingHr,
    );
    record(
      'HKQuantityTypeIdentifierHeartRateVariabilitySDNN',
      'Mere’s Watch',
      'ms',
      at(6),
      at(6),
      wellness.hrvMs + 8,
    );
    if (day.weightKg !== undefined) {
      record('HKQuantityTypeIdentifierBodyMass', 'Scales', 'kg', at(6), at(6), day.weightKg);
    }
    const sleep = wellness.sleep;
    let from = Date.parse(sleep.start);
    for (const [stage, seconds] of [
      ['AsleepCore', sleep.light],
      ['AsleepDeep', sleep.deep],
      ['AsleepREM', sleep.rem],
      ['Awake', sleep.awake],
    ] as const) {
      line(
        ` <Record type="HKCategoryTypeIdentifierSleepAnalysis" sourceName="Mere’s Watch" ` +
          `creationDate="${stamp(from)}" startDate="${stamp(from)}" ` +
          `endDate="${stamp(from + seconds * 1000)}" value="HKCategoryValueSleepAnalysis${stage}"/>`,
      );
      from += seconds * 1000;
    }
  }
  for (const session of person.days.flatMap((day) => day.sessions)) {
    const start = Date.parse(session.start);
    const end = start + session.elapsedS * 1000;
    if (end > now.getTime()) continue;
    line(
      ` <Workout workoutActivityType="HKWorkoutActivityType${ACTIVITY[session.kind]}" ` +
        `duration="${(session.durationS / 60).toFixed(2)}" durationUnit="min" ` +
        `sourceName="Mere’s Watch" creationDate="${stamp(end)}" startDate="${stamp(start)}" ` +
        `endDate="${stamp(end)}">`,
    );
    line(
      `  <WorkoutStatistics type="HKQuantityTypeIdentifierActiveEnergyBurned" ` +
        `sum="${String(session.activeKcal)}" unit="kcal"/>`,
    );
    if (session.distanceM > 0) {
      const kind = session.kind === 'ride' ? 'Cycling' : 'WalkingRunning';
      line(
        `  <WorkoutStatistics type="HKQuantityTypeIdentifierDistance${kind}" ` +
          `sum="${(session.distanceM / 1000).toFixed(3)}" unit="km"/>`,
      );
    }
    if (session.avgHr !== undefined) {
      line(
        `  <WorkoutStatistics type="HKQuantityTypeIdentifierHeartRate" ` +
          `average="${String(session.avgHr)}" maximum="${String(session.maxHr)}" unit="count/min"/>`,
      );
    }
    line(' </Workout>');
  }
  line('</HealthData>');
  writeSync(file, pending);
  closeSync(file);
  return path;
}

const folder = process.argv[2];
if (folder !== undefined) process.stdout.write(`${writeExport(folder)}\n`);
