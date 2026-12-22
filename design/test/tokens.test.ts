import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';

import {
  DATA_COLOURS,
  FIELD_NAMES,
  FIELD_ON,
  FIELD_SCRIM,
  FIELDS,
  FIXED_SEEDS,
  GLYPHS,
  GLYPH_NAMES,
  MOTION,
  ROLE_NAMES,
  SCALLOP,
  SEED_ALIASES,
  SEED_COLOURS,
  SEED_NAMES,
  SHAPE,
  SPACING,
  TEXT_WIDTHS,
  TYPE_SCALE,
} from '../src/index.js';

const HEX = /^#[0-9A-F]{6}$/;

describe('seeds', () => {
  it('offers the five selectable Stride seeds and keeps ember as an alias', () => {
    expect(SEED_NAMES).toEqual(['brand', 'ocean', 'violet', 'rose', 'gold']);
    expect(Object.keys(SEED_COLOURS).sort()).toEqual([...SEED_NAMES].sort());
    expect(SEED_ALIASES).toEqual({ ember: 'gold' });
    expect(FIXED_SEEDS).toEqual({ dusk: '#6C4DF4', fuel: '#FF6B2C' });
  });

  it('uses unique six-digit uppercase hex colours', () => {
    const values = Object.values(SEED_COLOURS);
    for (const colour of values) {
      expect(colour).toMatch(HEX);
    }
    expect(new Set(values).size).toBe(values.length);
  });
});

describe('shape and spacing', () => {
  it('uses the radii and scallop parameters from the design language', () => {
    expect(SHAPE).toEqual({ xs: 8, sm: 12, md: 16, lg: 28, xl: 40, full: 999 });
    expect(SCALLOP).toEqual({ lobes: 12, depth: 0.12 });
    expect(SCALLOP.depth).toBeGreaterThan(0);
    expect(SCALLOP.depth).toBeLessThan(0.5);
  });

  it('uses the 4-point spacing scale with 64 and the shared layout gaps', () => {
    expect([
      SPACING.xs,
      SPACING.sm,
      SPACING.md,
      SPACING.lg,
      SPACING.xl,
      SPACING.xxl,
      SPACING.xxxl,
      SPACING.xxxxl,
    ]).toEqual([4, 8, 12, 16, 24, 32, 48, 64]);
    expect([SPACING.screenGutter, SPACING.cardPadding, SPACING.cardGap]).toEqual([20, 20, 12]);
  });
});

describe('type scale and motion', () => {
  it('has the Material 3 scale with heavier headings', () => {
    for (const family of ['display', 'headline', 'title', 'body', 'label']) {
      for (const size of ['Large', 'Medium', 'Small']) {
        expect(TYPE_SCALE[`${family}${size}` as keyof typeof TYPE_SCALE]).toBeDefined();
      }
    }
    for (const size of ['Large', 'Medium', 'Small']) {
      expect(TYPE_SCALE[`display${size}` as keyof typeof TYPE_SCALE].weight).toBe(700);
      expect(TYPE_SCALE[`headline${size}` as keyof typeof TYPE_SCALE].weight).toBe(700);
      expect(TYPE_SCALE[`title${size}` as keyof typeof TYPE_SCALE].weight).toBe(600);
      expect(TYPE_SCALE[`body${size}` as keyof typeof TYPE_SCALE].weight).toBe(400);
      expect(TYPE_SCALE[`label${size}` as keyof typeof TYPE_SCALE].weight).toBe(600);
    }
  });

  it('adds the version 2 display styles with width and tracking', () => {
    expect(Object.keys(TYPE_SCALE)).toHaveLength(19);
    expect(TYPE_SCALE.hero).toMatchObject({
      size: 96,
      lineHeight: 92,
      weight: 800,
      width: 'expanded',
      uppercase: false,
    });
    expect(TYPE_SCALE.heroSmall).toMatchObject({
      size: 72,
      lineHeight: 70,
      weight: 800,
      width: 'expanded',
      uppercase: false,
    });
    expect(TYPE_SCALE.statement).toMatchObject({
      size: 40,
      lineHeight: 42,
      weight: 800,
      width: 'expanded',
      uppercase: false,
    });
    expect(TYPE_SCALE.eyebrow).toMatchObject({
      size: 12,
      lineHeight: 16,
      letterSpacing: 0.96,
      weight: 700,
      width: 'normal',
      uppercase: true,
    });
    for (const style of Object.values(TYPE_SCALE)) {
      expect(style.size).toBeGreaterThan(0);
      expect(style.lineHeight).toBeGreaterThan(0);
      expect(TEXT_WIDTHS).toContain(style.width);
      expect([400, 600, 700, 800]).toContain(style.weight);
    }
  });

  it('defines the four shared springs including the bouncy spatial spring', () => {
    expect(MOTION.spatial.fast).toEqual({ dampingRatio: 0.9, stiffness: 1400 });
    expect(MOTION.spatial.default).toEqual({ dampingRatio: 0.9, stiffness: 700 });
    expect(MOTION.spatial.bouncy).toEqual({ dampingRatio: 0.6, stiffness: 400 });
    expect(MOTION.effects.default).toEqual({ dampingRatio: 1, stiffness: 1600 });
  });
});

