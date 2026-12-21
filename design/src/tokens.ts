/**
 * The single source of Fuelstride's design tokens (`docs/DESIGN_LANGUAGE.md`).
 *
 * The generator turns these values into Material 3 light and dark schemes for every seed and emits
 * `GeneratedTokens.kt` and `GeneratedTokens.swift`. Do not add values in the apps.
 */

/** The seeds a person can pick in Appearance, in display order. */
export const SEED_NAMES = ['brand', 'ember', 'ocean', 'violet', 'rose', 'gold'] as const;

export type SeedName = (typeof SEED_NAMES)[number];

/**
 * Seed colours. `brand` is the green-teal brand seed and `ember` the orange fuel accent; the other
 * four are the choices offered beside them. Six-digit uppercase hex.
 */
export const SEED_COLOURS = {
  brand: '#1F8A70',
  ember: '#FF8A3D',
  ocean: '#2A6FDB',
  violet: '#7A4FCC',
  rose: '#C23B6E',
  gold: '#B5891B',
} as const satisfies Record<SeedName, string>;

/** Whether a string names one of the seed colours. */
export function isSeedName(value: string): value is SeedName {
  return (SEED_NAMES as readonly string[]).includes(value);
}

/** The Material 3 colour roles from `docs/DESIGN_LANGUAGE.md` §1, in emission order. */
export const ROLE_NAMES = [
  'primary',
  'onPrimary',
  'primaryContainer',
  'onPrimaryContainer',
  'secondary',
  'onSecondary',
  'secondaryContainer',
  'onSecondaryContainer',
  'tertiary',
  'onTertiary',
  'tertiaryContainer',
  'onTertiaryContainer',
  'error',
  'onError',
  'errorContainer',
  'onErrorContainer',
  'surface',
  'onSurface',
  'onSurfaceVariant',
  'surfaceContainerLowest',
  'surfaceContainerLow',
  'surfaceContainer',
  'surfaceContainerHigh',
  'surfaceContainerHighest',
  'outline',
  'outlineVariant',
  'scrim',
  'inverseSurface',
  'inverseOnSurface',
] as const;

export type ColorRole = (typeof ROLE_NAMES)[number];

/** Corner radii in dp/pt, from `docs/DESIGN_LANGUAGE.md` §3. */
export const SHAPE = {
  xs: 8,
  sm: 12,
  md: 16,
  lg: 28,
  full: 999,
} as const;

/** The 4-point spacing scale plus the shared layout gaps, from `docs/DESIGN_LANGUAGE.md` §5. */
export const SPACING = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 24,
  xxl: 32,
  xxxl: 48,
  screenGutter: 16,
  cardPadding: 16,
  cardGap: 12,
} as const;

export interface TypeStyleToken {
  /** Font size in sp/pt. */
  readonly size: number;
  /** Line height in sp/pt. */
  readonly lineHeight: number;
  /** Letter spacing in sp/pt. */
  readonly letterSpacing: number;
  /** Font weight (400 regular, 500 medium). */
  readonly weight: number;
}

/** The Material 3 type scale, from `docs/DESIGN_LANGUAGE.md` §4. System fonts only. */
export const TYPE_SCALE = {
  displayLarge: { size: 57, lineHeight: 64, letterSpacing: -0.25, weight: 400 },
  displayMedium: { size: 45, lineHeight: 52, letterSpacing: 0, weight: 400 },
  displaySmall: { size: 36, lineHeight: 44, letterSpacing: 0, weight: 400 },
  headlineLarge: { size: 32, lineHeight: 40, letterSpacing: 0, weight: 400 },
  headlineMedium: { size: 28, lineHeight: 36, letterSpacing: 0, weight: 400 },
  headlineSmall: { size: 24, lineHeight: 32, letterSpacing: 0, weight: 400 },
  titleLarge: { size: 22, lineHeight: 28, letterSpacing: 0, weight: 400 },
  titleMedium: { size: 16, lineHeight: 24, letterSpacing: 0.15, weight: 500 },
  titleSmall: { size: 14, lineHeight: 20, letterSpacing: 0.1, weight: 500 },
  bodyLarge: { size: 16, lineHeight: 24, letterSpacing: 0.5, weight: 400 },
  bodyMedium: { size: 14, lineHeight: 20, letterSpacing: 0.25, weight: 400 },
  bodySmall: { size: 12, lineHeight: 16, letterSpacing: 0.4, weight: 400 },
  labelLarge: { size: 14, lineHeight: 20, letterSpacing: 0.1, weight: 500 },
  labelMedium: { size: 12, lineHeight: 16, letterSpacing: 0.5, weight: 500 },
  labelSmall: { size: 11, lineHeight: 16, letterSpacing: 0.5, weight: 500 },
} as const satisfies Record<string, TypeStyleToken>;

export interface SpringToken {
  /** Damping ratio (Compose `spring(dampingRatio = …)` and SwiftUI `dampingFraction`). */
  readonly dampingRatio: number;
  /** Spring stiffness (Compose `spring(stiffness = …)`). */
  readonly stiffness: number;
}

/**
 * The three shared motion springs from `docs/DESIGN_LANGUAGE.md` §6, using Material 3's standard
 * motion scheme values. SwiftUI's `response` is derived from `stiffness` (`2π / √stiffness`).
 */
export const MOTION = {
  spatial: {
    fast: { dampingRatio: 0.9, stiffness: 1400 },
    default: { dampingRatio: 0.9, stiffness: 700 },
  },
  effects: {
    default: { dampingRatio: 1, stiffness: 1600 },
  },
} as const satisfies {
  readonly spatial: { readonly fast: SpringToken; readonly default: SpringToken };
  readonly effects: { readonly default: SpringToken };
};

export interface DataColorToken {
  /** Colour for light schemes. */
  readonly light: string;
  /** Colour for dark schemes. */
  readonly dark: string;
}

/**
 * Fixed semantic data colours from `docs/DESIGN_LANGUAGE.md` §1: the same tonal sets for every
 * seed, with a light and a dark tone chosen to sit on `surfaceContainer` at 3:1 or better. Each set
 * is always paired with a label or pattern so colour is never the only signal.
 */
export const DATA_COLOURS = {
  heartRateZones: {
    zone1: { light: '#2F6BD8', dark: '#8AB4FF' },
    zone2: { light: '#2E7D4F', dark: '#7FD49A' },
    zone3: { light: '#7A5B00', dark: '#E6C34A' },
    zone4: { light: '#B34A00', dark: '#FFB07A' },
    zone5: { light: '#B3261E', dark: '#FF8A80' },
  },
  sleepStages: {
    awake: { light: '#A65E00', dark: '#FFC26B' },
    light: { light: '#3F6FB5', dark: '#9CC2FF' },
    deep: { light: '#3F4B9E', dark: '#A3AEFF' },
    rem: { light: '#8A3FA0', dark: '#E0A6F0' },
  },
  macros: {
    protein: { light: '#2E7D5B', dark: '#7AD5AA' },
    carbs: { light: '#8A6500', dark: '#F2C65C' },
    fat: { light: '#A2477A', dark: '#F2A1C8' },
  },
} as const satisfies {
  readonly heartRateZones: Record<string, DataColorToken>;
  readonly sleepStages: Record<string, DataColorToken>;
  readonly macros: Record<string, DataColorToken>;
};
