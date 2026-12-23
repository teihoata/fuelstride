/**
 * A deterministic, invented runner: about 180 days of training and health data ending on a given
 * day, with the untidiness of a real account (rest days, a gap with the watch off, a sick week,
 * late uploads, a daylight-saving change in range, missing fields). The same numbers are then
 * served as Garmin responses (`garmin.ts`) and as Apple Health ingest batches (`apple.ts`).
 */
import { addDays, startOfLocalDateInTimeZone, weekdayMondayZero } from '@fuelstride/core';

export const PERSON_TIME_ZONE = 'Pacific/Auckland';
export const PERSON_DAYS = 180;
export const PERSON_EMAIL = 'mere.parata@example.test';

export const PERSON_PROFILE = {
  displayName: 'Mere Parata',
  birthYear: 1989,
  sex: 'female',
  heightCm: 168,
  weightKg: 63,
  timeZone: PERSON_TIME_ZONE,
  householdSize: 1,
  dietary: {
    pattern: 'omnivore',
    allergens: ['peanuts'],
    dislikes: ['mushroom'],
    cookingSkill: 'confident',
    maxWeeknightMinutes: 30,
  },
} as const;

export type SessionKind = 'run' | 'long_run' | 'tempo' | 'strength' | 'ride' | 'walk';

export interface Session {
  /** Stable number: the Garmin activity id. */
  id: number;
  date: string;
  kind: SessionKind;
  start: string;
  durationS: number;
  /** Seconds including pauses. */
  elapsedS: number;
  /** 0 for strength, as Garmin reports it. */
  distanceM: number;
  elevationGainM: number;
  /** Active kilocalories. */
  activeKcal: number;
  avgHr: number | undefined;
  maxHr: number | undefined;
  zones: number[] | undefined;
  /** The day it first appears at the provider: later than `date` for a late upload. */
  uploaded: string;
}

export interface Day {
  date: string;
  /** Undefined on a day the watch was not worn. */
  wellness:
    | {
        steps: number;
        activeKcal: number;
        restingKcal: number;
        restingHr: number;
        hrvMs: number;
        sleep: {
          start: string;
          end: string;
          deep: number;
          light: number;
          rem: number;
          awake: number;
        };
        sleepScore: number;
      }
    | undefined;
  weightKg: number | undefined;
  sick: boolean;
  sessions: Session[];
}

export interface Person {
  today: string;
  /** Oldest first, ending today. */
  days: Day[];
}

export interface PersonOptions {
  /** The local date the history ends on. */
  today: string;
  /** How many days of history; 0 is a new person with none. */
  days?: number;
  seed?: number;
}

function mulberry32(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4_294_967_296;
  };
}

/** A local wall-clock time on a date in the person's zone, daylight saving included. */
export function localInstant(date: string, hours: number): string {
  const midnight = Date.parse(startOfLocalDateInTimeZone(date, PERSON_TIME_ZONE));
  return new Date(midnight + Math.round(hours * 3600) * 1000).toISOString();
}

// Monday first. Six sessions a week, with a double on Thursday and Sunday off.
const WEEK: readonly (readonly SessionKind[])[] = [
  ['run'],
  ['tempo'],
  ['strength'],
  ['run', 'walk'],
  ['ride'],
  ['long_run'],
  [],
];

const RESTING_HR = 48;
const MAX_HR = 186;

/** Days before today that shape the story. */
export const STORY = {
  sickFrom: 52,
  sickTo: 46,
  watchOffFrom: 101,
  watchOffTo: 97,
  lateUploadDays: 3,
} as const;

function between(random: () => number, low: number, high: number): number {
  return low + (high - low) * random();
}

function zonesFor(durationS: number, avgHr: number): number[] {
  const reserve = (avgHr - RESTING_HR) / (MAX_HR - RESTING_HR);
  const centre = Math.min(4, Math.max(0, Math.floor((reserve - 0.5) * 10)));
  const zones = [0, 0, 0, 0, 0];
  const main = Math.round(durationS * 0.7);
  zones[centre] = main;
  const beside = centre === 0 ? 1 : centre - 1;
  zones[beside] = (zones[beside] ?? 0) + (durationS - main);
  return zones;
}

