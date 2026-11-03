from .mastery import mastered_filter
"""Teacher-attested, time-limited instruction exemptions; never completion credit."""
from django.db import transaction
from django.shortcuts import get_object_or_404
from django.utils import timezone
from rest_framework import serializers
from rest_framework.exceptions import PermissionDenied, ValidationError
from sinag_core.models import Class, LessonModule, QuestAttempt, UserMastery
from .access import require_class_access
from .mastery import MASTERY_THRESHOLD
from .progression import grant_override
from .completion import content_version, quest_snapshot

PLACEMENT_POLICY = 'teacher-attested-instruction-exemption-v1'


@transaction.atomic
def grant_placement(teacher, classroom, data):
    classroom = Class.objects.select_for_update().get(pk=classroom.pk)
    if teacher.role != 'teacher' or classroom.teacher_id != teacher.pk:
        raise PermissionDenied('Only the class teacher can grant placement.')
    module = get_object_or_404(LessonModule.objects.select_related('prerequisite'),
        pk=serializers.UUIDField().run_validation(data.get('module_id')), class_ref=classroom)
    prior = module.prerequisite
    if not prior or prior.class_ref_id != classroom.pk or not prior.is_published or not module.is_published:
        raise ValidationError('Choose a published successor with a published prerequisite in this class.')
    run = get_object_or_404(QuestAttempt.objects.select_for_update().select_related('student', 'quest'),
        pk=serializers.UUIDField().run_validation(data.get('attempt_id')), class_ref=classroom)
    require_class_access(run.student, classroom)
    if data.get('student_id') and str(run.student_id) != str(data['student_id']):
        raise ValidationError('Assessment does not belong to the selected student.')
    if run.mode != 'assessment' or run.state != 'finalized' or not run.completed_at:
        raise ValidationError('Placement requires a finalized independent assessment.')
    if content_version(quest_snapshot(run.quest)) != run.content_version:
        raise ValidationError('Assessment content changed after this run. Review a current assessment instead.')
    if serializers.BooleanField().run_validation(data.get('coverage_reviewed')) is not True:
        raise ValidationError('The teacher must attest that the assessment covers the prerequisite skill.')
    snapshot = {str(row['id']): row for row in run.content_snapshot}
    relevant = {pk: row for pk, row in snapshot.items() if str(row.get('skill_id')) == str(prior.skill_id)}
    if not relevant:
        raise ValidationError('This assessment does not assess the prerequisite skill.')
    interactions = list(run.interactions.filter(step_id__in=relevant).order_by('timestamp', 'pk'))
    if ({str(row.step_id) for row in interactions} != set(relevant)
            or any(row.mastery_eligible is not True or not row.is_correct for row in interactions)):
        raise ValidationError('Every prerequisite-skill step must have a correct independent answer.')
    problems = {str(row.get('problem_id')) for row in relevant.values() if row.get('problem_id')}
    # Teacher-attested pilot guardrail, not a fitted psychometric threshold.
    if len(problems) < 3 or interactions[-1].mastery_after is None or interactions[-1].mastery_after < MASTERY_THRESHOLD:
        raise ValidationError('Placement requires at least three distinct problems and a recorded estimate of 95% or more.')
    if not UserMastery.objects.filter(mastered_filter(), user=run.student, skill_id=prior.skill_id).exists():
        raise ValidationError('Current skill mastery is below the placement threshold.')
    evidence = {'policy_version': PLACEMENT_POLICY, 'prerequisite_id': str(prior.pk),
        'prerequisite_skill_id': str(prior.skill_id), 'target_skill_id': str(module.skill_id),
        'problem_ids': sorted(problems), 'step_count': len(relevant),
        'mastery_after': interactions[-1].mastery_after, 'content_version': run.content_version,
        'model_versions': sorted({row.mastery_parameters.get('model_version', 'legacy-unversioned') for row in interactions}),
        'coverage_reviewed': True, 'reviewed_at': timezone.now().isoformat()}
    grant = grant_override(teacher, classroom, {'module_id': str(module.pk), 'student_id': str(run.student_id),
        'reason': data.get('reason'), 'expires_at': data.get('expires_at'), 'gates': ['prerequisite_incomplete']})
    grant.placement_attempt = run
    grant.placement_evidence = evidence
    grant.save(update_fields=['placement_attempt', 'placement_evidence'])
    return grant
