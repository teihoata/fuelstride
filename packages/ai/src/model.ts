/**
 * The Claude model used when the operator has not set one. `docs/ARCHITECTURE.md` §6 makes it
 * overridable with `FUELSTRIDE_AI_MODEL`.
 */
export const DEFAULT_AI_MODEL = 'claude-opus-5-5';

/** The configured model, falling back to {@link DEFAULT_AI_MODEL} when it is missing or blank. */
export function resolveAiModel(configured?: string): string {
  const trimmed = configured?.trim();
  if (!trimmed) {
    return DEFAULT_AI_MODEL;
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
