from datetime import timedelta
from django.db import transaction
from django.shortcuts import get_object_or_404
from django.utils import timezone
from rest_framework import serializers
from rest_framework.exceptions import ValidationError
from sinag_core.models import (Class, Skill, LessonModule, QuestAssignment,
    ClassSkillPrerequisite, LearningAccessOverride, SinagUser)
from .availability import graph_has_cycle, module_prerequisite_valid, OVERRIDABLE_GATES
from .access import require_class_access


def validate_module_graph(module, prerequisite, classroom):
    if prerequisite and prerequisite.class_ref_id != classroom.pk:
        raise ValidationError('Prerequisite must belong to the same class.')
    if module:
        original = module.prerequisite
        original_class = module.class_ref
        module.prerequisite = prerequisite
        module.class_ref = classroom
        valid = module_prerequisite_valid(module)
        module.prerequisite = original
        module.class_ref = original_class
    else:
        seen = set()
        current = prerequisite
        valid = True
        while current:
            if current.pk in seen or current.class_ref_id != classroom.pk:
                valid = False; break
            seen.add(current.pk); current = current.prerequisite
    if not valid:
        raise ValidationError('Module prerequisites must not contain a cycle or a missing/foreign reference.')


@transaction.atomic
def replace_skill_graph(classroom, payload):
    Class.objects.select_for_update().get(pk=classroom.pk)
    if not isinstance(payload, list) or len(payload) > 200:
        raise ValidationError('Provide a list of at most 200 prerequisite edges.')
    edges = []
    for row in payload:
        if not isinstance(row, dict):
            raise ValidationError('Each prerequisite needs skill_id and required_skill_id.')
        parent = serializers.UUIDField().run_validation(row.get('skill_id'))
        child = serializers.UUIDField().run_validation(row.get('required_skill_id'))
        edges.append((parent, child))
    ids = {pk for edge in edges for pk in edge}
    skills = {skill.pk: skill for skill in Skill.objects.filter(pk__in=ids)}
    if ids - skills.keys():
        raise ValidationError('A prerequisite references a missing skill.')
    if any(skills[parent].grade_level != classroom.grade_level or skills[child].grade_level > classroom.grade_level for parent, child in edges):
        raise ValidationError('Use class-grade target skills and prerequisite skills at the same or an earlier grade.')
    if len(set(edges)) != len(edges) or graph_has_cycle(edges):
        raise ValidationError('Prerequisites must be unique and cannot depend on themselves or form a cycle.')
    classroom.skill_prerequisites.all().delete()
    ClassSkillPrerequisite.objects.bulk_create([ClassSkillPrerequisite(class_ref=classroom, skill_id=parent, required_skill_id=child) for parent, child in edges])


def override_target(classroom, data):
    module_id, assignment_id = data.get('module_id'), data.get('assignment_id')
    if bool(module_id) == bool(assignment_id):
        raise ValidationError('Select exactly one module or homework assignment.')
    if module_id:
        module = get_object_or_404(LessonModule, pk=serializers.UUIDField().run_validation(module_id), class_ref=classroom)
        return {'module': module, 'assignment': None}
    assignment = get_object_or_404(QuestAssignment, pk=serializers.UUIDField().run_validation(assignment_id), class_ref=classroom, is_active=True)
    if assignment.quest.lesson_items.filter(module__class_ref=classroom).exists():
        raise ValidationError('This quiz belongs to curriculum. Grant access to its module instead.')
    return {'module': None, 'assignment': assignment}


@transaction.atomic
def grant_override(teacher, classroom, data):
    Class.objects.select_for_update().get(pk=classroom.pk)
    target = override_target(classroom, data)
    student = get_object_or_404(SinagUser, pk=serializers.UUIDField().run_validation(data.get('student_id')), role='student')
    require_class_access(student, classroom)
    reason = serializers.CharField(min_length=8, max_length=500, trim_whitespace=True).run_validation(data.get('reason'))
    gates = serializers.ListField(child=serializers.ChoiceField(choices=sorted(OVERRIDABLE_GATES)), min_length=1, max_length=4).run_validation(data.get('gates'))
    now = timezone.now()
    expires_at = serializers.DateTimeField().run_validation(data['expires_at']) if data.get('expires_at') else now + timedelta(days=7)
    if not now < expires_at <= now + timedelta(days=30):
        raise ValidationError('Override expiry must be in the future and within 30 days.')
    LearningAccessOverride.objects.filter(student=student, revoked_at__isnull=True, **target).update(revoked_at=now)
    return LearningAccessOverride.objects.create(student=student, granted_by=teacher, reason=reason,
        gates=list(set(gates)), expires_at=expires_at, **target)
