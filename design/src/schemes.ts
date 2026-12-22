import { argbFromHex, hexFromArgb, Hct, SchemeFidelity } from '@material/material-color-utilities';

import {
  FIXED_SEEDS,
  GENERATED_SEED_NAMES,
  INK,
  PAPER,
  resolveSeed,
  SEED_COLOURS,
  type ColorRole,
  type GeneratedSeedName,
} from './tokens.js';

/** A Material 3 colour scheme as six-digit uppercase hex values, keyed by role. */
export type ColorSchemeHex = Record<ColorRole, string>;

export interface SchemePair {
  readonly light: ColorSchemeHex;
  readonly dark: ColorSchemeHex;
}

export type SchemesBySeed = Record<GeneratedSeedName, SchemePair>;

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
 * Builds the Material 3 light or dark scheme for one Stride seed.
 *
 * Each energy family is generated from its own seed with the Fidelity variant and assembled into
 * one scheme: Stride drives `primary`, Dusk drives `secondary` and Fuel drives `tertiary`. The
 * families are the Fidelity primary family of their own seed, so the container carries the seed
 * itself, not a greyed tonal cousin. Surfaces come from the ink or warm paper palette in §1.2.
 */
export function buildScheme(seedHex: string, dark: boolean): ColorSchemeHex {
  const stride = new SchemeFidelity(Hct.fromInt(argbFromHex(seedHex)), dark, 0);
  const dusk = new SchemeFidelity(Hct.fromInt(argbFromHex(FIXED_SEEDS.dusk)), dark, 0);
  const fuel = new SchemeFidelity(Hct.fromInt(argbFromHex(FIXED_SEEDS.fuel)), dark, 0);
  const surfaces = dark ? INK : PAPER;
  return {
    primary: formatHex(stride.primary),
    onPrimary: formatHex(stride.onPrimary),
    primaryContainer: formatHex(stride.primaryContainer),
    onPrimaryContainer: formatHex(stride.onPrimaryContainer),
    secondary: formatHex(dusk.primary),
    onSecondary: formatHex(dusk.onPrimary),
    secondaryContainer: formatHex(dusk.primaryContainer),
    onSecondaryContainer: formatHex(dusk.onPrimaryContainer),
    tertiary: formatHex(fuel.primary),
    onTertiary: formatHex(fuel.onPrimary),
    tertiaryContainer: formatHex(fuel.primaryContainer),
    onTertiaryContainer: formatHex(fuel.onPrimaryContainer),
    error: formatHex(stride.error),
    onError: formatHex(stride.onError),
    errorContainer: formatHex(stride.errorContainer),
    onErrorContainer: formatHex(stride.onErrorContainer),
    ...surfaces,
  };
}

/** Builds light and dark schemes for every generated seed, in version 1 display order. */
export function buildSchemes(): SchemesBySeed {
  const entries = GENERATED_SEED_NAMES.map((seed) => {
    const colour = SEED_COLOURS[resolveSeed(seed)];
    return [
      seed,
      {
        light: buildScheme(colour, false),
        dark: buildScheme(colour, true),
      },
    ] as const;
  });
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

/** Composites a translucent overlay colour over an opaque base colour, in sRGB. */
export function compositeHex(overlay: string, opacity: number, base: string): string {
  if (opacity < 0 || opacity > 1) {
    throw new Error(`Expected an opacity from 0 to 1, got ${String(opacity)}`);
  }
  const top = parseHex(overlay);
  const bottom = parseHex(base);
  const channel = (over: number, under: number): string =>
    Math.round(over * opacity + under * (1 - opacity))
      .toString(16)
      .padStart(2, '0')
      .toUpperCase();
  return `#${channel(top.red, bottom.red)}${channel(top.green, bottom.green)}${channel(top.blue, bottom.blue)}`;
}

/** Circular hue distance in degrees between two hex colours in HCT. */
export function hueDistance(first: string, second: string): number {
  const a = Hct.fromInt(argbFromHex(first)).hue;
  const b = Hct.fromInt(argbFromHex(second)).hue;
  const difference = Math.abs(a - b) % 360;
  return difference > 180 ? 360 - difference : difference;
}
