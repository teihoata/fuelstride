import type { PriceObservation } from '../schemas/grocery.js';

/** Tokenisation and matching shared by grocery list aggregation and price lookup. */
const PACKAGING_WORDS = new Set([
  'bag',
  'bags',
  'bottle',
  'bottles',
  'box',
  'boxes',
  'bunch',
  'bunches',
  'can',
  'cans',
  'carton',
  'cartons',
  'dozen',
  'ea',
  'each',
  'jar',
  'jars',
  'loaf',
  'loaves',
  'pack',
  'packet',
  'packets',
  'packs',
  'pk',
  'pkt',
  'punnet',
  'punnets',
  'tin',
  'tins',
]);

const MEASURE_WORDS = new Set(['g', 'kg', 'mg', 'ml', 'l']);

const STOP_WORDS = new Set(['a', 'an', 'and', 'for', 'in', 'of', 'the', 'with', 'x']);

const SIZE_TOKEN = /^\d+(?:[.,]\d+)?(?:g|kg|mg|ml|l|ea|each|pk|packs?|x)?$/;

function stemToken(token: string): string {
  if (token.length > 4 && token.endsWith('ies')) {
    return `${token.slice(0, -3)}y`;
  }
  if (token.length > 4 && token.endsWith('oes')) {
    return token.slice(0, -2);
  }
  if (token.length > 3 && token.endsWith('s') && !token.endsWith('ss') && !token.endsWith('us')) {
    return token.slice(0, -1);
  }
  return token;
}

function rawTokens(name: string): string[] {
  return name
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/&/g, ' and ')
    .split(/[^a-z0-9]+/)
    .filter((token) => token.length > 0);
}

function keepToken(token: string): boolean {
  if (SIZE_TOKEN.test(token) || MEASURE_WORDS.has(token) || STOP_WORDS.has(token)) {
    return false;
  }
  return !PACKAGING_WORDS.has(token);
}

/**
 * Normalise a product or ingredient name to comparable tokens. Sizes (for
 * example `500g`, `2L`, `6pk`), packaging words, common stop words and the
 * given brand are ignored. Tokens are singularised so `eggs` and `egg` match.
 */
export function normalizeNameTokens(name: string, brand?: string): string[] {
  const brandTokens = new Set(
    brand === undefined || brand.trim() === ''
      ? []
      : rawTokens(brand).flatMap((token) => [stemToken(token), token]),
  );
  const tokens: string[] = [];
  for (const token of rawTokens(name)) {
    if (!keepToken(token)) {
      continue;
    }
    const stemmed = stemToken(token);
    if (brandTokens.has(token) || brandTokens.has(stemmed)) {
      continue;
    }
    if (!tokens.includes(stemmed)) {
      tokens.push(stemmed);
    }
  }
  return tokens;
}

export interface MatchableName {
  name: string;
  brand?: string | undefined;
}

export interface NameMatch {
  /** Jaccard similarity of the normalised token sets, from 0 to 1. */
  confidence: number;
  ingredientTokens: string[];
  observationTokens: string[];
  matchedTokens: string[];
}

/** Default minimum confidence for treating an observation as the same item. */
export const DEFAULT_MATCH_CONFIDENCE = 0.5;

/**
 * Match an ingredient name against a price observation's name and optional
 * brand. Names that normalise to the same tokens have confidence 1; otherwise
 * confidence is the Jaccard overlap of their tokens, rounded to three places.
 */
export function matchName(ingredientName: string, observation: MatchableName): NameMatch {
  const ingredientTokens = normalizeNameTokens(ingredientName);
  const observationTokens = normalizeNameTokens(observation.name, observation.brand);
  const observationSet = new Set(observationTokens);
  const matchedTokens = ingredientTokens.filter((token) => observationSet.has(token));
  const union = new Set([...ingredientTokens, ...observationTokens]);
  const confidence =
    union.size === 0 ? 0 : Math.round((matchedTokens.length / union.size) * 1000) / 1000;
  return {
    confidence,
    ingredientTokens,
    observationTokens,
    matchedTokens,
  };
}

/** Match an ingredient or grocery item against a price observation. */
export function matchObservation(
  ingredientName: string,
  observation: Pick<PriceObservation, 'name' | 'brand'>,
): NameMatch {
  return matchName(ingredientName, {
    name: observation.name,
    brand: observation.brand,
  });
}
