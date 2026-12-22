import { describe, expect, it } from 'vitest';

import {
  isGeneratedSeedName,
  isSeedName,
  resolveSeed,
  SEED_ALIASES,
  SEED_COLOURS,
} from '../src/index.js';

describe('SEED_COLOURS', () => {
  it('holds six-digit hex colours', () => {
    for (const colour of Object.values(SEED_COLOURS)) {
      expect(colour).toMatch(/^#[0-9A-F]{6}$/);
    }
  });

  it('starts with the electric green brand seed', () => {
    expect(SEED_COLOURS.brand).toBe('#00C48C');
    expect(SEED_COLOURS.ocean).toBe('#2A6FDB');
  });
});

describe('seed names', () => {
  it('accepts the five selectable seed names', () => {
    for (const seed of ['brand', 'ocean', 'violet', 'rose', 'gold']) {
      expect(isSeedName(seed)).toBe(true);
    }
  });

  it('rejects unknown names and version 1 aliases as selectable seeds', () => {
    expect(isSeedName('ember')).toBe(false);
    expect(isSeedName('purple')).toBe(false);
    expect(isSeedName('toString')).toBe(false);
  });

  it('keeps the version 1 ember seed working through an alias', () => {
    expect(SEED_ALIASES).toEqual({ ember: 'gold' });
    expect(isGeneratedSeedName('ember')).toBe(true);
    expect(isGeneratedSeedName('purple')).toBe(false);
    expect(resolveSeed('ember')).toBe('gold');
    expect(resolveSeed('rose')).toBe('rose');
  });
});
