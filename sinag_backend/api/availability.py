"""One server-side policy for summaries, reads, grading and completion."""
from django.utils import timezone
from sinag_core.models import Enrollment, LessonItemProgress, UserMastery, LearningAccessOverride
from .mastery import MASTERY_THRESHOLD

OVERRIDABLE_GATES = {'term_locked', 'scheduled_release', 'prerequisite_incomplete', 'prerequisite_not_mastered'}


def result(code=None, detail=None, next_action=None):
    return {'available': code is None, 'code': code, 'detail': detail, 'next_action': next_action}


def class_status(user, classroom):
    if user.role != 'student' or not Enrollment.objects.filter(student=user, enrolled_class=classroom).exists():
        return result('not_enrolled', 'You are not enrolled in this class.', 'Join the class or contact your teacher.')
    if user.school_id and user.school_id != classroom.teacher.school_id:
        return result('school_mismatch', 'This class belongs to another school.', 'Contact your school administrator.')
    return result()


def graph_has_cycle(edges):
    graph = {}
    for skill, required in edges:
        graph.setdefault(str(skill), []).append(str(required))
    visiting, visited = set(), set()
    def visit(node):
        if node in visiting:
            return True
        if node in visited:
            return False
        visiting.add(node)
        if any(visit(child) for child in graph.get(node, [])):
            return True
        visiting.remove(node); visited.add(node)
        return False
    return any(visit(node) for node in graph)


def prerequisite_status(user, classroom, skill):
    edges = list(classroom.skill_prerequisites.values_list('skill_id', 'required_skill_id'))
    if graph_has_cycle(edges):
        return result('invalid_prerequisite', 'The prerequisite configuration contains a cycle.', 'Ask your teacher to repair the learning path.')
    required = set()
    pending = [str(skill.pk)]
    graph = {}
    for parent, child in edges:
        graph.setdefault(str(parent), []).append(str(child))
    while pending:
        for child in graph.get(pending.pop(), []):
            if child not in required:
                required.add(child); pending.append(child)
    mastered = {str(pk) for pk in UserMastery.objects.filter(user=user, skill_id__in=required, p_l__gte=MASTERY_THRESHOLD).values_list('skill_id', flat=True)}
    if required - mastered:
        return result('prerequisite_not_mastered', 'A prerequisite skill has not yet been mastered.', 'Complete an independent assessment for the prerequisite skill or ask your teacher for access.')
    return result()


def module_prerequisite_valid(module):
    seen = {module.pk}
    current = module.prerequisite
    while current:
        if current.pk in seen or current.class_ref_id != module.class_ref_id:
            return False
        seen.add(current.pk); current = current.prerequisite
    return True


def apply_override(user, statuses, *, module=None, assignment=None):
    blocked = [state for state in statuses if not state['available']]
    if not blocked:
        return result()
    if any(state['code'] not in OVERRIDABLE_GATES for state in blocked):
        return next(state for state in blocked if state['code'] not in OVERRIDABLE_GATES)
    overrides = LearningAccessOverride.objects.filter(student=user, revoked_at__isnull=True, expires_at__gt=timezone.now())
    overrides = overrides.filter(module=module) if module else overrides.filter(assignment=assignment) if assignment else overrides.none()
    # The original grantor must still own the target class.
    for grant in overrides.order_by('-created_at'):
        classroom = module.class_ref if module else assignment.class_ref
        if grant.granted_by_id == classroom.teacher_id and all(state['code'] in grant.gates for state in blocked):
            return {**result(), 'override_id': str(grant.pk), 'overridden_gates': [state['code'] for state in blocked]}
    return blocked[0]


def learning_status(user, classroom, skill, *, module=None, assignment=None):
    scope = class_status(user, classroom)
    if not scope['available']:
        return scope
    if skill.grade_level != classroom.grade_level:
        return result('wrong_grade', 'This skill does not match your class grade.', 'Ask your teacher for the correct curriculum.')
    if module and not module.is_published:
        return result('unpublished', 'This module is not published.', 'Wait for your teacher to publish it.')
    if assignment and not assignment.is_active:
        return result('not_assigned', 'This homework is no longer assigned.', 'Return to your class library.')
    if assignment and assignment.target_student_id and assignment.target_student_id != user.pk:
        return result('targeted_assignment', 'This practice is assigned to another student.', 'Return to your own assignments.')
    if assignment:
        from .remediation import assignment_plan
        plan, purpose = assignment_plan(assignment)
        if plan and (not plan.released_at or plan.source_attempt.student_id != user.pk):
            return result('unreleased_remediation', 'This remediation has not been released to you.', 'Wait for teacher approval.')
        if plan:
            from .completion import content_version, quest_snapshot
            expected = plan.generation_metadata.get('released_content_versions', {}).get(purpose)
            if plan.released_by_id != classroom.teacher_id or not expected or content_version(quest_snapshot(assignment.quest)) != expected:
                return result('remediation_changed', 'This reviewed assignment changed after release.', 'Ask your teacher for a newly reviewed assignment.')
        if plan and purpose == 'followup' and (not plan.practice_attempt_id or not plan.practice_attempt.completed_at):
            return result('practice_incomplete', 'Complete the approved practice before starting the follow-up.', 'Open the practice in your targeted review.')
    if module and not module_prerequisite_valid(module):
        return result('invalid_prerequisite', 'The module prerequisite is invalid.', 'Ask your teacher to repair the learning path.')
    states = []
    if getattr(classroom, f'term{skill.term_number}_locked', True):
        states.append(result('term_locked', 'Your teacher has not released this term.', 'Wait for the term release or ask your teacher for access.'))
    if module and module.unlock_at and module.unlock_at > timezone.now():
        states.append(result('scheduled_release', 'This module is not released yet.', 'Return after the scheduled release or ask your teacher for access.'))
    if module and module.prerequisite_id:
        prior = module.prerequisite
        items = prior.items.filter(status='published')
        if not prior.is_published or not items.exists() or items.exclude(pk__in=LessonItemProgress.objects.filter(student=user).values('item_id')).exists():
            states.append(result('prerequisite_incomplete', 'Complete the prerequisite module first.', 'Complete every published item in the prerequisite module or ask your teacher for access.'))
    states.append(prerequisite_status(user, classroom, skill))
    return apply_override(user, states, module=module, assignment=assignment)


def module_status(user, module):
    return learning_status(user, module.class_ref, module.skill, module=module)


def item_status(user, item):
    status = module_status(user, item.module)
    if not status['available']:
        return status
    if item.status != 'published':
        return result('unpublished', 'This item is not published.', 'Wait for your teacher to publish it.')
    if (item.ai_generated or item.type == 'ai_lesson') and (not item.reviewed_at or item.reviewed_by_id != item.module.class_ref.teacher_id):
        return result('unreviewed', 'This generated lesson has not been reviewed by your class teacher.', 'Wait for teacher review.')
    if item.type == 'activity' and item.quest_id:
        reviewed = quest_review_status(item.quest)
        if not reviewed['available']:
            return reviewed
    return status


def quest_review_status(quest):
    from sinag_core.models import LessonTemplate
    template = LessonTemplate.objects.filter(published_quest=quest).first()
    if template and (not template.approved_at or not template.approved_by_id or template.approved_by_id != template.created_by_id
            or template.skill_id != quest.skill_id or not template.queue_items.filter(status='approved', reviewed_by_id=template.approved_by_id).exists()):
        return result('unreviewed', 'This generated quiz has not been approved by its teacher.', 'Wait for teacher approval.')
    return result()
