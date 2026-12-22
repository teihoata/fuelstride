/**
 * The single source of Fuelstride's design tokens (`docs/DESIGN_LANGUAGE.md`, version 2
 * "Two energies").
 *
 * The generator turns these values into Material 3 light and dark schemes for every seed and emits
 * the Kotlin and Swift token files. Do not add values in the apps.
 */

/** The Stride seeds a person can pick in Appearance, in display order. Fuel and Dusk are fixed. */
export const SEED_NAMES = ['brand', 'ocean', 'violet', 'rose', 'gold'] as const;

export type SeedName = (typeof SEED_NAMES)[number];

/**
 * Seed names kept for compatibility with the version 1 appearance storage and apps. Each points at
 * a selectable seed so stored choices keep working without changing the version 2 palette.
 */
export const SEED_ALIASES = { ember: 'gold' } as const;

export type SeedAlias = keyof typeof SEED_ALIASES;

/** Every seed name the generated enums and scheme tables contain, in version 1 order. */
export const GENERATED_SEED_NAMES = [
  'brand',
  'ember',
  'ocean',
  'violet',
  'rose',
  'gold',
] as const satisfies readonly (SeedName | SeedAlias)[];

export type GeneratedSeedName = (typeof GENERATED_SEED_NAMES)[number];

/**
 * Stride seed colours: the electric green default and the four choices offered beside it.
 * Six-digit uppercase hex.
 */
export const SEED_COLOURS = {
  brand: '#00C48C',
  ocean: '#2A6FDB',
  violet: '#7A4FCC',
  rose: '#C23B6E',
  gold: '#B5891B',
} as const satisfies Record<SeedName, string>;

/** The fixed Dusk (recovery) and Fuel (food) seeds, from `docs/DESIGN_LANGUAGE.md` §1.1. */
export const FIXED_SEEDS = {
  dusk: '#6C4DF4',
  fuel: '#FF6B2C',
} as const;

/** Resolves a generated seed name to the selectable Stride seed whose scheme it uses. */
export function resolveSeed(name: GeneratedSeedName): SeedName {
  return isSeedName(name) ? name : SEED_ALIASES[name];
}

/** Whether a string names one of the selectable seed colours. */
export function isSeedName(value: string): value is SeedName {
  return (SEED_NAMES as readonly string[]).includes(value);
}

