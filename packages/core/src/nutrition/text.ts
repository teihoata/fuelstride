/** Lowercase, strip accents/diacritics and collapse punctuation to spaces. */
export function normalizeText(value: string): string {
  return value
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * Whole-word/phrase match on normalised text, allowing a simple plural
 * (`onion` matches `onions`, `tomato` matches `tomatoes`) without matching
 * inside longer words (`pea` does not match `peanuts`).
 */
export function containsPhrase(text: string, phrase: string): boolean {
  const normalisedText = normalizeText(text);
  const tokens = normalizeText(phrase)
    .split(' ')
    .filter((token) => token !== '');
  if (tokens.length === 0) {
    return false;
  }
  const pattern = tokens
    .map((token, index) =>
      index === tokens.length - 1 ? `${escapeRegExp(token)}(?:s|es)?` : escapeRegExp(token),
    )
    .join(' ');
  return new RegExp(`(?:^| )${pattern}(?=$| )`).test(normalisedText);
}

/**
 * Remove plant-based "milk" and "peanut butter" phrases so they do not trigger
 * dairy allergen or dairy pattern checks.
 */
export function stripDairyLookalikes(normalisedText: string): string {
  return normalisedText
    .replace(/\b(?:coconut|soy|soya|almond|oat|rice|cashew|hemp|pea)\s+milk\b/g, ' ')
    .replace(/\bpeanut butter\b/g, ' ')
    .replace(/\bbutter beans?\b/g, ' ');
}
