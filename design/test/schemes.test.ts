import { describe, expect, it } from 'vitest';

import {
  buildScheme,
  buildSchemes,
  compositeHex,
  contrastRatio,
  DATA_COLOURS,
  FIELDS,
  FIELD_NAMES,
  FIELD_SCRIM,
  FIXED_SEEDS,
  GENERATED_SEED_NAMES,
  GRAPHIC_CONTRAST_PAIRS,
  hueDistance,
  relativeLuminance,
  ROLE_NAMES,
  SEED_COLOURS,
  SEED_NAMES,
  TEXT_CONTRAST_PAIRS,
} from '../src/index.js';

const HEX = /^#[0-9A-F]{6}$/;
const SURFACE_ROLES = [
  'surface',
  'surfaceContainerLowest',
  'surfaceContainerLow',
  'surfaceContainer',
  'surfaceContainerHigh',
  'surfaceContainerHighest',
] as const;

describe('buildScheme', () => {
  it('builds every role as an uppercase six-digit hex colour', () => {
    const scheme = buildScheme(SEED_COLOURS.brand, false);
    expect(Object.keys(scheme)).toEqual([...ROLE_NAMES]);
    for (const value of Object.values(scheme)) {
      expect(value).toMatch(HEX);
    }
  });

  it('is deterministic', () => {
    expect(buildScheme(SEED_COLOURS.ocean, true)).toEqual(buildScheme(SEED_COLOURS.ocean, true));
    expect(buildSchemes().brand.light).toEqual(buildScheme(SEED_COLOURS.brand, false));
  });

  it('uses ink dark surfaces and warm paper light surfaces', () => {
    const schemes = buildSchemes();
    expect(schemes.brand.light.surface).toBe('#FBF6EE');
    expect(schemes.brand.light.surfaceContainerHighest).toBe('#EDE6DA');
    expect(schemes.brand.dark.surface).toBe('#0A0F0D');
    expect(schemes.brand.dark.surfaceContainerHighest).toBe('#1C2420');
  });

  it('gives each seed its own primary family and keeps aliases mapped', () => {
    const schemes = buildSchemes();
    expect(Object.keys(schemes)).toEqual([...GENERATED_SEED_NAMES]);
    const primaries = SEED_NAMES.map((seed) => schemes[seed].light.primary);
    expect(new Set(primaries).size).toBe(SEED_NAMES.length);
    expect(schemes.ember.light).toEqual(schemes.gold.light);
    expect(schemes.ember.dark).toEqual(schemes.gold.dark);
    expect(schemes.brand.light.primaryContainer).toBe(SEED_COLOURS.brand);
    expect(schemes.brand.light.secondaryContainer).toBe(FIXED_SEEDS.dusk);
    expect(schemes.brand.light.tertiaryContainer).toBe(FIXED_SEEDS.fuel);
  });

  it('keeps primary, secondary and tertiary recognisably close to their seeds', () => {
    const schemes = buildSchemes();
    for (const seed of SEED_NAMES) {
      for (const mode of ['light', 'dark'] as const) {
        const scheme = schemes[seed][mode];
        expect(hueDistance(scheme.primary, SEED_COLOURS[seed])).toBeLessThan(8);
        expect(hueDistance(scheme.primaryContainer, SEED_COLOURS[seed])).toBeLessThan(8);
        expect(hueDistance(scheme.secondary, FIXED_SEEDS.dusk)).toBeLessThan(8);
        expect(hueDistance(scheme.secondaryContainer, FIXED_SEEDS.dusk)).toBeLessThan(8);
        expect(hueDistance(scheme.tertiary, FIXED_SEEDS.fuel)).toBeLessThan(8);
        expect(hueDistance(scheme.tertiaryContainer, FIXED_SEEDS.fuel)).toBeLessThan(8);
      }
    }
  });
});

