/** Kilojoules in one kilocalorie (International Table calorie, 4.184 kJ). */
export const KJ_PER_KCAL = 4.184;

/** Kilometres in one international mile. */
export const KM_PER_MILE = 1.609344;

/** Kilograms in one international avoirdupois pound. */
export const KG_PER_LB = 0.45359237;

function requireFinite(value: number, label: string): void {
  if (!Number.isFinite(value)) {
    throw new RangeError(`${label} must be a finite number`);
  }
}

function requirePositive(value: number, label: string): void {
  requireFinite(value, label);
  if (value <= 0) {
    throw new RangeError(`${label} must be greater than zero`);
  }
}

export function kjToKcal(kilojoules: number): number {
  requireFinite(kilojoules, 'kilojoules');
  return kilojoules / KJ_PER_KCAL;
}

export function kcalToKj(kilocalories: number): number {
  requireFinite(kilocalories, 'kilocalories');
  return kilocalories * KJ_PER_KCAL;
}

export function kmToMiles(kilometres: number): number {
  requireFinite(kilometres, 'kilometres');
  return kilometres / KM_PER_MILE;
}

export function milesToKm(miles: number): number {
  requireFinite(miles, 'miles');
  return miles * KM_PER_MILE;
}

export function kgToLb(kilograms: number): number {
  requireFinite(kilograms, 'kilograms');
  return kilograms / KG_PER_LB;
}

export function lbToKg(pounds: number): number {
  requireFinite(pounds, 'pounds');
  return pounds * KG_PER_LB;
}

/** Convert a running pace in seconds per kilometre to speed in km/h. */
export function paceToSpeed(secondsPerKm: number): number {
  requirePositive(secondsPerKm, 'secondsPerKm');
  return 3600 / secondsPerKm;
}

/** Convert a speed in km/h to running pace in seconds per kilometre. */
export function speedToPace(kmPerHour: number): number {
  requirePositive(kmPerHour, 'kmPerHour');
  return 3600 / kmPerHour;
}