/** Whether a string names any generated seed, including a compatibility alias. */
export function isGeneratedSeedName(value: string): value is GeneratedSeedName {
  return (GENERATED_SEED_NAMES as readonly string[]).includes(value);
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

/** The surface and neutral roles shared by every seed, from `docs/DESIGN_LANGUAGE.md` §1.2. */
export type SurfaceRoles = Pick<
  Record<ColorRole, string>,
  | 'surface'
  | 'onSurface'
  | 'onSurfaceVariant'
  | 'surfaceContainerLowest'
  | 'surfaceContainerLow'
  | 'surfaceContainer'
  | 'surfaceContainerHigh'
  | 'surfaceContainerHighest'
  | 'outline'
  | 'outlineVariant'
  | 'scrim'
  | 'inverseSurface'
  | 'inverseOnSurface'
>;

/** Ink dark surfaces, from `docs/DESIGN_LANGUAGE.md` §1.2: near-black with a trace of Stride. */
export const INK: SurfaceRoles = {
  surface: '#0A0F0D',
  onSurface: '#E2E8E3',
  onSurfaceVariant: '#B9C4BC',
  surfaceContainerLowest: '#070B09',
  surfaceContainerLow: '#101613',
  surfaceContainer: '#141B18',
  surfaceContainerHigh: '#18201C',
  surfaceContainerHighest: '#1C2420',
  outline: '#87948C',
  outlineVariant: '#3B4640',
  scrim: '#000000',
  inverseSurface: '#E2E8E3',
  inverseOnSurface: '#1B231F',
};

/** Warm paper light surfaces, from `docs/DESIGN_LANGUAGE.md` §1.2: no pure white, no grey-green. */
export const PAPER: SurfaceRoles = {
  surface: '#FBF6EE',
  onSurface: '#1D1B16',
  onSurfaceVariant: '#504A40',
  surfaceContainerLowest: '#FEFBF5',
  surfaceContainerLow: '#F7F1E8',
  surfaceContainer: '#F4EDE3',
  surfaceContainerHigh: '#F0E9DF',
  surfaceContainerHighest: '#EDE6DA',
  outline: '#7D7466',
  outlineVariant: '#D2C9BA',
  scrim: '#000000',
  inverseSurface: '#302E29',
  inverseOnSurface: '#F4EFE6',
};

/** The four energy gradients used behind hero areas, from `docs/DESIGN_LANGUAGE.md` §1.3. */
export const FIELD_NAMES = ['stride', 'fuel', 'dusk', 'dawn'] as const;

export type FieldName = (typeof FIELD_NAMES)[number];

export const FIELD_ON = '#FFFFFF';

export interface FieldToken {
  /** Four gradient colours for light schemes, deep to bright. */
  readonly light: readonly [string, string, string, string];
  /** Four gradient colours for dark schemes, deep to bright. */
  readonly dark: readonly [string, string, string, string];
  /** Text and glyph colour on every field, in both schemes. */
  readonly onField: string;
}

/**
 * Field stops in order deep, mid, vivid and highlight, from `docs/DESIGN_LANGUAGE.md` §1.3.
 * `onField` measures 4.5:1 against deep and mid with no scrim, and 3:1 against vivid under the
 * scrim. The highlight is a small top-trailing lick and never carries text.
 */
export const FIELDS = {
  stride: {
    light: ['#004D3A', '#007A5C', '#00C48C', '#C6F56B'],
    dark: ['#003326', '#005A44', '#00C48C', '#B7F26B'],
    onField: FIELD_ON,
  },
  fuel: {
    light: ['#5C1200', '#9A2B00', '#FF6B2C', '#FFD166'],
    dark: ['#3D0B00', '#801F00', '#FF6B2C', '#FFD166'],
    onField: FIELD_ON,
  },
  dusk: {
    light: ['#17105A', '#3523A8', '#6C4DF4', '#F28AB5'],
    dark: ['#100A3D', '#2B1B8A', '#6C4DF4', '#F07DB5'],
    onField: FIELD_ON,
  },
  dawn: {
    light: ['#004D3A', '#007A5C', '#FFA53D', '#FF6B2C'],
    dark: ['#003326', '#005A44', '#FF9F2E', '#FF6B2C'],
    onField: FIELD_ON,
  },
} as const satisfies Record<FieldName, FieldToken>;

/**
 * The smooth vertical scrim behind large text on an energy field, from `docs/DESIGN_LANGUAGE.md`
 * §1.3: black from `topOpacity` at the top of the text block to `bottomOpacity` (at most 0.35) at
 * its bottom. `opacity` is kept as the version 1 name for the bottom stop.
 */
export const FIELD_SCRIM = {
  color: '#000000',
  opacity: 0.35,
  topOpacity: 0,
  bottomOpacity: 0.35,
} as const;

/** Corner radii in dp/pt, from `docs/DESIGN_LANGUAGE.md` §3. */
export const SHAPE = {
  xs: 8,
  sm: 12,
  md: 16,
  lg: 28,
  xl: 40,
  full: 999,
} as const;

/**
 * The scallop "cookie" shape's parameters, from `docs/DESIGN_LANGUAGE.md` §3: lobes around the
 * edge and the inward depth of each lobe as a fraction of the shape's radius.
 */
export const SCALLOP = { lobes: 12, depth: 0.12 } as const;

/** The 4-point spacing scale plus the shared layout gaps, from `docs/DESIGN_LANGUAGE.md` §5. */
export const SPACING = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 24,
  xxl: 32,
  xxxl: 48,
  xxxxl: 64,
  screenGutter: 20,
  cardPadding: 20,
  cardGap: 12,
} as const;

/** Width axis values for the type tokens, from `docs/DESIGN_LANGUAGE.md` §4. */
export const TEXT_WIDTHS = ['normal', 'expanded'] as const;

