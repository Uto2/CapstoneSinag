"""One server-side policy for summaries, reads, grading and completion."""
from django.utils import timezone
from sinag_core.models import Enrollment, LessonItemProgress, UserMastery, LearningAccessOverride, Skill
from .mastery import MASTERY_THRESHOLD, mastered_filter

OVERRIDABLE_GATES = {'term_locked', 'scheduled_release', 'prerequisite_incomplete', 'prerequisite_not_mastered'}


class ModuleAvailabilityContext:
    """Bulk policy inputs for one user's class in one read request only.

    Include unpublished modules so prerequisite validation has the same inputs as
    individual reads. Never retain this object between requests or mutations.
    """
    def __init__(self, user, classroom, modules, completed_item_ids, *, scope=None):
        self.owner = (user.pk, user.role, user.school_id, classroom.pk)
        self.scope = scope if scope is not None else class_status(user, classroom)
        self.modules = {module.pk: module for module in modules}
        self.completed = completed_item_ids
        self.edges = list(classroom.skill_prerequisites.values_list('skill_id', 'required_skill_id'))
        self.cyclic = graph_has_cycle(self.edges)
        from .mastery import mastery_state
        records = list(UserMastery.objects.filter(user=user))
        self.mastery_scores = {str(m.skill_id): float(m.p_l) for m in records}
        self.mastered = {str(m.skill_id) for m in records if mastery_state(m)['is_mastered']}
        from .topic_progression import ordered_topics, previous_topics, bulk_topic_quiz_progress, ensure_persistent_unlocks
        self.topics = ordered_topics(classroom)
        self.previous_topics = previous_topics(self.topics)
        self.topic_quiz_progress = bulk_topic_quiz_progress(user, classroom, self.topics)
        self.unlocked_topics = ensure_persistent_unlocks(
            user, classroom, topics=self.topics, progress_map=self.topic_quiz_progress
        )
        from .mastery import teacher_generated_quest_ids
        activity_quest_ids = [
            item.quest_id
            for module in modules
            for item in module.items.all()
            if item.status == 'published' and item.type == 'activity' and item.quest_id
        ]
        self.excluded_teacher_quest_ids = teacher_generated_quest_ids(activity_quest_ids)
        self.topic_targets = {
            str(module.skill_id) for module in modules
            if module.is_published and any(
                item.type == 'activity' and item.quest_id
                and not item.ai_generated
                and item.quest_id not in self.excluded_teacher_quest_ids
                for item in module.items.all() if item.status == 'published'
            )
        }
        self.overrides = {}
        self.quest_reviews = {}
        for grant in LearningAccessOverride.objects.filter(
            student=user, module_id__in=self.modules,
            revoked_at__isnull=True, expires_at__gt=timezone.now(),
        ).order_by('-created_at'):
            self.overrides.setdefault(grant.module_id, []).append(grant)
        self.published_items = {}
        for module in modules:
            module.class_ref = classroom
            self.published_items[module.pk] = [
                item for item in module.items.all()
                if item.status == 'published'
                and item.type != 'poll'
                and not (item.type == 'activity' and (item.ai_generated or item.quest_id in self.excluded_teacher_quest_ids))
            ]

    def check_scope(self, user, classroom):
        if self.owner != (user.pk, user.role, user.school_id, classroom.pk):
            raise ValueError('Availability context belongs to a different user or class.')

    def prerequisite_valid(self, module):
        seen = {module.pk}
        current_id = module.prerequisite_id
        while current_id:
            current = self.modules.get(current_id)
            if current_id in seen or current is None or current.class_ref_id != module.class_ref_id:
                return False
            seen.add(current_id)
            current_id = current.prerequisite_id
        return True

    def prerequisite_complete(self, module):
        prior = self.modules.get(module.prerequisite_id)
        items = self.published_items.get(module.prerequisite_id, [])
        return bool(prior and prior.is_published and items and all(item.pk in self.completed for item in items))


def result(code=None, detail=None, next_action=None):
    return {'available': code is None, 'code': code, 'detail': detail, 'next_action': next_action}


