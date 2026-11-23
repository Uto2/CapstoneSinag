export type Accuracy = { correct: number; denominator: number; value: number | null };
export type SkillInsight = { skill_id: string; skill_name: string; skill_display_name?: string; term_number?: number; week_label?: string; p_l: number | null; mastery_status: string;
  observation_count: number; independent_count: number; independent_accuracy: Accuracy; first_accuracy: Accuracy; difficulty: string };
export type StudentInsight = { id: string; username: string; first_name: string; last_name: string;
  observation_count: number; independent_accuracy: Accuracy; first_accuracy: Accuracy; finalized_attempts: number;
  total_assigned: number; homeworks_completed: number; last_activity_at: string | null; last_received_at: string | null; last_login_at: string | null;
  engagement: { status: string; reason: string }; difficulty: string; skill_insights: SkillInsight[];
  assignments: { id: string; name: string; mode: string; targeted: boolean; completed: boolean; due_date: string | null }[];
  remediations: { id: string; skill_name: string; state: string; comparison_status: string;
    baseline_independent: Accuracy; followup_independent: Accuracy; independent_accuracy_change: number | null }[] };
export type ClassInsight = { class_id: string; class_name: string; generated_at: string; period: { range: string; start: string | null; end_exclusive: string | null; timezone: string };
  definitions: Record<string, string>; class_stats: { avg_xp: number | null; homework_completion: number | null; assignment_denominator: number;
    completed_assignment_pairs: number; at_risk_count: number; engagement_unknown_count: number; review_suggested_count: number };
  students: StudentInsight[] };

export function accuracyText(metric: Accuracy) {
  return metric.denominator ? `${metric.correct}/${metric.denominator} (${Math.round(metric.value! * 100)}%)` : 'No evidence';
}
export function probabilityText(value: number | null) {
  return value === null ? 'Not assessed' : `${(value * 100).toFixed(1)}%`;
}
export function comparisonText(plan: StudentInsight['remediations'][number]) {
  if (plan.comparison_status === 'pending') return 'Follow-up pending';
  if (plan.comparison_status !== 'recorded' || plan.independent_accuracy_change === null) return 'Insufficient independent evidence';
  const points = plan.independent_accuracy_change * 100;
  return `${accuracyText(plan.baseline_independent)} → ${accuracyText(plan.followup_independent)} · ${points > 0 ? '+' : ''}${points.toFixed(1)} percentage points; mastery is separate`;
}
export class InsightRequests {
  private revision = 0;
  private scope = '';
  setScope(scope: string) { if (scope !== this.scope) { this.scope = scope; this.revision++; } }
  invalidate() { this.revision++; }
  capture() { const revision = this.revision; return () => revision === this.revision; }
  async load<T>(request: () => Promise<T>, accept: (data: T) => void, fail: (error: unknown) => void) {
    const revision = ++this.revision;
    try { const data = await request(); if (revision === this.revision) accept(data); }
    catch (error) { if (revision === this.revision) fail(error); }
  }
}
