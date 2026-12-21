import { describe, expect, it } from 'vitest';

import {
  DEFAULT_MATCH_CONFIDENCE,
  matchName,
  matchObservation,
  normalizeNameTokens,
} from '../src/grocery/matching.js';

describe('normalizeNameTokens', () => {
  const cases: { name: string; brand?: string; expected: string[] }[] = [
    { name: 'Rolled Oats', expected: ['rolled', 'oat'] },
    { name: 'Harraways Rolled Oats 1kg', brand: 'Harraways', expected: ['rolled', 'oat'] },
    { name: 'Harraways Rolled Oats', brand: 'Harraways', expected: ['rolled', 'oat'] },
    { name: '2 x 400g cans Chopped Tomatoes', expected: ['chopped', 'tomato'] },
    { name: 'Eggs (size 7)', expected: ['egg', 'size'] },
    { name: 'Eggs six pack', expected: ['egg', 'six'] },
    { name: 'Kūmara', expected: ['kumara'] },
    { name: 'Citrus', expected: ['citrus'] },
    { name: 'Glass noodle', expected: ['glass', 'noodle'] },
    { name: 'Chicken & leek', expected: ['chicken', 'leek'] },
    { name: 'The milk of a cow', expected: ['milk', 'cow'] },
    { name: 'Egg egg EGG', expected: ['egg'] },
    { name: 'Milk 2L bottle', brand: '', expected: ['milk'] },
    { name: '  500g  ', expected: [] },
  ];

  for (const { name, brand, expected } of cases) {
    it(`normalises "${name}"${brand === undefined ? '' : ` with brand "${brand}"`}`, () => {
      expect(normalizeNameTokens(name, brand)).toEqual(expected);
    });
  }
});

describe('matchName', () => {
  const cases: {
    ingredient: string;
    observation: { name: string; brand?: string };
    expected: number;
  }[] = [
    {
      ingredient: 'Rolled oats',
      observation: { name: 'Harraways Rolled Oats 1kg', brand: 'Harraways' },
      expected: 1,
    },
    { ingredient: 'Eggs', observation: { name: 'Egg 12 pack' }, expected: 1 },
    {
      ingredient: 'Chicken breast',
      observation: { name: 'Chicken breast fillets' },
      expected: 0.667,
    },
    { ingredient: 'Milk', observation: { name: 'Coconut milk' }, expected: 0.5 },
    { ingredient: 'Bananas', observation: { name: 'Apples' }, expected: 0 },
    { ingredient: '   ', observation: { name: '   ' }, expected: 0 },
    { ingredient: 'kūmara', observation: { name: 'Kumara' }, expected: 1 },
    { ingredient: 'Tomato', observation: { name: 'Tomatoes 500g' }, expected: 1 },
    { ingredient: 'Berries', observation: { name: 'Mixed berry punnet' }, expected: 0.5 },
  ];

  for (const { ingredient, observation, expected } of cases) {
    it(`scores "${ingredient}" against "${observation.name}" as ${String(expected)}`, () => {
      expect(matchName(ingredient, observation).confidence).toBe(expected);
    });
  }

  it('returns the matched tokens and both token sets', () => {
    const result = matchName('Chicken breast', { name: 'Chicken breast fillets' });
    expect(result.ingredientTokens).toEqual(['chicken', 'breast']);
    expect(result.observationTokens).toEqual(['chicken', 'breast', 'fillet']);
    expect(result.matchedTokens).toEqual(['chicken', 'breast']);
  });

  it('matches a full price observation and exposes the default threshold', () => {
    const result = matchObservation('Oats', {
      name: 'Harraways Oats 1kg',
      brand: 'Harraways',
    });
    expect(result.confidence).toBe(1);
    expect(DEFAULT_MATCH_CONFIDENCE).toBe(0.5);
  });
});
