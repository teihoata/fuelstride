function parseParts(
  match: RegExpExecArray,
  label: string,
): {
  year: number;
  month: number;
  day: number;
} {
  const [, yearText, monthText, dayText] = match;
  if (yearText === undefined || monthText === undefined || dayText === undefined) {
    throw new RangeError(`${label} must be a local date in YYYY-MM-DD format`);
  }
  const year = Number(yearText);
  const month = Number(monthText);
  const day = Number(dayText);
  const date = new Date(Date.UTC(year, month - 1, day));
  if (
    date.getUTCFullYear() !== year ||
    date.getUTCMonth() !== month - 1 ||
    date.getUTCDate() !== day
  ) {
    throw new RangeError(`${label} is not a valid calendar date`);
  }
  return { year, month, day };
}

export interface ParsedLocalDate {
  year: number;
  month: number;
  day: number;
  /** Days since 1970-01-01 in the proleptic Gregorian calendar. */
  epochDay: number;
  /** Monday = 1 ... Sunday = 7. */
  dayOfWeek: number;
}

/** Parse and validate a `YYYY-MM-DD` calendar date in UTC, without time-zone drift. */
export function parseLocalDate(value: string, label = 'date'): ParsedLocalDate {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (match === null) {
    throw new RangeError(`${label} must be a local date in YYYY-MM-DD format`);
  }
  const parts = parseParts(match, label);
  const utcDate = new Date(Date.UTC(parts.year, parts.month - 1, parts.day));
  const isoDay = utcDate.getUTCDay();
  return {
    ...parts,
    epochDay: Math.floor(utcDate.getTime() / 86_400_000),
    dayOfWeek: isoDay === 0 ? 7 : isoDay,
  };
}

/** The Monday that starts the week containing `value`, formatted YYYY-MM-DD. */
export function weekKey(value: string): string {
  const parsed = parseLocalDate(value);
  const mondayEpochDay = parsed.epochDay - (parsed.dayOfWeek - 1);
  return new Date(mondayEpochDay * 86_400_000).toISOString().slice(0, 10);
}

export function requireFiniteNumber(value: number, label: string): number {
  if (!Number.isFinite(value)) {
    throw new RangeError(`${label} must be a finite number`);
  }
  return value;
}

export function requireNonNegativeNumber(value: number, label: string): number {
  requireFiniteNumber(value, label);
  if (value < 0) {
    throw new RangeError(`${label} must not be negative`);
  }
  return value;
}

export function requirePositiveNumber(value: number, label: string): number {
  requireFiniteNumber(value, label);
  if (value <= 0) {
    throw new RangeError(`${label} must be greater than zero`);
  }
  return value;
}

export function roundTo(value: number, decimalPlaces: number): number {
  const factor = 10 ** decimalPlaces;
  return Math.round(value * factor) / factor;
}
