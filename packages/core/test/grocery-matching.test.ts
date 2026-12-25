import { describe, expect, it } from 'vitest';

import {
  DEFAULT_MATCH_CONFIDENCE,
  matchName,
  matchNationalAverageName,
  matchObservation,
  NATIONAL_AVERAGE_ALIAS_CONFIDENCE,
  NATIONAL_AVERAGE_ALIASES,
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

describe('matchNationalAverageName', () => {
  it('matches singular, plural and case differences with confidence 1', () => {
    for (const [ingredient, average] of [
      ['Apple', 'Apples'],
      ['Avocado', 'Avocados'],
      ['Banana', 'Bananas'],
      ['Broccoli', 'Broccoli'],
      ['Courgette', 'Courgettes'],
      ['Cucumber', 'Cucumber'],
      ['Egg', 'Eggs'],
      ['Kumara', 'Kumara'],
      ['Tomato', 'Tomatoes'],
      ['Canned tomatoes', 'Canned tomatoes'],
    ]) {
      const match = matchNationalAverageName(ingredient ?? '', average ?? '');
      expect(match?.confidence, `${ingredient ?? ''} -> ${average ?? ''}`).toBe(1);
    }
  });

  it('refuses loose subset matches that would price the wrong product', () => {
    for (const [ingredient, average] of [
      ['Tomato', 'Canned tomato sauce'],
      ['Tomato', 'Tomato based pasta sauces'],
      ['Tomato', 'Canned tomatoes'],
      ['Apple', 'Apple based fruit juice'],
      ['Water', 'Soft drink'],
      ['Water', 'Bottled water'],
      ['Butter', 'Peanut butter'],
      ['Cream cheese', 'Cream'],
      ['Spaghetti', 'Canned spaghetti'],
      ['Black beans', 'Beans'],
      ['Kumara', 'Beans'],
      ['Milk', 'Coconut milk'],
      ['Pumpkin seeds', 'Pumpkin'],
      ['Chives', 'Fresh herbs (packaged and chilled)'],
    ]) {
      expect(
        matchNationalAverageName(ingredient ?? '', average ?? ''),
        `${ingredient ?? ''} -> ${average ?? ''}`,
      ).toBeUndefined();
    }
  });

  it('uses the small explicit alias table where the Stats NZ name differs', () => {
    expect(NATIONAL_AVERAGE_ALIASES.length).toBeLessThanOrEqual(15);
    for (const alias of NATIONAL_AVERAGE_ALIASES) {
      expect(
        matchNationalAverageName(alias.ingredient, alias.average)?.confidence,
        `${alias.ingredient} -> ${alias.average}`,
      ).toBe(NATIONAL_AVERAGE_ALIAS_CONFIDENCE);
    }
    expect(matchNationalAverageName('Butter', 'Salted butter')?.confidence).toBe(0.9);
    expect(matchNationalAverageName('Milk', 'Standard homogenised milk')?.confidence).toBe(0.9);
    expect(
      matchNationalAverageName('Wholegrain bread', 'Sliced wholegrain bread')?.confidence,
    ).toBe(0.9);
    expect(matchNationalAverageName('Red capsicum', 'Capsicum')?.confidence).toBe(0.9);
    expect(matchNationalAverageName('Mixed berries', 'Frozen berries')?.confidence).toBe(0.9);
    expect(matchNationalAverageName('Honey', 'Clover creamed honey')?.confidence).toBe(0.9);
    expect(matchNationalAverageName('Peanuts', 'Salted blanched peanuts')?.confidence).toBe(0.9);
    expect(matchNationalAverageName('Salad greens', 'Packaged leaf salad')?.confidence).toBe(0.9);
    expect(matchNationalAverageName('Green-lipped mussels', 'Live mussels')?.confidence).toBe(0.9);
    expect(NATIONAL_AVERAGE_ALIAS_CONFIDENCE).toBe(0.9);
  });

  it('returns undefined for empty names', () => {
    expect(matchNationalAverageName('   ', 'Apples')).toBeUndefined();
    expect(matchNationalAverageName('Apple', '   ')).toBeUndefined();
  });
});