export type TextWidth = (typeof TEXT_WIDTHS)[number];

export interface TypeStyleToken {
  /** Font size in sp/pt. */
  readonly size: number;
  /** Line height in sp/pt. */
  readonly lineHeight: number;
  /** Letter spacing in sp/pt. */
  readonly letterSpacing: number;
  /** Font weight (400 regular, 600 semibold, 700 bold, 800 extrabold). */
  readonly weight: number;
  /** Width axis: normal or expanded. */
  readonly width: TextWidth;
  /** Whether the style is set in capitals. */
  readonly uppercase: boolean;
}

/**
 * The Material 3 type scale with heavier headings, plus the version 2 display styles, from
 * `docs/DESIGN_LANGUAGE.md` §4. `hero`, `heroSmall` and `statement` use the expanded width.
 */
export const TYPE_SCALE = {
  displayLarge: {
    size: 57,
    lineHeight: 64,
    letterSpacing: -0.25,
    weight: 700,
    width: 'normal',
    uppercase: false,
  },
  displayMedium: {
    size: 45,
    lineHeight: 52,
    letterSpacing: 0,
    weight: 700,
    width: 'normal',
    uppercase: false,
  },
  displaySmall: {
    size: 36,
    lineHeight: 44,
    letterSpacing: 0,
    weight: 700,
    width: 'normal',
    uppercase: false,
  },
  headlineLarge: {
    size: 32,
    lineHeight: 40,
    letterSpacing: 0,
    weight: 700,
    width: 'normal',
    uppercase: false,
  },
  headlineMedium: {
    size: 28,
    lineHeight: 36,
    letterSpacing: 0,
    weight: 700,
    width: 'normal',
    uppercase: false,
  },
  headlineSmall: {
    size: 24,
    lineHeight: 32,
    letterSpacing: 0,
    weight: 700,
    width: 'normal',
    uppercase: false,
  },
  titleLarge: {
    size: 22,
    lineHeight: 28,
    letterSpacing: 0,
    weight: 600,
    width: 'normal',
    uppercase: false,
  },
  titleMedium: {
    size: 16,
    lineHeight: 24,
    letterSpacing: 0.15,
    weight: 600,
    width: 'normal',
    uppercase: false,
  },
  titleSmall: {
    size: 14,
    lineHeight: 20,
    letterSpacing: 0.1,
    weight: 600,
    width: 'normal',
    uppercase: false,
  },
  bodyLarge: {
    size: 16,
    lineHeight: 24,
    letterSpacing: 0.5,
    weight: 400,
    width: 'normal',
    uppercase: false,
  },
  bodyMedium: {
    size: 14,
    lineHeight: 20,
    letterSpacing: 0.25,
    weight: 400,
    width: 'normal',
    uppercase: false,
  },
  bodySmall: {
    size: 12,
    lineHeight: 16,
    letterSpacing: 0.4,
    weight: 400,
    width: 'normal',
    uppercase: false,
  },
  labelLarge: {
    size: 14,
    lineHeight: 20,
    letterSpacing: 0.1,
    weight: 600,
    width: 'normal',
    uppercase: false,
  },
  labelMedium: {
    size: 12,
    lineHeight: 16,
    letterSpacing: 0.5,
    weight: 600,
    width: 'normal',
    uppercase: false,
  },
  labelSmall: {
    size: 11,
    lineHeight: 16,
    letterSpacing: 0.5,
    weight: 600,
    width: 'normal',
    uppercase: false,
  },
  hero: {
    size: 96,
    lineHeight: 92,
    letterSpacing: 0,
    weight: 800,
    width: 'expanded',
    uppercase: false,
  },
  heroSmall: {
    size: 72,
    lineHeight: 70,
    letterSpacing: 0,
    weight: 800,
    width: 'expanded',
    uppercase: false,
  },
  statement: {
    size: 40,
    lineHeight: 42,
    letterSpacing: 0,
    weight: 800,
    width: 'expanded',
    uppercase: false,
  },
  eyebrow: {
    size: 12,
    lineHeight: 16,
    letterSpacing: 0.96,
    weight: 700,
    width: 'normal',
    uppercase: true,
  },
} as const satisfies Record<string, TypeStyleToken>;

