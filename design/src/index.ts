/**
 * The seed colours a person can choose from, from `docs/DESIGN_LANGUAGE.md`: the brand green-teal
 * and the ember tertiary accent. The token generator derives the full Material 3 schemes from them.
 */
export const SEED_COLOURS = {
  brand: '#1F8A70',
  ember: '#FF8A3D',
} as const;

export type SeedName = keyof typeof SEED_COLOURS;

/** Whether a string names one of the seed colours. */
export function isSeedName(value: string): value is SeedName {
  return Object.hasOwn(SEED_COLOURS, value);
}
