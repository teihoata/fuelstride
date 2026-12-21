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