function session(
  random: () => number,
  id: number,
  date: string,
  kind: SessionKind,
  build: number,
): Session {
  let hour = 6.25;
  let distanceM = 0;
  let durationS: number;
  let avgHr: number;
  let elevationGainM = 0;
  switch (kind) {
    case 'run':
      distanceM = Math.round(between(random, 6_000, 10_000) * build);
      durationS = Math.round((distanceM / 1000) * between(random, 330, 360));
      avgHr = Math.round(between(random, 138, 148));
      elevationGainM = Math.round(between(random, 30, 120));
      break;
    case 'tempo':
      distanceM = Math.round(between(random, 8_000, 11_000) * build);
      durationS = Math.round((distanceM / 1000) * between(random, 295, 315));
      avgHr = Math.round(between(random, 158, 166));
      elevationGainM = Math.round(between(random, 20, 80));
      break;
    case 'long_run':
      hour = 8;
      distanceM = Math.round(Math.min(25_000, between(random, 15_000, 21_000) * build));
      durationS = Math.round((distanceM / 1000) * between(random, 345, 375));
      avgHr = Math.round(between(random, 142, 150));
      elevationGainM = Math.round(between(random, 120, 320));
      break;
    case 'strength':
      hour = 17.5;
      durationS = Math.round(between(random, 2_400, 3_300));
      avgHr = Math.round(between(random, 102, 118));
      break;
    case 'ride':
      hour = 17.75;
      distanceM = Math.round(between(random, 20_000, 40_000));
      durationS = Math.round(distanceM / between(random, 7, 8));
      avgHr = Math.round(between(random, 125, 138));
      elevationGainM = Math.round(between(random, 100, 400));
      break;
    case 'walk':
      hour = 12.25;
      distanceM = Math.round(between(random, 2_000, 4_500));
      durationS = Math.round(distanceM / between(random, 1.3, 1.5));
      avgHr = Math.round(between(random, 88, 100));
      break;
  }
  // A walk is recorded without a strap now and then, and a run's strap sometimes fails.
  const noHeartRate = kind === 'walk' ? random() < 0.4 : random() < 0.05;
  const kcalPerMinute = kind === 'walk' ? 4 : kind === 'strength' ? 5 : (avgHr - 60) / 8;
  const start = localInstant(date, hour + between(random, -0.2, 0.2));
  return {
    id,
    date,
    kind,
    start,
    durationS,
    elapsedS: durationS + Math.round(between(random, 0, 0.04) * durationS),
    distanceM,
    elevationGainM,
    activeKcal: Math.round((durationS / 60) * kcalPerMinute),
    avgHr: noHeartRate ? undefined : avgHr,
    maxHr: noHeartRate ? undefined : Math.min(MAX_HR, avgHr + Math.round(between(random, 12, 24))),
    zones: noHeartRate ? undefined : zonesFor(durationS, avgHr),
    uploaded: date,
  };
}

export function buildPerson(options: PersonOptions): Person {
  const total = options.days ?? PERSON_DAYS;
  const random = mulberry32(options.seed ?? 20261223);
  const days: Day[] = [];
  let nextId = 9_000_000;
  for (let ago = total - 1; ago >= 0; ago -= 1) {
    const date = addDays(options.today, -ago);
    const sick = ago <= STORY.sickFrom && ago >= STORY.sickTo;
    const watchOff = ago <= STORY.watchOffFrom && ago >= STORY.watchOffTo;
    const weekday = weekdayMondayZero(date);
    // A slow build over the half year, with every fourth week lighter.
    const week = Math.floor((total - 1 - ago) / 7);
    const build = (0.85 + (0.25 * (total - ago)) / total) * (week % 4 === 3 ? 0.8 : 1);
    const kinds = sick || watchOff ? [] : (WEEK[weekday] ?? []);
    const sessions = kinds.map((kind) => {
      nextId += 1;
      const made = session(random, nextId, date, kind, build);
      // Today's later sessions have not happened yet.
      return made;
    });
    // The watch was not synced for a few days last week-end: these arrive later.
    if (ago === 9 || ago === 10) {
      for (const late of sessions) late.uploaded = addDays(date, STORY.lateUploadDays);
    }

    const hardYesterday = weekday === 2 || weekday === 6;
    const restingHr = Math.round(
      RESTING_HR + between(random, -1.5, 1.5) + (hardYesterday ? 2 : 0) + (sick ? 9 : 0),
    );
    const hrvMs = Math.round(
      62 + between(random, -5, 5) - (hardYesterday ? 6 : 0) - (sick ? 20 : 0),
    );
    const inBedHours = between(random, 7, 8.8) + (sick ? 1 : 0);
    const wakeHour = 5.9 + between(random, -0.2, 0.6);
    const end = localInstant(date, wakeHour);
    const start = new Date(Date.parse(end) - Math.round(inBedHours * 3600) * 1000).toISOString();
    const inBedS = Math.round(inBedHours * 3600);
    const awake = Math.round(inBedS * between(random, 0.04, 0.1));
    const deep = Math.round((inBedS - awake) * between(random, 0.15, 0.22));
    const rem = Math.round((inBedS - awake) * between(random, 0.18, 0.25));
    const trainingKcal = sessions.reduce((sum, item) => sum + item.activeKcal, 0);
    const steps = Math.round(
      between(random, 5_000, 8_000) * (sick ? 0.4 : 1) +
        sessions
          .filter((item) => item.kind !== 'ride' && item.kind !== 'strength')
          .reduce((sum, item) => sum + item.distanceM * 1.15, 0),
    );
    const wellness = watchOff
      ? undefined
      : {
          steps,
          activeKcal: Math.round(between(random, 250, 450) * (sick ? 0.4 : 1) + trainingKcal),
          restingKcal: 1_400,
          restingHr,
          hrvMs,
          sleep: { start, end, deep, rem, light: inBedS - awake - deep - rem, awake },
          sleepScore: Math.round(between(random, 68, 90) - (sick ? 20 : 0)),
        };
    days.push({
      date,
      wellness,
      weightKg: ago % 3 === 0 ? Math.round((63 + between(random, -0.6, 0.6)) * 10) / 10 : undefined,
      sick,
      sessions,
    });
  }
  return { today: options.today, days };
}

/** The sessions the provider lists on `asOf`: nothing from the future and nothing not yet uploaded. */
export function sessionsVisible(person: Person, asOf: string): Session[] {
  return person.days.flatMap((day) =>
    day.sessions.filter((item) => item.uploaded <= asOf && item.date <= asOf),
  );
}
