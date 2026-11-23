export type MasteryStatus = 'not_assessed' | 'learning' | 'mastered';

export type SkillStrength = 'new' | 'learning' | 'strong' | 'mastered';
export type SkillStrengthLabel = 'New' | 'Learning' | 'Strong' | 'Mastered';

export const BKT_MASTERY_TARGET = 0.95;

export interface MasteryPresentationResult {
  probability: number | null;
  percent: number | null;
  label: string;
  mastered: boolean;
  strength: SkillStrength;
  strengthLabel: SkillStrengthLabel;
  strengthPipCount: 1 | 2 | 3 | 4;
}

/**
 * Maps Bayesian Knowledge Tracing (BKT) probability to student-friendly
 * 4-tier strength words: New / Learning / Strong / Mastered.
 *
 * - New (1 pip): Not assessed yet or score unavailable
 * - Learning (2 pips): < 60%
 * - Strong (3 pips): >= 60% while backend mastery requirements remain unmet
 * - Mastered (4 pips): >= 95% and confirmed by the backend
 */
export function masteryPresentation(probability: unknown, status?: string): MasteryPresentationResult {
  const known = (status === 'learning' || status === 'mastered') &&
    typeof probability === 'number' && Number.isFinite(probability) && probability >= 0 && probability <= 1;
  const value = known ? (probability as number) : null;
  const mastered = value !== null && value >= BKT_MASTERY_TARGET && status === 'mastered';
  // Present progress toward the target. Only backend-confirmed mastery is 100%.
  const percent = value === null
    ? null
    : mastered
      ? 100
      : Math.min(99, Math.round((value / BKT_MASTERY_TARGET) * 100));

  let strength: SkillStrength = 'new';
  let strengthLabel: SkillStrengthLabel = 'New';
  let strengthPipCount: 1 | 2 | 3 | 4 = 1;

  if (value !== null) {
    if (mastered) {
      strength = 'mastered';
      strengthLabel = 'Mastered';
      strengthPipCount = 4;
    } else if (value >= 0.60) {
      strength = 'strong';
      strengthLabel = 'Strong';
      strengthPipCount = 3;
    } else {
      strength = 'learning';
      strengthLabel = 'Learning';
      strengthPipCount = 2;
    }
  }

  return {
    probability: value,
    percent,
    label: value === null
      ? (status === 'not_assessed' ? 'Not assessed' : 'Mastery unavailable')
      : mastered ? '100% — Mastered' : `${percent}%`,
    mastered,
    strength,
    strengthLabel,
    strengthPipCount,
  };
}
