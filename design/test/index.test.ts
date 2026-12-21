import { describe, expect, it } from 'vitest';

import { isSeedName, SEED_COLOURS } from '../src/index.js';

describe('SEED_COLOURS', () => {
  it('holds six-digit hex colours', () => {
    for (const colour of Object.values(SEED_COLOURS)) {
      expect(colour).toMatch(/^#[0-9A-F]{6}$/);
    }
  });

  it('starts with the brand and ember seeds', () => {
    expect(SEED_COLOURS.brand).toBe('#1F8A70');
    expect(SEED_COLOURS.ember).toBe('#FF8A3D');
  });
});

describe('isSeedName', () => {
  it('accepts a seed name', () => {
    expect(isSeedName('brand')).toBe(true);
    expect(isSeedName('ember')).toBe(true);
  });

  it('rejects anything else', () => {
    expect(isSeedName('purple')).toBe(false);
    expect(isSeedName('toString')).toBe(false);
  });
});
