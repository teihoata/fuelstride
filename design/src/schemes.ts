import { argbFromHex, hexFromArgb, Hct, SchemeTonalSpot } from '@material/material-color-utilities';

import { SEED_COLOURS, SEED_NAMES, type ColorRole, type SeedName } from './tokens.js';

/** A Material 3 colour scheme as six-digit uppercase hex values, keyed by role. */
export type ColorSchemeHex = Record<ColorRole, string>;

export interface SchemePair {
  readonly light: ColorSchemeHex;
  readonly dark: ColorSchemeHex;
}

export type SchemesBySeed = Record<SeedName, SchemePair>;

export interface ContrastPair {
  readonly foreground: ColorRole;
  readonly background: ColorRole;
}

const SURFACE_ROLES = [
  'surface',
  'surfaceContainerLowest',
  'surfaceContainerLow',
  'surfaceContainer',
  'surfaceContainerHigh',
  'surfaceContainerHighest',
] as const satisfies readonly ColorRole[];

/** Every text-on-surface role pair that must meet 4.5:1. */
export const TEXT_CONTRAST_PAIRS: readonly ContrastPair[] = [
  { foreground: 'onPrimary', background: 'primary' },
  { foreground: 'onPrimaryContainer', background: 'primaryContainer' },
  { foreground: 'onSecondary', background: 'secondary' },
  { foreground: 'onSecondaryContainer', background: 'secondaryContainer' },
  { foreground: 'onTertiary', background: 'tertiary' },
  { foreground: 'onTertiaryContainer', background: 'tertiaryContainer' },
  { foreground: 'onError', background: 'error' },
  { foreground: 'onErrorContainer', background: 'errorContainer' },
  { foreground: 'inverseOnSurface', background: 'inverseSurface' },
  ...SURFACE_ROLES.flatMap((background): ContrastPair[] => [
    { foreground: 'onSurface', background },
    { foreground: 'onSurfaceVariant', background },
  ]),
];

/** Every meaningful graphic-on-surface role pair that must meet 3:1. */
export const GRAPHIC_CONTRAST_PAIRS: readonly ContrastPair[] = [
  ...(['primary', 'secondary', 'tertiary', 'error', 'outline'] as const).flatMap(
    (foreground): ContrastPair[] => SURFACE_ROLES.map((background) => ({ foreground, background })),
  ),
];

function formatHex(argb: number): string {
  return hexFromArgb(argb).toUpperCase();
}

/**
 * Builds the Material 3 light or dark scheme for one seed with the standard Tonal Spot variant
 * (the Material You default on Android 12 and 13) and standard contrast level 0.
 */
export function buildScheme(seedHex: string, dark: boolean): ColorSchemeHex {
  const dynamicScheme = new SchemeTonalSpot(Hct.fromInt(argbFromHex(seedHex)), dark, 0);
  return {
    primary: formatHex(dynamicScheme.primary),
    onPrimary: formatHex(dynamicScheme.onPrimary),
    primaryContainer: formatHex(dynamicScheme.primaryContainer),
    onPrimaryContainer: formatHex(dynamicScheme.onPrimaryContainer),
    secondary: formatHex(dynamicScheme.secondary),
    onSecondary: formatHex(dynamicScheme.onSecondary),
    secondaryContainer: formatHex(dynamicScheme.secondaryContainer),
    onSecondaryContainer: formatHex(dynamicScheme.onSecondaryContainer),
    tertiary: formatHex(dynamicScheme.tertiary),
    onTertiary: formatHex(dynamicScheme.onTertiary),
    tertiaryContainer: formatHex(dynamicScheme.tertiaryContainer),
    onTertiaryContainer: formatHex(dynamicScheme.onTertiaryContainer),
    error: formatHex(dynamicScheme.error),
    onError: formatHex(dynamicScheme.onError),
    errorContainer: formatHex(dynamicScheme.errorContainer),
    onErrorContainer: formatHex(dynamicScheme.onErrorContainer),
    surface: formatHex(dynamicScheme.surface),
    onSurface: formatHex(dynamicScheme.onSurface),
    onSurfaceVariant: formatHex(dynamicScheme.onSurfaceVariant),
    surfaceContainerLowest: formatHex(dynamicScheme.surfaceContainerLowest),
    surfaceContainerLow: formatHex(dynamicScheme.surfaceContainerLow),
    surfaceContainer: formatHex(dynamicScheme.surfaceContainer),
    surfaceContainerHigh: formatHex(dynamicScheme.surfaceContainerHigh),
    surfaceContainerHighest: formatHex(dynamicScheme.surfaceContainerHighest),
    outline: formatHex(dynamicScheme.outline),
    outlineVariant: formatHex(dynamicScheme.outlineVariant),
    scrim: formatHex(dynamicScheme.scrim),
    inverseSurface: formatHex(dynamicScheme.inverseSurface),
    inverseOnSurface: formatHex(dynamicScheme.inverseOnSurface),
  };
}

/** Builds light and dark schemes for every seed, in `SEED_NAMES` order. */
export function buildSchemes(): SchemesBySeed {
  const entries = SEED_NAMES.map(
    (seed) =>
      [
        seed,
        {
          light: buildScheme(SEED_COLOURS[seed], false),
          dark: buildScheme(SEED_COLOURS[seed], true),
        },
      ] as const,
  );
  return Object.fromEntries(entries) as SchemesBySeed;
}

function parseHex(hex: string): { red: number; green: number; blue: number } {
  if (!/^#[0-9A-Fa-f]{6}$/.test(hex)) {
    throw new Error(`Expected a six-digit hex colour, got "${hex}"`);
  }
  const value = Number.parseInt(hex.slice(1), 16);
  return {
    red: (value >> 16) & 0xff,
    green: (value >> 8) & 0xff,
    blue: value & 0xff,
  };
}

function linearChannel(channel: number): number {
  const srgb = channel / 255;
  return srgb <= 0.04045 ? srgb / 12.92 : ((srgb + 0.055) / 1.055) ** 2.4;
}

/** WCAG 2.x relative luminance of a six-digit hex colour. */
export function relativeLuminance(hex: string): number {
  const { red, green, blue } = parseHex(hex);
  return 0.2126 * linearChannel(red) + 0.7152 * linearChannel(green) + 0.0722 * linearChannel(blue);
}

/** WCAG 2.x contrast ratio between two opaque six-digit hex colours, from 1 to 21. */
export function contrastRatio(first: string, second: string): number {
  const lighter = Math.max(relativeLuminance(first), relativeLuminance(second));
  const darker = Math.min(relativeLuminance(first), relativeLuminance(second));
  return (lighter + 0.05) / (darker + 0.05);
}
