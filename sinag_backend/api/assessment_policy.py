"""Prospective, opt-in independent-assessment evidence; no automatic access changes."""
import hashlib
import json
from datetime import datetime
from django.utils import timezone
from sinag_core.models import QuestAttempt, Interaction

REVIEWED_POLICY = 'reviewed-first-v3'
REVIEW_KEYS = ('id', 'problem_id', 'problem__text', 'problem__diagram_type', 'problem__diagram_data',
    'problem__diagram_alt_text', 'skill_id', 'instruction', 'step_type', 'options', 'expected_regex', 'expected_display')


def review_fingerprint(row):
    meta = row.get('assessment_metadata') or {}
    tags = {key: meta.get(key) for key in ('purpose', 'support_level', 'family_id', 'subskill_id')} if isinstance(meta, dict) else {}
    visual={key:row.get(key) for key in ['answer_spec','widget_config']} if row.get('step_type')=='widget' else {}
    return hashlib.sha256(json.dumps({**{key: row.get(key) for key in REVIEW_KEYS}, **visual, 'reviewed_tags': tags},
        sort_keys=True, default=str).encode()).hexdigest()


def reviewed_exclusion(row, teacher_id):
    meta = row.get('assessment_metadata') or {}
    if not isinstance(meta, dict):
        return 'unreviewed_assessment'
    if meta.get('purpose') != 'independent_assessment':
        return 'not_independent_assessment'
    if meta.get('support_level') != 'none':
        return 'scaffolded_assessment'
    if not all(isinstance(meta.get(key), str) and meta[key].strip() for key in ['family_id', 'subskill_id']):
        return 'missing_evidence_tags'
    if (meta.get('review_status') != 'approved' or str(meta.get('reviewed_by')) != str(teacher_id)
            or meta.get('review_fingerprint') != review_fingerprint(row)):
        return 'unreviewed_assessment'
    try:
        if not isinstance(meta.get('reviewed_at'), str):
            return 'unreviewed_assessment'
        reviewed_at = datetime.fromisoformat(meta.get('reviewed_at', '').replace('Z', '+00:00'))
        if reviewed_at.tzinfo is None or reviewed_at > timezone.now():
            return 'unreviewed_assessment'
    except (ValueError, TypeError):
        return 'unreviewed_assessment'
    return ''


def evidence_audit(
    user,
    attempt,
    row,
    teacher_id,
    existing_exclusion,
    *,
    exposed_families_by_skill=None,
    attempt_eligible_families=None,
):
    row = row or {}
    meta = row.get('assessment_metadata') or {}
    exclusion = existing_exclusion or reviewed_exclusion(row, teacher_id)
    family = meta.get('family_id') if isinstance(meta, dict) else None
    if not exclusion and family:
        skill_id = row.get('skill_id')
        skill_key = str(skill_id)
        # Include unanswered prior exposures. A resumed run is not a new exposure.
        if exposed_families_by_skill is not None:
            if skill_key not in exposed_families_by_skill:
                snapshots = QuestAttempt.objects.filter(
                    student=user, quest__skill_id=skill_id,
                ).exclude(pk=attempt.pk).values_list('content_snapshot', flat=True)
                exposed_families_by_skill[skill_key] = {
                    step['assessment_metadata'].get('family_id')
                    for snapshot in snapshots
                    for step in (snapshot or [])
                    if isinstance(step.get('assessment_metadata'), dict)
                    and step['assessment_metadata'].get('family_id')
                    and str(step.get('skill_id')) == skill_key
                }
            already_exposed = family in exposed_families_by_skill[skill_key]
        else:
            snapshots = QuestAttempt.objects.filter(student=user, quest__skill_id=skill_id).exclude(pk=attempt.pk).values_list('content_snapshot', flat=True)
            already_exposed = any(
                isinstance(step.get('assessment_metadata'), dict)
                and step['assessment_metadata'].get('family_id') == family
                and str(step.get('skill_id')) == skill_key
                for snapshot in snapshots
                for step in snapshot
            )
        if already_exposed:
            exclusion = 'previously_exposed_family'
        elif attempt_eligible_families is not None:
            if family in attempt_eligible_families:
                exclusion = 'repeated_problem_family'
        elif Interaction.objects.filter(user=user, attempt=attempt, mastery_eligible=True,
                evidence_audit__family_id=family).exists():
            exclusion = 'repeated_problem_family'
    return {'policy_version': REVIEWED_POLICY, 'family_id': family,
        'subskill_id': meta.get('subskill_id') if isinstance(meta, dict) else None,
        'candidate_eligible': not exclusion, 'candidate_exclusion': exclusion,
        'enforced': attempt.evidence_policy_version == REVIEWED_POLICY}


def core_review_exclusion(attempt, row):
    from .core_releases import system_verified
    release=attempt.core_pool_release
    if not system_verified(release) or str(row['problem_id']) not in release.problem_ids:
        return 'unreviewed_core_pool'
    return ''
