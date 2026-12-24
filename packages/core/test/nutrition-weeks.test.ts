import { describe, expect, it } from 'vitest';

import { currentAndNextWeek, sameWeek } from '../src/nutrition/weeks.js';

const week = (weekStart: string) => ({ weekStart });
const THIS = week('2026-12-21');
const NEXT = week('2026-12-28');
const PAST = week('2026-12-07');

describe('currentAndNextWeek', () => {
  it('keeps this week current through Sunday and moves to next week on Monday', () => {
    expect(currentAndNextWeek([NEXT, THIS], '2026-12-27')).toEqual({ current: THIS, next: NEXT });
    expect(currentAndNextWeek([NEXT, THIS], '2026-12-28')).toEqual({ current: NEXT, next: null });
  });

  it('shows next week when it is the only one', () => {
    expect(currentAndNextWeek([NEXT], '2026-12-24')).toEqual({ current: NEXT, next: null });
  });

  it('prefers the upcoming week to one that is over', () => {
    expect(currentAndNextWeek([PAST, NEXT], '2026-12-24')).toEqual({ current: NEXT, next: null });
  });

  it('keeps the latest past week when there is nothing newer', () => {
    expect(currentAndNextWeek([week('2026-11-30'), PAST], '2026-12-24')).toEqual({
      current: PAST,
      next: null,
    });
  });

  it('gives the earliest two upcoming weeks', () => {
    const later = week('2027-01-04');
    expect(currentAndNextWeek([later, NEXT], '2026-12-24')).toEqual({ current: NEXT, next: later });
  });

  it('has nothing without a plan', () => {
    expect(currentAndNextWeek([], '2026-12-24')).toEqual({ current: null, next: null });
  });
});

describe('a plan that started mid-week', () => {
  const midweek = week('2026-12-24');

  it('is not the same week as the next Monday, though their days overlap', () => {
    expect(sameWeek('2026-12-24', '2026-12-28')).toBe(false);
    expect(sameWeek('2026-12-24', '2026-12-21')).toBe(true);
    expect(sameWeek('2026-12-21', '2026-12-27')).toBe(true);
  });

  it('hands over to next week on Monday', () => {
    expect(currentAndNextWeek([midweek, NEXT], '2026-12-27')).toEqual({
      current: midweek,
      next: NEXT,
    });
    expect(currentAndNextWeek([midweek, NEXT], '2026-12-28')).toEqual({
      current: NEXT,
      next: null,
    });
  });
});
