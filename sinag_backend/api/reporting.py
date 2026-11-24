"""Read-only, attempt-scoped metrics. See output/SINAG_Current_Status.md.

Scores use confirmed server observations; mastery uses saved observations, never
the student's subsequently changed live mastery. No answer keys are returned.
"""
from collections import Counter
from datetime import datetime
from django.utils import timezone
from rest_framework.exceptions import PermissionDenied
from sinag_core.models import RewardLedger, UserAchievement, Skill, QuestAssignment, ModuleCompletion
from .access import require_quest_access
from .mastery import MASTERY_THRESHOLD, is_homework_attempt


def confirmed_observation(row, attempt):
    payload = row.response_payload or {}
    return (row.evidence_exclusion_reason != 'revoked_content' and row.user_id == attempt.student_id and str(row.step_id) in attempt.step_ids
        and row.event_id is not None and row.xp_awarded is not None
        and (row.mastery_eligible is not None or row.mastery_after is not None)
        and payload.get('event_id') == str(row.event_id)
        and type(payload.get('is_correct')) is bool and payload['is_correct'] == row.is_correct)


def accuracy(rows):
    correct = sum(row.is_correct for row in rows)
    return {'correct': correct, 'denominator': len(rows), 'value': correct / len(rows) if rows else None}


def observation_metrics(attempt, rows):
    first = {}
    for row in rows:
        if row.evidence_exclusion_reason == 'revoked_content': continue
        if row.user_id == attempt.student_id and str(row.step_id) in attempt.step_ids:
            step_id = str(row.step_id)
            if step_id not in first or row.submission_index < first[step_id].submission_index:
                first[step_id] = row
    confirmed = [row for row in rows if confirmed_observation(row, attempt)]
    first_confirmed = [row for row in first.values() if confirmed_observation(row, attempt)]
    independent = [row for row in first_confirmed if row.mastery_eligible is True]
    assisted = [row for row in first_confirmed if row.used_hint]
    return first, confirmed, first_confirmed, independent, assisted


def practice_action(attempt, skill_id):
    # A recommendation is an authorized navigation target, not invented remediation.
    assignments = QuestAssignment.objects.filter(class_ref_id=attempt.class_ref_id,
        quest__skill_id=skill_id, mode='practice', is_active=True).select_related('quest').order_by('assigned_at', 'pk')
    for assignment in assignments:
        quest = assignment.quest
        if (quest.pk == attempt.quest_id or not quest.problems.filter(steps__isnull=False).exists()
                or quest.problems.filter(steps__isnull=True).exists()
                or quest.problems.filter(steps__isnull=False).exclude(steps__skill_id=quest.skill_id).exists()):
            continue
        items = list(quest.lesson_items.filter(module__class_ref_id=attempt.class_ref_id, type='activity', status='published'))
        contexts = items if quest.lesson_items.exists() else [None]
        for item in contexts:
            try:
                require_quest_access(attempt.student, quest, item.pk if item else None, assignment.pk)
            except PermissionDenied:
                continue
            return {'kind': 'practice', 'quest_id': str(quest.pk), 'assignment_id': str(assignment.pk),
                'completion_item_id': str(item.pk) if item else None, 'label': 'Open assigned practice'}
    return {'kind': 'ask_teacher', 'label': 'Ask your teacher for approved practice for this skill.'}


