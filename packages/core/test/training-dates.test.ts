import { describe, expect, it } from 'vitest';

import {
  addDays,
  assertTimeZone,
  daysBetween,
  eachLocalDate,
  localDateInTimeZone,
  startOfLocalDateInTimeZone,
  weekdayMondayZero,
} from '../src/training/index.js';

describe('localDateInTimeZone', () => {
  it.each([
    // Auckland is NZDT (UTC+13) in December.
    ['2026-12-19T10:59:59Z', 'Pacific/Auckland', '2026-12-19'],
    ['2026-12-19T11:00:00Z', 'Pacific/Auckland', '2026-12-20'],
    ['2026-12-19T11:00:00Z', 'UTC', '2026-12-19'],
    ['2026-12-19T23:30:00Z', 'America/Los_Angeles', '2026-12-19'],
    ['2026-12-20T07:59:59Z', 'America/Los_Angeles', '2026-12-19'],
    ['2026-12-20T08:00:00Z', 'America/Los_Angeles', '2026-12-20'],
    // NZ day boundary just before the daylight-saving change on 27/09/2026.
    ['2026-09-26T11:59:59Z', 'Pacific/Auckland', '2026-09-26'],
    ['2026-09-26T12:00:00Z', 'Pacific/Auckland', '2026-09-27'],
    ['2026-09-26T13:00:00Z', 'Pacific/Auckland', '2026-09-27'],
    ['2026-09-26T14:00:00Z', 'Pacific/Auckland', '2026-09-27'],
  ] as const)('maps %s in %s to %s', (instant, timeZone, expected) => {
    expect(localDateInTimeZone(instant, timeZone)).toBe(expected);
  });

  it('rejects an invalid instant or time zone', () => {
    expect(() => localDateInTimeZone('not-a-date', 'Pacific/Auckland')).toThrow(RangeError);
    expect(() => localDateInTimeZone('2026-12-20T00:00:00Z', 'Mars/Olympus')).toThrow(RangeError);
    expect(() => {
      assertTimeZone('UTC');
    }).not.toThrow();
    expect(() => {
      assertTimeZone('Nowhere/City');
    }).toThrow(RangeError);
  });
});

describe('calendar date helpers', () => {
  it.each([
    ['2026-12-20', '2026-12-21', 1],
    ['2026-12-31', '2027-01-01', 1],
    ['2024-02-28', '2024-03-01', 2],
    ['2026-03-01', '2026-02-28', -1],
    ['2026-12-21', '2026-12-21', 0],
  ] as const)('daysBetween(%s, %s) is %i', (from, to, expected) => {
    expect(daysBetween(from, to)).toBe(expected);
  });

  it('adds and subtracts calendar days across months, years and leap days', () => {
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(addDays('2024-03-01', -1)).toBe('2024-02-29');
    expect(addDays('2026-12-21', -7)).toBe('2026-12-14');
    expect(() => addDays('2026-12-21', 1.5)).toThrow(RangeError);
    expect(() => addDays('2026-02-30', 1)).toThrow(RangeError);
  });

  it.each([
    ['2026-12-21', 0],
    ['2026-12-22', 1],
    ['2026-12-27', 6],
    ['2026-12-28', 0],
  ] as const)('weekdayMondayZero(%s) is %i', (date, expected) => {
    expect(weekdayMondayZero(date)).toBe(expected);
  });

  it('iterates dates inclusively and returns nothing for a reversed range', () => {
    expect(eachLocalDate('2026-12-30', '2027-01-02')).toEqual([
      '2026-12-30',
      '2026-12-31',
      '2027-01-01',
      '2027-01-02',
    ]);
    expect(eachLocalDate('2026-12-21', '2026-12-21')).toEqual(['2026-12-21']);
    expect(eachLocalDate('2026-12-22', '2026-12-21')).toEqual([]);
  });
});

describe('startOfLocalDateInTimeZone', () => {
  it('finds local midnight in Auckland on both sides of daylight saving', () => {
    const start = (date: string) => startOfLocalDateInTimeZone(date, 'Pacific/Auckland');
    expect(start('2026-06-15')).toBe('2026-06-14T12:00:00.000Z');
    expect(start('2026-09-27')).toBe('2026-09-26T12:00:00.000Z');
    expect(start('2026-09-28')).toBe('2026-09-27T11:00:00.000Z');
    expect(start('2026-04-05')).toBe('2026-04-04T11:00:00.000Z');
    expect(start('2026-04-06')).toBe('2026-04-05T12:00:00.000Z');
  });

  it('works west of Greenwich and at UTC', () => {
    expect(startOfLocalDateInTimeZone('2026-12-23', 'America/New_York')).toBe(
      '2026-12-23T05:00:00.000Z',
    );
    expect(startOfLocalDateInTimeZone('2026-12-23', 'UTC')).toBe('2026-12-23T00:00:00.000Z');
  });
});
