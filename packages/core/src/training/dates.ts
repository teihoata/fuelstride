import { LocalDate } from '../schemas/primitives.js';

const MS_PER_DAY = 86_400_000;

const formatterCache = new Map<string, Intl.DateTimeFormat>();

function formatterFor(timeZone: string): Intl.DateTimeFormat {
  const cached = formatterCache.get(timeZone);
  if (cached) return cached;
  // Throws RangeError for an unknown time zone, which is what we want at the boundary.
  const formatter = new Intl.DateTimeFormat('en-NZ', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  });
  formatterCache.set(timeZone, formatter);
  return formatter;
}

/** Throw a RangeError unless `timeZone` is a time zone the runtime knows. */
export function assertTimeZone(timeZone: string): void {
  formatterFor(timeZone);
}

function requireLocalDate(value: string, label = 'date'): void {
  if (!LocalDate.safeParse(value).success) {
    throw new RangeError(`${label} must be a local date in YYYY-MM-DD form: ${value}`);
  }
}

function parseLocalDateUtc(value: string): number {
  requireLocalDate(value);
  const [year, month, day] = value.split('-');
  return Date.UTC(Number(year), Number(month) - 1, Number(day));
}

function formatUtc(dateMs: number): string {
  return new Date(dateMs).toISOString().slice(0, 10);
}

/**
 * The calendar day (`YYYY-MM-DD`) of an ISO 8601 instant in `timeZone`.
 *
 * The day boundary is the time zone's own midnight, including daylight-saving
 * changes; no fixed offset is assumed.
 */
export function localDateInTimeZone(instant: string, timeZone: string): string {
  const date = new Date(instant);
  if (Number.isNaN(date.getTime())) {
    throw new RangeError(`Invalid ISO instant: ${instant}`);
  }
  const parts = formatterFor(timeZone).formatToParts(date);
  const values: Partial<Record<Intl.DateTimeFormatPartTypes, string>> = {};
  for (const part of parts) {
    values[part.type] = part.value;
  }
  const year = values.year;
  const month = values.month;
  const day = values.day;
  if (!year || !month || !day) {
    throw new RangeError(`Could not format ${instant} in ${timeZone}`);
  }
  return `${year.padStart(4, '0')}-${month.padStart(2, '0')}-${day.padStart(2, '0')}`;
}

/** The time of day of an ISO 8601 instant in `timeZone`, as minutes since midnight on the clock. */
export function localMinutesInTimeZone(instant: string, timeZone: string): number {
  const parts = new Intl.DateTimeFormat('en-NZ', {
    timeZone,
    hourCycle: 'h23',
    hour: '2-digit',
    minute: '2-digit',
  }).formatToParts(new Date(instant));
  const value = (type: Intl.DateTimeFormatPartTypes): number =>
    Number(parts.find((part) => part.type === type)?.value ?? 0);
  return value('hour') * 60 + value('minute');
}

/**
 * The instant (ISO 8601, UTC) at which the calendar day `date` starts in `timeZone`, including
 * across daylight-saving changes.
 */
export function startOfLocalDateInTimeZone(date: string, timeZone: string): string {
  const wallClockMs = parseLocalDateUtc(date);
  const formatter = new Intl.DateTimeFormat('en-NZ', {
    timeZone,
    hourCycle: 'h23',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
  const offsetMs = (instantMs: number): number => {
    const values: Partial<Record<Intl.DateTimeFormatPartTypes, number>> = {};
    for (const part of formatter.formatToParts(new Date(instantMs))) {
      values[part.type] = Number(part.value);
    }
    return (
      Date.UTC(
        values.year ?? 0,
        (values.month ?? 1) - 1,
        values.day ?? 1,
        values.hour ?? 0,
        values.minute ?? 0,
        values.second ?? 0,
      ) - instantMs
    );
  };
  // The second pass corrects the offset when a daylight-saving change falls between the guesses.
  const guess = wallClockMs - offsetMs(wallClockMs);
  return new Date(wallClockMs - offsetMs(guess)).toISOString();
}

/** Whole calendar days from `from` to `to` (negative when `to` is earlier). */
export function daysBetween(from: string, to: string): number {
  return Math.round((parseLocalDateUtc(to) - parseLocalDateUtc(from)) / MS_PER_DAY);
}

/** Add whole calendar days to a local date, staying in calendar-date space. */
export function addDays(date: string, days: number): string {
  if (!Number.isInteger(days)) {
    throw new RangeError('days must be an integer');
  }
  return formatUtc(parseLocalDateUtc(date) + days * MS_PER_DAY);
}

/** Day of the week for a local date, with Monday = 0 through Sunday = 6. */
export function weekdayMondayZero(date: string): number {
  const weekday = new Date(parseLocalDateUtc(date)).getUTCDay();
  return (weekday + 6) % 7;
}

/** Iterate each local date from `from` to `to` inclusive. */
export function eachLocalDate(from: string, to: string): string[] {
  const count = daysBetween(from, to);
  if (count < 0) return [];
  const dates: string[] = [];
  for (let offset = 0; offset <= count; offset += 1) {
    dates.push(addDays(from, offset));
  }
  return dates;
}
