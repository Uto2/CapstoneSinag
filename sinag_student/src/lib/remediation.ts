export type RecordedAccuracy = { correct: number; denominator: number; value: number | null };
export type RemediationAssignment = { id: string; quest_id: string; name: string; mode: string; available: boolean; detail: string | null };
export type RemediationDraft = { queue_id: string; payload: Record<string, any>; generation_metadata: Record<string, any>; published_quest_id: string | null };
export type RemediationPlan = {
  origin?: string;
  practice_attempt_state?: string | null;
  followup_attempt_state?: string | null;
  micro_skill_name?: string | null;
  requested_by_student?: boolean;
  remedial_reason_label?: string;
  remedial_trigger?: string;
  id: string; source_attempt_id: string; student_id: string; student_name: string; class_id: string;
  skill_id: string; skill_name: string; explanation: string; state: string; released_at: string | null;
  generation_metadata: Record<string, any>; practice: RemediationAssignment | null; followup: RemediationAssignment | null;
  practice_attempt_id: string | null; followup_attempt_id: string | null;
  baseline_independent: RecordedAccuracy; followup_independent: RecordedAccuracy;
  comparison_status: string; independent_accuracy_change: number | null;
  draft_status: Record<'practice' | 'followup', string | null>;
  drafts?: Record<'practice' | 'followup', RemediationDraft | null>;
};
export function recordedAccuracy(score: RecordedAccuracy): string {
  return score.value === null || score.denominator === 0 ? 'Unavailable — no independent evidence' :
    `${score.correct}/${score.denominator} (${Math.round(score.value * 100)}%)`;
}
export function outcomeText(plan: RemediationPlan): string {
  if (plan.comparison_status === 'insufficient_independent_evidence') return 'Comparison unavailable: hints, seen questions or missing independent evidence.';
  if (plan.comparison_status !== 'recorded' || plan.independent_accuracy_change === null) return 'Follow-up comparison pending.';
  const points = plan.independent_accuracy_change * 100;
  return `${points > 0 ? '+' : ''}${points.toFixed(1)} percentage points in independent accuracy. This comparison does not by itself establish mastery.`;
}
export function canOpenAssignment(assignment: RemediationAssignment | null): boolean {
  return Boolean(assignment?.available && assignment.id && assignment.quest_id);
}
export function ownedPlan(plan: RemediationPlan, userId: string, attemptId: string, skillId?: string) {
  return plan.student_id === userId && plan.source_attempt_id === attemptId && (!skillId || plan.skill_id === skillId);
}

export function remediationRoute(plan: RemediationPlan, purpose: 'practice' | 'followup') {
  const run = purpose === 'practice' ? plan.practice_attempt_id : plan.followup_attempt_id;
  const state = purpose === 'practice' ? plan.practice_attempt_state : plan.followup_attempt_state;
  if (run && state === 'finalized') return '/quest/victory';
  if (plan.origin === 'struggle_event') return '/quest/adaptive';
  return '/quest/quiz';
}
