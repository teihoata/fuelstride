import { LocalDate } from '../schemas/primitives.js';
import { kmToMiles } from './conversions.js';

const moneyFormatter = new Intl.NumberFormat('en-NZ', {
  style: 'currency',
  currency: 'NZD',
});

/** Format a `LocalDate` (`YYYY-MM-DD`) as `dd/mm/yyyy` for en-NZ display. */
export function formatDate(localDate: string): string {
  if (!LocalDate.safeParse(localDate).success) {
    throw new RangeError(`Invalid local date: ${localDate}`);
  }
  return `${localDate.slice(8, 10)}/${localDate.slice(5, 7)}/${localDate.slice(0, 4)}`;
}

/**
 * Format a duration in seconds compactly for en-NZ display, for example
 * `45s`, `12m 30s`, `1h 5m` or `2h 1m 9s`.
 */
export function formatDuration(totalSeconds: number): string {
  if (!Number.isFinite(totalSeconds) || totalSeconds < 0) {
    throw new RangeError('Duration must be a finite number of seconds, zero or more');
  }
  const total = Math.round(totalSeconds);
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const seconds = total % 60;
  const parts: string[] = [];
  if (hours > 0) parts.push(`${String(hours)}h`);
  if (minutes > 0) parts.push(`${String(minutes)}m`);
  if (seconds > 0 || parts.length === 0) parts.push(`${String(seconds)}s`);
  return parts.join(' ');
}

export type DistanceUnit = 'km' | 'mi';

/**
 * Format a distance stored in metres for en-NZ display. Metric is the
 * default: under a kilometre is shown in metres, otherwise in km to two
 * decimal places. `'mi'` always shows miles to two decimal places.
 */
export function formatDistance(metres: number, unit: DistanceUnit = 'km'): string {
  if (!Number.isFinite(metres) || metres < 0) {
    throw new RangeError('Distance must be a finite number of metres, zero or more');
  }
  if (unit === 'mi') {
    const miles = kmToMiles(metres / 1000);
    return `${miles.toFixed(2)} mi`;
  }
  if (metres < 1000) {
    return `${String(Math.round(metres))} m`;
  }
  return `${(metres / 1000).toFixed(2)} km`;
}

/** Format integer New Zealand cents as an en-NZ NZD amount, for example `$12.50`. */
export function formatMoney(cents: number): string {
  if (!Number.isInteger(cents)) {
    throw new RangeError('Money must be an integer number of cents');
  }
  return moneyFormatter.format(cents / 100);
}
