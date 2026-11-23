export type MasteryStatus = 'not_assessed' | 'learning' | 'mastered';

export type MasteryBand =
  | 'not_assessed'
  | 'beginner'
  | 'developing'
  | 'approaching_mastery'
  | 'near_mastery'
  | 'mastered';

export type MasteryBandLabel =
  | 'Not Assessed'
  | 'Beginner'
  | 'Developing'
  | 'Approaching Mastery'
  | 'Near Mastery'
  | 'Mastered';

export type SkillStrength = 'new' | 'learning' | 'strong' | 'mastered';
export type SkillStrengthLabel = 'New' | 'Learning' | 'Strong' | 'Mastered';

export const BKT_MASTERY_TARGET = 0.95;

export interface MasteryPresentationResult {
  probability: number | null;
  percent: number | null;
  label: string;
  mastered: boolean;
  masteryBand: MasteryBand;
  masteryBandLabel: MasteryBandLabel;
  strength: SkillStrength;
  strengthLabel: SkillStrengthLabel;
  strengthPipCount: 1 | 2 | 3 | 4;
}

/**
 * Maps Bayesian Knowledge Tracing (BKT) probability to both the 5-tier ARIS
 * mastery bands (Beginner / Developing / Approaching Mastery / Near Mastery /
 * Mastered) and student-friendly 4-tier strength pips.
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

  let masteryBand: MasteryBand = 'not_assessed';
  let masteryBandLabel: MasteryBandLabel = 'Not Assessed';
  let strength: SkillStrength = 'new';
  let strengthLabel: SkillStrengthLabel = 'New';
  let strengthPipCount: 1 | 2 | 3 | 4 = 1;

  if (value !== null) {
    if (mastered) {
      masteryBand = 'mastered';
      masteryBandLabel = 'Mastered';
      strength = 'mastered';
      strengthLabel = 'Mastered';
      strengthPipCount = 4;
    } else if (value >= 0.80) {
      masteryBand = 'near_mastery';
      masteryBandLabel = 'Near Mastery';
      strength = 'strong';
      strengthLabel = 'Strong';
      strengthPipCount = 3;
    } else if (value >= 0.60) {
      masteryBand = 'approaching_mastery';
      masteryBandLabel = 'Approaching Mastery';
      strength = 'strong';
      strengthLabel = 'Strong';
      strengthPipCount = 3;
    } else if (value >= 0.40) {
      masteryBand = 'developing';
      masteryBandLabel = 'Developing';
      strength = 'learning';
      strengthLabel = 'Learning';
      strengthPipCount = 2;
    } else {
      masteryBand = 'beginner';
      masteryBandLabel = 'Beginner';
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
    masteryBand,
    masteryBandLabel,
    strength,
    strengthLabel,
    strengthPipCount,
  };
}
