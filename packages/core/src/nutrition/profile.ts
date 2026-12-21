import type { Profile } from '../schemas/identity.js';
import { parseLocalDate, requirePositiveNumber } from './validation.js';
import type { ResolvedProfile } from './types.js';

/**
 * Resolve and validate the profile fields required by the adult equations.
 *
 * Mifflin-St Jeor is an adult equation, and weight-change targets are not
 * appropriate for under-18s, so this throws below 18. The app redirects
 * under-18 nutrition questions to a health professional
 * (docs/ARCHITECTURE.md §6).
 */
export function resolveProfile(profile: Profile, date: string): ResolvedProfile {
  if (profile.birthYear === undefined) {
    throw new RangeError('profile.birthYear is required for nutrition targets');
  }
  if (profile.heightCm === undefined) {
    throw new RangeError('profile.heightCm is required for nutrition targets');
  }
  if (profile.weightKg === undefined) {
    throw new RangeError('profile.weightKg is required for nutrition targets');
  }
  const parsedDate = parseLocalDate(date, 'day.date');
  const age = parsedDate.year - profile.birthYear;
  if (!Number.isInteger(profile.birthYear) || age < 18) {
    throw new RangeError('nutrition targets are only defined for adults aged 18 and over');
  }
  const heightCm = requirePositiveNumber(profile.heightCm, 'profile.heightCm');
  const weightKg = requirePositiveNumber(profile.weightKg, 'profile.weightKg');
  return {
    birthYear: profile.birthYear,
    age,
    sex: profile.sex ?? 'unspecified',
    heightCm,
    weightKg,
  };
}
