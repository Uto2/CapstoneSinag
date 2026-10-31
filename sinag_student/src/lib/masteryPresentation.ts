export type MasteryStatus = 'not_assessed' | 'learning' | 'mastered';

/** Old cached payloads without a status cannot distinguish zero from unassessed. */
export function masteryPresentation(probability: unknown, status?: string) {
  const known = (status === 'learning' || status === 'mastered') &&
    typeof probability === 'number' && Number.isFinite(probability) && probability >= 0 && probability <= 1;
  const value = known ? probability as number : null;
  return {
    probability: value,
    percent: value === null ? null : Math.round(value * 100),
    label: value === null ? (status === 'not_assessed' ? 'Not assessed' : 'Mastery unavailable') : `${Math.round(value * 100)}%`,
    mastered: value !== null && value >= 0.95,
  };
}