describe('contrast helpers', () => {
  it('computes WCAG luminance and contrast', () => {
    expect(relativeLuminance('#000000')).toBe(0);
    expect(relativeLuminance('#FFFFFF')).toBeCloseTo(1, 5);
    expect(contrastRatio('#000000', '#FFFFFF')).toBeCloseTo(21, 5);
    expect(contrastRatio('#FFFFFF', '#000000')).toBeCloseTo(21, 5);
    expect(contrastRatio('#1F8A70', '#1F8A70')).toBeCloseTo(1, 5);
  });

  it('composites a scrim over a colour', () => {
    expect(compositeHex('#000000', 0, '#FFFFFF')).toBe('#FFFFFF');
    expect(compositeHex('#000000', 1, '#FFFFFF')).toBe('#000000');
    expect(compositeHex('#000000', 0.5, '#FFFFFF')).toBe('#808080');
  });

  it('rejects malformed hex colours and opacities', () => {
    expect(() => relativeLuminance('#12345')).toThrow(/six-digit hex/);
    expect(() => contrastRatio('1F8A70', '#FFFFFF')).toThrow(/six-digit hex/);
    expect(() => compositeHex('#000000', 1.5, '#FFFFFF')).toThrow(/opacity/);
    expect(() => compositeHex('#000000', -0.1, '#FFFFFF')).toThrow(/opacity/);
    expect(hueDistance('#6C4DF4', '#FF6B2C')).toBeLessThan(120);
    expect(hueDistance('#FF6B2C', '#6C4DF4')).toBeLessThan(120);
  });
});

describe('generated schemes', () => {
  const schemes = buildSchemes();
  const failures: string[] = [];

  function check(
    seed: (typeof GENERATED_SEED_NAMES)[number],
    mode: 'light' | 'dark',
    foreground: string,
    background: string,
    minimum: number,
  ): void {
    const ratio = contrastRatio(foreground, background);
    if (ratio < minimum) {
      failures.push(
        `${seed} ${mode}: ${foreground} on ${background} is ${ratio.toFixed(2)}:1, needs ${String(minimum)}:1`,
      );
    }
  }

  for (const seed of GENERATED_SEED_NAMES) {
    for (const mode of ['light', 'dark'] as const) {
      const scheme = schemes[seed][mode];
      for (const pair of TEXT_CONTRAST_PAIRS) {
        check(seed, mode, scheme[pair.foreground], scheme[pair.background], 4.5);
      }
      for (const pair of GRAPHIC_CONTRAST_PAIRS) {
        check(seed, mode, scheme[pair.foreground], scheme[pair.background], 3);
      }
      for (const token of [
        ...Object.values(DATA_COLOURS.heartRateZones),
        ...Object.values(DATA_COLOURS.sleepStages),
        ...Object.values(DATA_COLOURS.macros),
        ...Object.values(DATA_COLOURS.aisles),
      ]) {
        for (const surface of SURFACE_ROLES) {
          check(seed, mode, token[mode], scheme[surface], 3);
        }
      }
    }
  }

  it('meets 4.5:1 for every text pair and 3:1 for every graphic pair and data colour', () => {
    expect(failures).toEqual([]);
    expect(TEXT_CONTRAST_PAIRS.length).toBeGreaterThanOrEqual(21);
    expect(GRAPHIC_CONTRAST_PAIRS.length).toBeGreaterThanOrEqual(30);
  });

  it('keeps field text readable over deep, mid, vivid and puts no text on the highlight', () => {
    const fieldFailures: string[] = [];
    for (const name of FIELD_NAMES) {
      const field = FIELDS[name];
      for (const mode of ['light', 'dark'] as const) {
        const [deep, mid, vivid] = field[mode];
        const pairs = [
          ['deep', deep, 4.5],
          ['mid', mid, 4.5],
          [
            'vivid with scrim',
            compositeHex(FIELD_SCRIM.color, FIELD_SCRIM.bottomOpacity, vivid),
            3,
          ],
        ] as const;
        for (const [label, background, minimum] of pairs) {
          const ratio = contrastRatio(field.onField, background);
          if (ratio < minimum) {
            fieldFailures.push(
              `${name} ${mode} ${label}: ${field.onField} on ${background} is ${ratio.toFixed(2)}:1, needs ${String(minimum)}:1`,
            );
          }
        }
      }
    }
    expect(fieldFailures).toEqual([]);
  });
});