def class_status(user, classroom, *, enrollment=None):
    enrolled_ok = (
        enrollment is not None
        and enrollment.student_id == user.pk
        and enrollment.enrolled_class_id == classroom.pk
    )
    if user.role != 'student' or (not enrolled_ok and not Enrollment.objects.filter(student=user, enrolled_class=classroom).exists()):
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


def prerequisite_status(user, classroom, skill, context=None):
    edges = context.edges if context else list(classroom.skill_prerequisites.values_list('skill_id', 'required_skill_id'))
    if (context.cyclic if context else graph_has_cycle(edges)):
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
    if not required:
        return result()
    mastered = context.mastered if context else {str(pk) for pk in UserMastery.objects.filter(mastered_filter(), user=user, skill_id__in=required).values_list('skill_id', flat=True)}
    if required - mastered:
        return result('prerequisite_not_mastered', 'A prerequisite skill has not yet been mastered.', 'Complete an independent assessment for the prerequisite skill or ask your teacher for access.')
    return result()


def topic_sequence_status(user, classroom, skill, context=None):
    if context is None and getattr(user, 'role', None) == 'student':
        from sinag_core.models import StudentTopicUnlock
        if StudentTopicUnlock.objects.filter(student=user, class_ref=classroom, skill=skill).exists():
            return result()
    from .topic_progression import (
        ordered_topics,
        previous_topics,
        bulk_topic_quiz_progress,
        ensure_persistent_unlocks,
    )
    topics = context.topics if context else ordered_topics(classroom)
    if not topics:
        return result()
    progress_map = context.topic_quiz_progress if context else bulk_topic_quiz_progress(user, classroom, topics)
    unlocked = (
        context.unlocked_topics
        if context
        else ensure_persistent_unlocks(user, classroom, topics=topics, progress_map=progress_map)
    )
    if str(skill.pk) in unlocked:
        return result()

    # Check earlier terms first
    earlier_incomplete = next(
        (
            topic
            for topic in topics
            if topic.term_number < skill.term_number
            and not progress_map.get(str(topic.pk), {}).get('completes_progression')
        ),
        None,
    )
    if earlier_incomplete is not None:
        prev_prog = progress_map.get(str(earlier_incomplete.pk), {})
        if prev_prog.get('assigned_count', 0) == 0 and not prev_prog.get('is_skipped'):
            return result(
                'previous_term_incomplete',
                f'Waiting for quizzes to be assigned in {earlier_incomplete.name}.',
                'Ask your teacher to assign quizzes or skip that topic.',
            )
        return result(
            'previous_term_incomplete',
            f'Complete all quizzes in {earlier_incomplete.name} to unlock.',
            f'Complete every assigned quiz in Term {earlier_incomplete.term_number}.',
        )

    previous = (context.previous_topics if context else previous_topics(topics)).get(str(skill.pk))
    if previous is None:
        return result()
    prev_prog = progress_map.get(str(previous.pk), {})
    if prev_prog.get('assigned_count', 0) == 0 and not prev_prog.get('is_skipped'):
        return result(
            'previous_topic_empty',
            f'Waiting for quizzes to be assigned in {previous.name}.',
            'Ask your teacher to assign quizzes or skip that topic.',
        )
    return result(
        'previous_topic_incomplete',
        f'Complete all quizzes in {previous.name} to unlock.',
        'Complete all assigned quizzes in the previous topic to unlock this one.',
    )


def module_prerequisite_valid(module):
    seen = {module.pk}
    current = module.prerequisite
    while current:
        if current.pk in seen or current.class_ref_id != module.class_ref_id:
            return False
        seen.add(current.pk); current = current.prerequisite
    return True