def reward_metrics(attempt, rows, confirmed):
    entries = list(RewardLedger.objects.filter(user_id=attempt.student_id).filter(
        source_key__in=[f'step:{row.step_id}' for row in rows] +
            [f'hint:{hint.event_id}' for hint in attempt.requested_hints.filter(student_id=attempt.student_id)] +
            ([f'module:{attempt.item.module_id}'] if attempt.item_id else []) +
            ([f'mastery:{attempt.quest.skill_id}'] if attempt.adaptive_state else [])).order_by('created_at', 'pk'))
    by_source = {entry.source_key: entry for entry in entries}
    attributed = {}
    step_valid = len(rows) == len(confirmed)
    step_xp = 0
    for row in confirmed:
        receipt = by_source.get(f'step:{row.step_id}')
        if row.xp_awarded:
            valid = bool(receipt and receipt.kind == 'step_completion'
                and receipt.metadata.get('attempt_id') == str(attempt.pk)
                and receipt.metadata.get('event_id') == str(row.event_id)
                and receipt.balance_delta == receipt.earned_delta == row.xp_awarded)
            if not valid:
                step_valid = False
            else:
                attributed[receipt.pk] = receipt
                step_xp += row.xp_awarded
        elif receipt and receipt.metadata.get('event_id') == str(row.event_id) and receipt.earned_delta:
            step_valid = False
    # No heuristic based on the student's present balance or content XP values.
    step_xp = step_xp if step_valid else None
    module_xp = 0
    module_complete = False
    module_receipt = by_source.get(f'module:{attempt.item.module_id}') if attempt.item_id else None
    claim = ModuleCompletion.objects.filter(student_id=attempt.student_id, module_id=attempt.item.module_id).first() if attempt.item_id else None
    if claim:
        module_complete = True
        if not module_receipt:
            module_xp = None
        else:
            owner = module_receipt.metadata.get('attempt_id')
            # Older events already store the exact run that triggered completion.
            old_proof = any((row.response_payload.get('completion') or {}).get('attempt_id') == str(attempt.pk)
                and (row.response_payload.get('completion') or {}).get('xp_awarded', 0) == claim.xp_awarded
                and (row.response_payload.get('completion') or {}).get('module_complete') is True for row in confirmed)
            if owner == str(attempt.pk) or (not owner and old_proof):
                if module_receipt.kind == 'module_completion' and module_receipt.earned_delta == module_receipt.balance_delta == claim.xp_awarded:
                    module_xp = claim.xp_awarded
                    attributed[module_receipt.pk] = module_receipt
                else:
                    module_xp = None
            elif not owner and not module_receipt.metadata.get('completion_item_id'):
                module_xp = None  # Legacy claim without an attributable award event.
    hint_cost = 0
    hints_valid = True
    for hint in attempt.requested_hints.filter(student_id=attempt.student_id):
        receipt = by_source.get(f'hint:{hint.event_id}') if hint.event_id else None
        if not receipt or receipt.kind != 'hint' or receipt.balance_delta != -hint.xp_cost or receipt.earned_delta != 0:
            hints_valid = False
        else:
            hint_cost += hint.xp_cost
            attributed[receipt.pk] = receipt
    hint_cost = hint_cost if hints_valid else None
    bonus_xp = 0
    if attempt.adaptive_state:
        receipt = by_source.get(f'mastery:{attempt.quest.skill_id}')
        if receipt and receipt.metadata.get('attempt_id') == str(attempt.pk) and receipt.kind == 'mastery_bonus':
            bonus_xp = receipt.earned_delta
            attributed[receipt.pk] = receipt
    confirmed_total = step_xp is not None and module_xp is not None and hint_cost is not None
    awards = []
    # Only new UserAchievement events explicitly attached to this run's reward.
    for receipt in attributed.values():
        if receipt.metadata.get('attempt_id') != str(attempt.pk):
            continue
        award_ids = receipt.metadata.get('new_badge_award_ids', [])
        for award in UserAchievement.objects.filter(user_id=attempt.student_id, pk__in=award_ids).select_related('achievement').order_by('awarded_at', 'pk'):
            awards.append({'award_id': str(award.pk), 'name': award.achievement.badge_name,
                'awarded_at': award.awarded_at.isoformat(), 'reward_entry_id': str(receipt.pk)})
    return {'status': 'confirmed' if confirmed_total else 'unavailable', 'step_xp': step_xp,
        **({'bonus_xp': bonus_xp} if attempt.adaptive_state else {}), 'module_xp': module_xp, 'hint_cost': hint_cost,
        'earned_xp': step_xp + module_xp + bonus_xp if step_xp is not None and module_xp is not None else None,
        'net_balance_change': step_xp + module_xp + bonus_xp - hint_cost if confirmed_total else None,
        'module_complete': module_complete, 'new_badges': awards,
        'badge_attribution_status': 'recorded' if not module_receipt or module_receipt.metadata.get('completion_item_id') else 'legacy_unavailable',
        'entries': [{'id': str(entry.pk), 'kind': entry.kind, 'earned_delta': entry.earned_delta,
            'balance_delta': entry.balance_delta, 'created_at': entry.created_at.isoformat()} for entry in attributed.values()]}


