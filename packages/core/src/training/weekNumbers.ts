/**
 * Plan weeks count from 1. Plans generated before this was enforced were stored counting from 0;
 * this renumbers those and leaves every other plan as it is.
 */
export function numberPlanWeeksFromOne<Week extends { index: number }>(
  weeks: readonly Week[],
): Week[] {
  const offset = weeks[0]?.index === 0 ? 1 : 0;
  return weeks.map((week) => ({ ...week, index: week.index + offset }));
}
