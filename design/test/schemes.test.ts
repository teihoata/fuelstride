import { describe, expect, it } from 'vitest';

import {
  buildScheme,
  buildSchemes,
  contrastRatio,
  DATA_COLOURS,
  GRAPHIC_CONTRAST_PAIRS,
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

  it('gives each seed its own scheme', () => {
    const schemes = buildSchemes();
    const primaries = SEED_NAMES.map((seed) => schemes[seed].light.primary);
    expect(new Set(primaries).size).toBe(SEED_NAMES.length);
    expect(schemes).toHaveProperty('gold.dark.inverseOnSurface');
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

  it('rejects malformed hex colours', () => {
    expect(() => relativeLuminance('#12345')).toThrow(/six-digit hex/);
    expect(() => contrastRatio('1F8A70', '#FFFFFF')).toThrow(/six-digit hex/);
  });
});

describe('generated schemes', () => {
  const schemes = buildSchemes();
  const failures: string[] = [];

  function check(
    seed: (typeof SEED_NAMES)[number],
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

  for (const seed of SEED_NAMES) {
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
});