export interface SpringToken {
  /** Damping ratio (Compose `spring(dampingRatio = …)` and SwiftUI `dampingFraction`). */
  readonly dampingRatio: number;
  /** Spring stiffness (Compose `spring(stiffness = …)`). */
  readonly stiffness: number;
}

/**
 * The four shared motion springs from `docs/DESIGN_LANGUAGE.md` §6, using Material 3's standard
 * motion scheme values plus the bouncier spatial spring for squash, ticks and tabs. SwiftUI's
 * `response` is derived from `stiffness` (`2π / √stiffness`).
 */
export const MOTION = {
  spatial: {
    fast: { dampingRatio: 0.9, stiffness: 1400 },
    default: { dampingRatio: 0.9, stiffness: 700 },
    bouncy: { dampingRatio: 0.6, stiffness: 400 },
  },
  effects: {
    default: { dampingRatio: 1, stiffness: 1600 },
  },
} as const satisfies {
  readonly spatial: {
    readonly fast: SpringToken;
    readonly default: SpringToken;
    readonly bouncy: SpringToken;
  };
  readonly effects: { readonly default: SpringToken };
};

export interface DataColorToken {
  /** Colour for light schemes. */
  readonly light: string;
  /** Colour for dark schemes. */
  readonly dark: string;
}

/**
 * Fixed semantic data colours from `docs/DESIGN_LANGUAGE.md` §1.4: vivid sets that stay the same
 * for every seed, with a light and a dark tone chosen to sit on every surface container at 3:1 or
 * better. Each set is always paired with a label or pattern so colour is never the only signal.
 *
 * Aisle keys match the `AISLES` enum in `packages/core` exactly, including `meat_seafood`,
 * `dairy_eggs`, `chilled` and `health`.
 */
export const DATA_COLOURS = {
  heartRateZones: {
    zone1: { light: '#1F5FE0', dark: '#7FB2FF' },
    zone2: { light: '#00875F', dark: '#3CE6AE' },
    zone3: { light: '#8B6500', dark: '#FFC94D' },
    zone4: { light: '#C2410C', dark: '#FF9A5C' },
    zone5: { light: '#C2185B', dark: '#FF6E9C' },
  },
  sleepStages: {
    awake: { light: '#8A5A00', dark: '#FFC857' },
    light: { light: '#1F6FBF', dark: '#7CC4FF' },
    deep: { light: '#4338CA', dark: '#A5AEFF' },
    rem: { light: '#7B2FBE', dark: '#D6A6FF' },
  },
  macros: {
    protein: { light: '#007F5F', dark: '#3CE6AE' },
    carbs: { light: '#8B6500', dark: '#FFC94D' },
    fat: { light: '#B02663', dark: '#FF8FB8' },
  },
  aisles: {
    produce: { light: '#1E7A3C', dark: '#6EDB8A' },
    bakery: { light: '#8A6418', dark: '#F0C76A' },
    meat_seafood: { light: '#A9432A', dark: '#FF8E73' },
    dairy_eggs: { light: '#8A6A2F', dark: '#FFE0A6' },
    chilled: { light: '#0F766E', dark: '#5EEAD4' },
    frozen: { light: '#2F6FD0', dark: '#8CC8FF' },
    pantry: { light: '#9A5B00', dark: '#FFB84D' },
    drinks: { light: '#0E7490', dark: '#67E8F9' },
    health: { light: '#5C7A00', dark: '#C7E86A' },
    household: { light: '#52606D', dark: '#AAB8C5' },
    other: { light: '#7A7164', dark: '#C9BFAE' },
  },
} as const satisfies {
  readonly heartRateZones: Record<string, DataColorToken>;
  readonly sleepStages: Record<string, DataColorToken>;
  readonly macros: Record<string, DataColorToken>;
  readonly aisles: Record<string, DataColorToken>;
};
