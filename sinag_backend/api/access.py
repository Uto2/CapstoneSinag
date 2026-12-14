"""Shared authorization for released student learning content."""
from django.utils import timezone
from django.shortcuts import get_object_or_404
from uuid import UUID
from rest_framework import permissions
from rest_framework.exceptions import PermissionDenied, ValidationError
from sinag_core.models import Enrollment, LessonItemProgress, ScaffoldedStep, QuestAssignment
from .availability import class_status, module_status, item_status, learning_status


def require_status(status):
    if not status['available']:
        raise PermissionDenied({key: status[key] for key in ['code', 'detail', 'next_action']})


class TeacherWritesStudentReads(permissions.BasePermission):
    def has_permission(self, request, view):
        return request.user.is_authenticated and (
            request.user.role == 'teacher' or
            (request.user.role == 'student' and request.method in permissions.SAFE_METHODS)
        )


def require_class_access(user, classroom, *, enrollment=None):
    require_status(class_status(user, classroom, enrollment=enrollment))


def require_module_access(user, module):
    require_status(module_status(user, module))


def require_item_access(user, item, context=None, *, review_checked=False):
    require_status(item_status(user, item, context, review_checked=review_checked))


def require_teacher_quest_access(user, quest):
    if not quest.is_shared and quest.created_by_id != user.id:
        raise PermissionDenied('This quiz is not in your library.')
    if quest.created_by_id and quest.created_by_id != user.id:
        raise PermissionDenied('This quest belongs to another teacher.')
    if not quest.is_shared and quest.assigned_class_id and quest.assigned_class.teacher_id != user.id:
        raise PermissionDenied('This quest belongs to another teacher.')
    if quest.lesson_items.exclude(module__class_ref__teacher=user).exists():
        raise PermissionDenied('This quest belongs to another teacher’s curriculum.')


def require_quest_access(user, quest, item_id=None, assignment_id=None, context=None):
    from .availability import quest_review_status
    require_status(quest_review_status(quest))
    if quest.content_origin == 'question_bank':
        if not quest.assigned_class_id:
            raise PermissionDenied('This question bank is not linked to a class.')
        assign_ctx = context if context and context.owner == (user.pk, user.role, user.school_id, quest.assigned_class_id) else None
        require_status(learning_status(user, quest.assigned_class, quest.skill, context=assign_ctx))
        return quest.assigned_class
    # Linked curriculum quests must use a published, released activity context.
    linked = quest.lesson_items.all()
    if item_id:
        try:
            item_id = UUID(str(item_id))
        except (ValueError, TypeError, AttributeError):
            raise PermissionDenied('Invalid activity context.')
        linked = linked.filter(pk=item_id, type='activity')
    if item_id or quest.lesson_items.exists():
        if not item_id:
            linked = linked.filter(module__class_ref__enrollments__student=user)
            if user.school_id:
                linked = linked.filter(module__class_ref__teacher__school_id=user.school_id)
        if assignment_id:
            try:
                assignment_id = UUID(str(assignment_id))
            except (ValueError, TypeError, AttributeError):
                raise PermissionDenied('Invalid assignment context.')
            assignment = quest.assignments.filter(pk=assignment_id, is_active=True).first()
            if not assignment:
                raise PermissionDenied('This homework is no longer assigned.')
            if assignment.target_student_id and assignment.target_student_id != user.pk:
                raise PermissionDenied('This assignment belongs to another student.')
            linked = linked.filter(module__class_ref_id=assignment.class_ref_id)
        denied = []
        for item in linked.filter(type='activity').select_related(
            'module__class_ref__teacher', 'module__skill', 'module__prerequisite'
        ):
            try:
                item_ctx = context if context and context.owner == (user.pk, user.role, user.school_id, item.module.class_ref_id) else None
                require_item_access(user, item, context=item_ctx, review_checked=True)
                return item.module.class_ref
            except PermissionDenied as error:
                denied.append(error)
                continue
        if denied:
            raise denied[0]
        raise PermissionDenied('No released activity is available to you for this quest.')
    # Standalone homework is explicit class assignment, never a global UUID grant.
    quest._has_lesson_items = False
    assignments = quest.assignments.filter(is_active=True, class_ref__enrollments__student=user).select_related('class_ref__teacher')
    if assignment_id:
        try:
            assignments = assignments.filter(pk=UUID(str(assignment_id)))
        except (ValueError, TypeError, AttributeError):
            raise PermissionDenied('Invalid assignment context.')
    assignments = list(assignments)
    if not assignments:
        raise PermissionDenied('This quest has not been assigned to your class.')
    # Detail reads may select any authorized class; new runs must select explicitly.
    denied = []
    for assignment in assignments:
        classroom = assignment.class_ref
        assignment.quest = quest
        try:
            assign_ctx = context if context and context.owner == (user.pk, user.role, user.school_id, classroom.pk) else None
            require_status(learning_status(user, classroom, quest.skill, assignment=assignment, context=assign_ctx))
            quest._authorized_assignment = assignment
            return classroom
        except PermissionDenied as error:
            denied.append(error)
            if assignment_id:
                raise
    raise denied[0]


def authorized_step(user, step_id, item_id=None, assignment_id=None):
    try:
        step_id = UUID(str(step_id))
    except (ValueError, TypeError, AttributeError):
        raise ValidationError({'step_id': 'A valid step ID is required.'})
    step = get_object_or_404(
        ScaffoldedStep.objects.select_related('skill', 'problem__quest__skill'),
        pk=step_id,
    )
    classroom = require_quest_access(user, step.problem.quest, item_id, assignment_id)
    step._authorized_classroom = classroom
    return step
