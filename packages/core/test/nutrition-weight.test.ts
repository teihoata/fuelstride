import { describe, expect, it } from 'vitest';

import { addDays, effectiveWeight, nutritionDayKind, type MetricSample } from '../src/index.js';

const TIME_ZONE = 'Pacific/Auckland';
/** 23/12/2026, 9 pm in Auckland. */
const NOW = new Date('2026-12-23T08:00:00.000Z');
const TODAY = '2026-12-23';

/** A morning weigh-in `daysAgo` days before today. */
function reading(daysAgo: number, kg: number, hour = 7): MetricSample {
  // Auckland is UTC+13 in December.
  const at = new Date(
    Date.parse(`${addDays(TODAY, -daysAgo)}T00:00:00.000Z`) + (hour - 13) * 3_600_000,
  ).toISOString();
  return {
    id: '00000000-0000-7000-8000-000000000001',
    userId: '00000000-0000-7000-8000-000000000002',
    source: 'apple_health',
    sourceRecordId: `${String(daysAgo)}-${String(hour)}-${String(kg)}`,
    type: 'weight_kg',
    value: kg,
    startTime: at,
    endTime: at,
  };
}

function weigh(samples: MetricSample[], profileWeightKg?: number) {
  return effectiveWeight({ samples, profileWeightKg, timeZone: TIME_ZONE, now: NOW });
}

describe('effectiveWeight', () => {
  it('has no weight with neither a reading nor a profile weight', () => {
    expect(weigh([])).toEqual({ basis: 'none' });
  });

  it('uses the profile weight when nothing is synced', () => {
    expect(weigh([], 70)).toEqual({ weightKg: 70, basis: 'profile' });
  });

  it('uses a recent synced weight over the profile', () => {
    expect(weigh([reading(2, 66)], 70)).toEqual({ weightKg: 66, basis: 'synced' });
  });

  it('takes the median of the last seven days with a reading', () => {
    const samples = [64, 65, 66, 65.4, 64.8, 65.2, 65, 90].map((kg, index) => reading(index, kg));
    expect(weigh(samples, 66)).toEqual({ weightKg: 65, basis: 'synced' });
  });

  it('counts a reading 30 days old and not one 31 days old', () => {
    expect(weigh([reading(30, 66)], 70)).toEqual({ weightKg: 66, basis: 'synced' });
    expect(weigh([reading(31, 66)], 70)).toEqual({ weightKg: 70, basis: 'profile' });
  });

  it('ignores one odd reading among normal ones', () => {
    const samples = [reading(0, 74), reading(1, 63.2), reading(2, 62.8), reading(3, 63)];
    expect(weigh(samples, 63)).toEqual({ weightKg: 63.1, basis: 'synced' });
  });

  it('does not believe a lone reading far from the profile weight', () => {
    expect(weigh([reading(1, 74)], 63)).toEqual({ weightKg: 63, basis: 'profile' });
  });

  it('refuses a wrong unit: pounds or grams', () => {
    const pounds = [reading(0, 139), reading(1, 138.8), reading(2, 139.2)];
    expect(weigh(pounds, 63)).toEqual({ weightKg: 63, basis: 'profile' });
    expect(weigh([reading(0, 63_000)])).toEqual({ basis: 'none' });
  });

  it('refuses another person on the scale', () => {
    const child = [reading(0, 24), reading(1, 63), reading(2, 24.2), reading(3, 63.2)];
    expect(weigh(child, 63)).toEqual({ weightKg: 63.1, basis: 'synced' });
  });

  it('takes the reading nearest the profile when two people weigh in on one day', () => {
    expect(weigh([reading(0, 75, 6), reading(0, 63.4, 7)], 63)).toEqual({
      weightKg: 63.4,
      basis: 'synced',
    });
  });

  it('follows a real change once several days agree', () => {
    const samples = [reading(0, 76), reading(3, 76.4), reading(6, 76.2)];
    expect(weigh(samples, 90)).toEqual({ weightKg: 76.2, basis: 'synced' });
  });

  it('uses synced readings when the profile has no weight', () => {
    expect(weigh([reading(1, 63)])).toEqual({ weightKg: 63, basis: 'synced' });
  });

  it('moves little from one day to the next with normal weight changes', () => {
    const days = Array.from({ length: 20 }, (_, ago) =>
      reading(ago + 1, ago % 2 === 0 ? 63.6 : 62.5),
    );
    const before = weigh(days, 63).weightKg ?? 0;
    const after = weigh([reading(0, 64), ...days], 63).weightKg ?? 0;
    expect(Math.abs(after - before)).toBeLessThanOrEqual(0.6);
  });

  it('ignores readings from the future and other measurements', () => {
    const other = { ...reading(0, 20), type: 'body_fat_pct' as const };
    expect(weigh([reading(-2, 66), other], 70)).toEqual({ weightKg: 70, basis: 'profile' });
  });
});

describe('nutritionDayKind', () => {
  it('calls a day with no training and no plan "no_plan"', () => {
    expect(nutritionDayKind('rest', false)).toBe('no_plan');
  });

  it('keeps a planned rest day, and a day with training, as they are', () => {
    expect(nutritionDayKind('rest', true)).toBe('rest');
    expect(nutritionDayKind('easy', false)).toBe('easy');
  });
});