def apply_override(user, statuses, *, module=None, assignment=None, context=None):
    blocked = [state for state in statuses if not state['available']]
    if not blocked:
        return result()
    if any(state['code'] not in OVERRIDABLE_GATES for state in blocked):
        return next(state for state in blocked if state['code'] not in OVERRIDABLE_GATES)
    if context and module:
        overrides = context.overrides.get(module.pk, [])
    elif context and assignment and hasattr(context, 'assignment_overrides'):
        overrides = context.assignment_overrides.get(assignment.pk, [])
    else:
        overrides = LearningAccessOverride.objects.filter(student=user, revoked_at__isnull=True, expires_at__gt=timezone.now())
        overrides = overrides.filter(module=module) if module else overrides.filter(assignment=assignment) if assignment else overrides.none()
        overrides = overrides.order_by('-created_at')
    # The original grantor must still own the target class.
    for grant in overrides:
        classroom = module.class_ref if module else assignment.class_ref
        if grant.placement_attempt_id:
            evidence = grant.placement_evidence
            if (not module or grant.gates != ['prerequisite_incomplete']
                    or evidence.get('prerequisite_id') != str(module.prerequisite_id)
                    or evidence.get('target_skill_id') != str(module.skill_id)):
                continue
            prior = context.modules.get(module.prerequisite_id) if context else module.prerequisite
            if not prior or not prior.is_published or evidence.get('prerequisite_skill_id') != str(prior.skill_id):
                continue
        if grant.granted_by_id == classroom.teacher_id and all(state['code'] in grant.gates for state in blocked):
            return {**result(), 'override_id': str(grant.pk), 'overridden_gates': [state['code'] for state in blocked],
                **({'placement_exemption': True, 'placement_attempt_id': str(grant.placement_attempt_id)} if grant.placement_attempt_id else {})}
    return blocked[0]


def learning_status(user, classroom, skill, *, module=None, assignment=None, context=None, reading_only=False):
    if context:
        context.check_scope(user, classroom)
    scope = context.scope if context else class_status(user, classroom)
    if not scope['available']:
        return scope
    school_id = classroom.teacher.school_id if classroom.teacher_id else user.school_id
    if skill.school_id is not None and skill.school_id != school_id:
        return result('school_mismatch', 'This topic belongs to another school.', 'Return to your class curriculum.')
    override = getattr(skill, '_school_override', None)
    if override is None and skill.school_id is None and school_id is not None:
        if not (context and any(t.pk == skill.pk for t in context.topics)):
            from .school_skills import get_school_override
            override = get_school_override(skill, school_id)
    if override is not None and override.is_hidden:
        return result('topic_unavailable', 'This topic is not part of your school curriculum.', 'Return to your class curriculum.')
    effective_grade = override.grade_level if (override is not None and override.grade_level is not None) else skill.grade_level
    effective_term = override.term_number if (override is not None and override.term_number is not None) else skill.term_number
    if effective_grade != classroom.grade_level:
        return result('wrong_grade', 'This skill does not match your class grade.', 'Ask your teacher for the correct curriculum.')
    if module and not module.is_published:
        return result('unpublished', 'This module is not published.', 'Wait for your teacher to publish it.')
    if assignment and not assignment.is_active:
        return result('not_assigned', 'This quiz is no longer assigned.', 'Return to your class library.')
    if assignment and getattr(assignment.quest, 'content_origin', None) == 'teacher_quiz' and getattr(assignment.quest, 'quiz_status', 'published') != 'published':
        return result('unpublished', 'This quiz is not published.', 'Wait for your teacher to publish it.')
    if assignment and assignment.target_student_id and assignment.target_student_id != user.pk:
        return result('targeted_assignment', 'This practice is assigned to another student.', 'Return to your own assignments.')
    if assignment:
        if context and hasattr(context, 'assignment_plans'):
            plan, purpose = context.assignment_plans.get(assignment.pk, (None, None))
        elif assignment.target_student_id is not None or getattr(assignment.quest, 'content_origin', None) == 'remediation':
            from .remediation import assignment_plan
            plan, purpose = assignment_plan(assignment)
        else:
            plan, purpose = None, None
        if plan and (not plan.released_at or plan.source_attempt.student_id != user.pk):
            return result('unreleased_remediation', 'This remediation has not been released to you.', 'Wait for teacher approval.')
        if plan:
            from .completion import content_version, quest_snapshot
            expected = plan.generation_metadata.get('released_content_versions', {}).get(purpose)
            cached_snap = getattr(assignment.quest, '_cached_start_snapshot', None)
            if cached_snap is None:
                cached_snap = quest_snapshot(assignment.quest, include_review_order=True)
                assignment.quest._cached_start_snapshot = cached_snap
            if plan.released_by_id != classroom.teacher_id or not expected or content_version(cached_snap) != expected:
                return result('remediation_changed', 'This reviewed assignment changed after release.', 'Ask your teacher for a newly reviewed assignment.')
        if plan and purpose == 'followup' and plan.practice_assignment_id and (not plan.practice_attempt_id or not plan.practice_attempt.completed_at):
            return result('practice_incomplete', 'Complete the approved practice before starting the follow-up.', 'Open the practice in your targeted review.')
    if module and not (context.prerequisite_valid(module) if context else module_prerequisite_valid(module)):
        return result('invalid_prerequisite', 'The module prerequisite is invalid.', 'Ask your teacher to repair the learning path.')
    states = []
    if getattr(classroom, f'term{effective_term}_locked', True):
        states.append(result('term_locked', 'Your teacher has not released this term.', 'Wait for the term release or ask your teacher for access.'))
    if module and module.unlock_at and module.unlock_at > timezone.now():
        states.append(result('scheduled_release', 'This module is not released yet.', 'Return after the scheduled release or ask your teacher for access.'))
    if module and module.prerequisite_id:
        if context:
            complete = context.prerequisite_complete(module)
        else:
            prior = module.prerequisite
            items = prior.items.filter(status='published').exclude(type='poll')
            complete = prior.is_published and items.exists() and not items.exclude(pk__in=LessonItemProgress.objects.filter(student=user).values('item_id')).exists()
        if not complete:
            states.append(result('prerequisite_incomplete', 'Complete the prerequisite module first.', 'Complete every published item in the prerequisite module or ask your teacher for access.'))
    if not reading_only:
        states.append(prerequisite_status(user, classroom, skill, context))
        states.append(topic_sequence_status(user, classroom, skill, context))
    return apply_override(user, states, module=module, assignment=assignment, context=context)


