/**
 * The Claude model used when the operator has not set one. `docs/ARCHITECTURE.md` §6 makes it
 * overridable with `FUELSTRIDE_AI_MODEL`.
 */
export const DEFAULT_AI_MODEL = 'claude-opus-5-5';

/** The configured Claude model, falling back to {@link DEFAULT_AI_MODEL} when missing or blank. */
export function resolveAiModel(configured?: string): string {
  const trimmed = configured?.trim();
  if (!trimmed) {
    return DEFAULT_AI_MODEL;
  }
  return trimmed;
}

/**
 * The Gemini model used when the operator has not set one.
 *
 * Checked 22/12/2026 against Google's Gemini API model documentation
 * (https://ai.google.dev/gemini-api/docs/models and
 * https://ai.google.dev/gemini-api/docs/latest-model): `gemini-helium` is the current stable
 * general-purpose model (generally available since 18/12/2026). `FUELSTRIDE_GEMINI_MODEL`
 * overrides it.
 */
export const DEFAULT_GEMINI_MODEL = 'gemini-helium';

/** The configured Gemini model, falling back to {@link DEFAULT_GEMINI_MODEL} when blank. */
export function resolveGeminiModel(configured?: string): string {
  const trimmed = configured?.trim();
  if (!trimmed) {
    return DEFAULT_GEMINI_MODEL;
  }
  return trimmed;
}

/** Effort levels accepted by `output_config.effort` (Claude structured outputs documentation). */
export const AI_EFFORTS = ['low', 'medium', 'high', 'xhigh', 'max'] as const;
export type AiEffort = (typeof AI_EFFORTS)[number];

/**
 * The effort sent explicitly on every request when the operator has not set one. High is a
 * deliberate default for plans: patient enough for multi-week reasoning without the cost of max.
 */
export const DEFAULT_AI_EFFORT: AiEffort = 'high';

/** Resolve and validate the configured effort; blank falls back to {@link DEFAULT_AI_EFFORT}. */
export function resolveAiEffort(configured?: string): AiEffort {
  const trimmed = configured?.trim();
  if (!trimmed) {
    return DEFAULT_AI_EFFORT;
  }
  if ((AI_EFFORTS as readonly string[]).includes(trimmed)) {
    return trimmed as AiEffort;
  }
  throw new RangeError(
    `Unsupported AI effort "${trimmed}". Expected one of: ${AI_EFFORTS.join(', ')}`,
  );
}
