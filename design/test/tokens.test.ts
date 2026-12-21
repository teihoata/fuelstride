import { describe, expect, it } from 'vitest';

import {
  DATA_COLOURS,
  MOTION,
  ROLE_NAMES,
  SEED_COLOURS,
  SEED_NAMES,
  SHAPE,
  SPACING,
  TYPE_SCALE,
} from '../src/index.js';

const HEX = /^#[0-9A-F]{6}$/;

describe('seeds', () => {
  it('offers the brand, ember and four more choices', () => {
    expect(SEED_NAMES).toHaveLength(6);
    expect(SEED_NAMES.slice(0, 2)).toEqual(['brand', 'ember']);
    expect(Object.keys(SEED_COLOURS).sort()).toEqual([...SEED_NAMES].sort());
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
  it('uses the radii from the design language', () => {
    expect([SHAPE.xs, SHAPE.sm, SHAPE.md, SHAPE.lg, SHAPE.full]).toEqual([8, 12, 16, 28, 999]);
  });

  it('uses the 4-point spacing scale and shared layout gaps', () => {
    expect([
      SPACING.xs,
      SPACING.sm,
      SPACING.md,
      SPACING.lg,
      SPACING.xl,
      SPACING.xxl,
      SPACING.xxxl,
    ]).toEqual([4, 8, 12, 16, 24, 32, 48]);
    expect([SPACING.screenGutter, SPACING.cardPadding, SPACING.cardGap]).toEqual([16, 16, 12]);
  });
});

describe('type scale and motion', () => {
  it('has the Material 3 scale with large, medium and small styles', () => {
    for (const family of ['display', 'headline', 'title', 'body', 'label']) {
      for (const size of ['Large', 'Medium', 'Small']) {
        expect(TYPE_SCALE[`${family}${size}` as keyof typeof TYPE_SCALE]).toBeDefined();
      }
    }
    expect(Object.keys(TYPE_SCALE)).toHaveLength(15);
    for (const style of Object.values(TYPE_SCALE)) {
      expect(style.size).toBeGreaterThan(0);
      expect(style.lineHeight).toBeGreaterThanOrEqual(style.size);
      expect([400, 500]).toContain(style.weight);
    }
  });

  it('defines the three shared springs', () => {
    expect(MOTION.spatial.fast).toEqual({ dampingRatio: 0.9, stiffness: 1400 });
    expect(MOTION.spatial.default).toEqual({ dampingRatio: 0.9, stiffness: 700 });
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
    ]) {
      expect(token.light).toMatch(HEX);
      expect(token.dark).toMatch(HEX);
    }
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