describe('data colours', () => {
  it('defines heart-rate zones 1 to 5, sleep stages and macros as light and dark tones', () => {
    expect(Object.keys(DATA_COLOURS.heartRateZones)).toEqual([
      'zone1',
      'zone2',
      'zone3',
      'zone4',
      'zone5',
    ]);
    expect(Object.keys(DATA_COLOURS.sleepStages)).toEqual(['awake', 'light', 'deep', 'rem']);
    expect(Object.keys(DATA_COLOURS.macros)).toEqual(['protein', 'carbs', 'fat']);
    for (const token of [
      ...Object.values(DATA_COLOURS.heartRateZones),
      ...Object.values(DATA_COLOURS.sleepStages),
      ...Object.values(DATA_COLOURS.macros),
      ...Object.values(DATA_COLOURS.aisles),
    ]) {
      expect(token.light).toMatch(HEX);
      expect(token.dark).toMatch(HEX);
    }
  });

  it('gives every aisle in the core enum exactly one colour', () => {
    const source = readFileSync(
      fileURLToPath(new URL('../../packages/core/src/schemas/grocery.ts', import.meta.url)),
      'utf8',
    );
    const block = /export const AISLES = \[([\s\S]*?)\] as const/.exec(source)?.[1] ?? '';
    const coreAisles = [...block.matchAll(/'([^']+)'/g)].map((match) => match[1]);
    expect(coreAisles.length).toBeGreaterThan(0);
    expect(Object.keys(DATA_COLOURS.aisles)).toEqual(coreAisles);
  });
});

describe('energy fields', () => {
  it('defines four colours per light and dark field and white onField', () => {
    expect(FIELD_NAMES).toEqual(['stride', 'fuel', 'dusk', 'dawn']);
    expect(FIELD_ON).toBe('#FFFFFF');
    for (const name of FIELD_NAMES) {
      const field = FIELDS[name];
      expect(field.light).toHaveLength(4);
      expect(field.dark).toHaveLength(4);
      expect(field.onField).toBe('#FFFFFF');
      for (const colour of [...field.light, ...field.dark]) {
        expect(colour).toMatch(HEX);
      }
    }
    expect(FIELD_SCRIM.color).toBe('#000000');
    expect(FIELD_SCRIM.topOpacity).toBe(0);
    expect(FIELD_SCRIM.bottomOpacity).toBeGreaterThan(0);
    expect(FIELD_SCRIM.bottomOpacity).toBeLessThanOrEqual(0.35);
    expect(FIELD_SCRIM.opacity).toBe(FIELD_SCRIM.bottomOpacity);
  });
});

describe('glyphs', () => {
  it('defines outline and filled path data for the five tabs and the app mark', () => {
    expect(GLYPH_NAMES).toEqual(['today', 'train', 'fuel', 'shop', 'coach', 'appMark']);
    for (const name of GLYPH_NAMES) {
      const glyph = GLYPHS[name];
      expect(glyph.outline.length).toBeGreaterThan(0);
      expect(glyph.filled.length).toBeGreaterThan(0);
      for (const path of [...glyph.outline, ...glyph.filled]) {
        expect(path).toMatch(/^M/);
        expect(path).toMatch(/[0-9Z]$/);
        expect(path).not.toMatch(/[^MLCQZ0-9.\- ]/);
        const raw = path
          .replace(/[MLCQZ]/g, ' ')
          .trim()
          .split(/\s+/)
          .map(Number);
        expect(raw.length % 2).toBe(0);
        for (const value of raw) {
          expect(Number.isFinite(value)).toBe(true);
          expect(value).toBeGreaterThanOrEqual(0);
          expect(value).toBeLessThanOrEqual(24);
        }
      }
    }
  });

  it('uses the same double chevron for the app mark as Train', () => {
    expect(GLYPHS.appMark.outline).toEqual(GLYPHS.train.outline);
    expect(GLYPHS.appMark.filled).toEqual(GLYPHS.train.filled);
  });
});

describe('roles', () => {
  it('lists every role from the design language once', () => {
    expect(ROLE_NAMES).toHaveLength(29);
    expect(new Set(ROLE_NAMES).size).toBe(ROLE_NAMES.length);
    for (const role of [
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
    ] as const) {
      expect(ROLE_NAMES).toContain(role);
    }
  });
});