def module_status(user, module, context=None):
    return learning_status(user, module.class_ref, module.skill, module=module, context=context)


def item_status(user, item, context=None, *, review_checked=False):
    status = module_status(user, item.module, context)
    if not status['available']:
        return status
    if item.type == 'poll':
        return result('unavailable', 'Polls are no longer part of student learning.', 'Open your topic to continue.')
    if item.status != 'published':
        return result('unpublished', 'This item is not published.', 'Wait for your teacher to publish it.')
    if (item.ai_generated or item.type == 'ai_lesson') and (not item.reviewed_at or item.reviewed_by_id != item.module.class_ref.teacher_id):
        return result('unreviewed', 'This generated lesson has not been reviewed by your class teacher.', 'Wait for teacher review.')
    if item.type == 'activity' and item.quest_id and not review_checked:
        if context:
            if item.quest_id not in context.quest_reviews:
                context.quest_reviews[item.quest_id] = quest_review_status(item.quest)
            reviewed = context.quest_reviews[item.quest_id]
        else:
            reviewed = quest_review_status(item.quest)
        if not reviewed['available']:
            return reviewed
    return status


def quest_review_status(quest):
    from sinag_core.models import LessonTemplate
    if getattr(quest, 'content_origin', None) == 'teacher_quiz':
        if getattr(quest, 'quiz_status', 'published') != 'published':
            return result('unpublished', 'This quiz is still a draft.', 'Wait for your teacher to publish it.')
        return result()
    template = LessonTemplate.objects.filter(published_quest=quest).first()
    if not template and quest.content_origin not in ('core_pool', 'question_bank') and quest.problems.filter(is_generated=True).exists():
        return result('unreviewed', 'Awaiting teacher approval.', 'Return when your teacher approves the question.')
    if template and (not template.approved_at or not template.approved_by_id or template.approved_by_id != template.created_by_id
            or template.skill_id != quest.skill_id or not template.queue_items.filter(status='approved', reviewed_by_id=template.approved_by_id).exists()):
        return result('unreviewed', 'This generated quiz has not been approved by its teacher.', 'Wait for teacher approval.')
    return result()
