import type { AttemptQueueEvent } from './offlineSync';

export type Accuracy = { correct: number; denominator: number; value: number | null };
export type ReportSkill = {
  skill_id: string; skill_name: string; first_response_accuracy: Accuracy; independent_accuracy: Accuracy;
  eligible_observations: number; excluded_observations: Record<string, number>;
  mastery_before: number | null; mastery_after: number | null; mastery_change: number | null;
  mastery_status: string; interleaved_evidence: boolean; needs_practice: boolean;
  next_action: { kind: 'practice' | 'ask_teacher'; label: string; quest_id?: string; assignment_id?: string; completion_item_id?: string } | null;
};
export type AttemptReport = {
  is_homework?: boolean;
  consecutive_failures?: number;
  remediation_failure_threshold?: number;
  next_activity?: { route: string; module_id?: string; quest_id?: string; assignment_id?: string; attempt_id?: string; skill_id?: string; support_kind?: string } | null;
  mastery_followup?: { status: string; requires_teacher_approval: boolean; reused?: boolean; quest_id?: string; assignment_id?: string } | null;
  adaptive?: {tier_path:string[];terminal_reason:string|null;skipped_direct_items:number;unlocked_skill_ids:string[]};
  report_version: 'attempt-report-v1'; attempt_id: string; quest_id: string; quest_name: string;
  class_id: string; assignment_id: string | null; completion_item_id: string | null; module_id: string | null;
  state: string; mode: string; started_at: string; completed_at: string | null;
  data_through_at: string; generated_at: string; evidence_policy_version: string;
  observation_policy_versions: string[];
  required_steps: number; answered_steps: number; graded_steps: number; ungraded_steps: number;
  confirmed_responses: number; unverified_responses: number; confirmed_event_ids: string[];
  first_response_accuracy: Accuracy; independent_accuracy: Accuracy; assisted_response_accuracy: Accuracy;
  assisted_steps: number; mastery_threshold: number; review_available: boolean;
  skills: ReportSkill[]; definition_notes: string[];
  rewards: { status: string; step_xp: number | null; module_xp: number | null; hint_cost: number | null;
    earned_xp: number | null; net_balance_change: number | null; module_complete: boolean;
    new_badges: { award_id: string; name: string; awarded_at: string }[]; badge_attribution_status: string };
};

export function validateAttemptReport(data: AttemptReport, questId: string, attemptId: string): AttemptReport {
  if (data?.report_version !== 'attempt-report-v1' || data.attempt_id !== attemptId || data.quest_id !== questId ||
      !Array.isArray(data.confirmed_event_ids) || !Array.isArray(data.skills) || !data.rewards) {
    throw new Error('The server did not return a report for this attempt.');
  }
  return data;
}

export function formatAccuracy(metric: Accuracy): string {
  if (metric.value === null || !Number.isFinite(metric.value) || metric.denominator === 0) return 'Not available';
  return `${Math.round(metric.value * 100)}% (${metric.correct}/${metric.denominator})`;
}

export function pendingReportEvents(events: AttemptQueueEvent[], confirmedIds: string[] = []) {
  const confirmed = new Set(confirmedIds);
  const remaining = new Map<string, AttemptQueueEvent>();
  for (const event of events) {
    if (!confirmed.has(event.event_id) && (event.status === 'needs_attention' || !remaining.has(event.event_id))) {
      remaining.set(event.event_id, event);
    }
  }
  const unique = [...remaining.values()];
  return { pending: unique.filter(event => event.status === 'pending'),
    needsAttention: unique.filter(event => event.status === 'needs_attention') };
}