def attempt_report(attempt):
    from .mastery_followup import status as followup_status, next_learning_activity
    rows = list(attempt.interactions.select_related('step__skill').order_by('timestamp', 'pk'))
    first, confirmed, first_confirmed, independent, assisted = observation_metrics(attempt, rows)
    snapshot_skills = {str(row['id']): str(row['skill_id']) for row in attempt.content_snapshot}
    skill_ids = set(snapshot_skills.values()) or {str(attempt.quest.skill_id)}
    names = {str(skill.pk): skill.name for skill in Skill.objects.filter(pk__in=skill_ids)}
    skills = []
    for skill_id in sorted(skill_ids):
        skill_rows = [row for row in confirmed if snapshot_skills.get(str(row.step_id), str(row.step.skill_id)) == skill_id]
        skill_first = [row for row in first_confirmed if row in skill_rows]
        eligible = [row for row in skill_rows if row.mastery_eligible is True]
        snapshots = [row for row in skill_rows if row.mastery_after is not None]
        before = snapshots[0].mastery_before if snapshots else None
        after = snapshots[-1].mastery_after if snapshots else None
        deltas = [row.mastery_after - row.mastery_before for row in eligible if row.mastery_before is not None and row.mastery_after is not None]
        delta = sum(deltas) if len(deltas) == len(eligible) and all(row.mastery_eligible is not None for row in skill_rows) else None
        needs_practice = any(not row.is_correct for row in skill_first) or (after is not None and after < MASTERY_THRESHOLD)
        skills.append({'skill_id': skill_id, 'skill_name': names.get(skill_id, 'Recorded skill'),
            'first_response_accuracy': accuracy(skill_first), 'independent_accuracy': accuracy([row for row in skill_first if row.mastery_eligible is True]),
            'eligible_observations': len(eligible), 'excluded_observations': dict(Counter(row.evidence_exclusion_reason or 'legacy_unknown' for row in skill_rows if row.mastery_eligible is not True)),
            'mastery_before': before, 'mastery_after': after,
            'mastery_change': delta if skill_rows else None,
            'interleaved_evidence': any(a.mastery_after != b.mastery_before for a, b in zip(snapshots, snapshots[1:])),
            'mastery_status': 'not_assessed' if after is None else 'mastered' if (snapshots[-1].mastery_parameters.get('topic_mastered', False) if attempt.adaptive_state else after >= MASTERY_THRESHOLD) else 'learning',
            'needs_practice': needs_practice, 'next_action': practice_action(attempt, skill_id) if needs_practice else None,
            'observations': [{'event_id': str(row.event_id), 'step_id': str(row.step_id), 'is_correct': row.is_correct,
                'used_hint': row.used_hint, 'mastery_eligible': row.mastery_eligible,
                'exclusion_reason': row.evidence_exclusion_reason or None, 'mastery_before': row.mastery_before,
                'mastery_after': row.mastery_after, 'recorded_at': row.timestamp.isoformat()} for row in skill_rows]})
    rewards = reward_metrics(attempt, rows, confirmed)
    dates = [attempt.started_at] + [row.timestamp for row in rows]
    dates += [date for date in [attempt.submitted_at, attempt.completed_at] if date]
    dates += [datetime.fromisoformat(entry['created_at']) for entry in rewards['entries']]
    dates += list(attempt.requested_hints.filter(student_id=attempt.student_id, created_at__isnull=False).values_list('created_at', flat=True))
    required = len(set(attempt.served_step_ids if attempt.adaptive_state else attempt.step_ids) - set(attempt.adaptive_state.get('revoked_step_ids',[])))
    adaptive_report = {}
    if attempt.adaptive_state:
        from bkt_engine.runtime import public_state
        adaptive_report = {'adaptive': {**public_state(attempt), 'pool_steps':len(attempt.step_ids), 'eligible_observations':attempt.adaptive_state['eligible_observations'], 'hard_independent_correct':attempt.adaptive_state['hard_independent_correct']}}
    from .mastery import REMEDIATION_FAILURE_THRESHOLD
    from sinag_core.models import UserMastery
    current_mastery = UserMastery.objects.filter(user_id=attempt.student_id, skill_id=attempt.quest.skill_id).only('consecutive_failures').first()
    consecutive_failures = int(current_mastery.consecutive_failures or 0) if current_mastery else 0
    return {**adaptive_report, 'is_homework': is_homework_attempt(attempt), 'consecutive_failures': consecutive_failures, 'remediation_failure_threshold': REMEDIATION_FAILURE_THRESHOLD, 'next_activity': next_learning_activity(attempt), 'mastery_followup': followup_status(attempt), 'report_version': 'attempt-report-v1', 'origin': attempt.origin, 'attempt_id': str(attempt.pk), 'quest_id': str(attempt.quest_id),
        'quest_name': attempt.quest.name, 'class_id': str(attempt.class_ref_id), 'assignment_id': str(attempt.assignment_id) if attempt.assignment_id else None,
        'completion_item_id': str(attempt.item_id) if attempt.item_id else None,
        'module_id': str(attempt.item.module_id) if attempt.item_id else None,
        'state': attempt.state, 'mode': attempt.mode, 'started_at': attempt.started_at.isoformat(),
        'completed_at': attempt.completed_at.isoformat() if attempt.completed_at else None,
        'data_through_at': max(dates).isoformat(), 'generated_at': timezone.now().isoformat(),
        'scope': 'owned_attempt', 'window': 'attempt_start_to_last_recorded_event',
        'evidence_policy_version': attempt.evidence_policy_version, 'mastery_threshold': MASTERY_THRESHOLD,
        'observation_policy_versions': sorted({row.evidence_policy_version for row in rows}),
        'required_steps': required, 'answered_steps': len(first), 'graded_steps': len({row.step_id for row in confirmed}),
        'ungraded_steps': required - len({row.step_id for row in confirmed}), 'confirmed_responses': len(confirmed),
        'unverified_responses': len(rows) - len(confirmed),
        'first_response_accuracy': accuracy(first_confirmed), 'independent_accuracy': accuracy(independent),
        'assisted_response_accuracy': accuracy(assisted), 'assisted_steps': len(assisted),
        'confirmed_event_ids': [str(row.event_id) for row in confirmed],
        'skills': skills, 'rewards': rewards, 'review_available': bool(attempt.completed_at),
        'definition_notes': ['Accuracy denominators include confirmed first responses only; unanswered and unverified steps are excluded.',
            'Independent accuracy includes only first responses marked mastery eligible by the server.',
            'Mastery change sums saved eligible observation changes in this run; it is not a quiz score.',
            'XP is reconciled to owned ledger entries. Missing attribution is unavailable, not zero.',
            'Module completion is the current participation status; only rewards attributed to this run are included.',
            'Local pending submissions are not included in these server metrics.']}
