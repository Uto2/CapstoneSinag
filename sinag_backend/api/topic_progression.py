"""Completion-based topic progression, persistent unlocks, and shared curriculum ordering."""
from django.db.models import Q
from sinag_core.models import (
    ClassTopicSetting,
    QuestAssignment,
    QuestAttempt,
    Skill,
    StudentTopicUnlock,
)
from sinag_core.curriculum_sequence import skill_curriculum_sort_key


LEGACY_TEST_SKILL_NAMES = ('Master Test Skill', 'test 3rd', 'Verify Test Skill')


def ordered_topics(classroom):
    from .school_skills import visible_skills_for_school

    school_id = classroom.teacher.school_id if classroom.teacher_id else None
    legacy_filter = Q()
    for name in LEGACY_TEST_SKILL_NAMES:
        legacy_filter |= Q(name__iexact=name)

    attached_to_class = (
        Q(modules__class_ref=classroom)
        | Q(quests__assignments__class_ref=classroom)
    )
    filtered = visible_skills_for_school(
        school_id,
        grade_level=classroom.grade_level,
        extra_filter=(~legacy_filter | attached_to_class),
    )
    if filtered:
        return sorted(filtered, key=skill_curriculum_sort_key)
    fallback = visible_skills_for_school(school_id, grade_level=classroom.grade_level)
    return sorted(fallback, key=skill_curriculum_sort_key)


def previous_topics(topics):
    previous_by_term = {}
    result = {}
    for topic in topics:
        result[str(topic.pk)] = previous_by_term.get(topic.term_number)
        previous_by_term[topic.term_number] = topic
    return result


def bulk_topic_quiz_progress(student, classroom, topics):
    """Compute per-topic Teacher Quiz progress for (student, classroom) in 3 queries.

    Counts ONLY active, published, class-scoped Teacher Quizzes (`content_origin='teacher_quiz'`).
    Drafts, withdrawn quizzes, remedials, and Extra Practice are excluded.
    """
    skill_ids = [t.pk for t in topics]
    if not skill_ids:
        return {}

    active_assignments = list(
        QuestAssignment.objects.filter(
            class_ref=classroom,
            target_student__isnull=True,
            is_active=True,
            quest__content_origin='teacher_quiz',
            quest__quiz_status='published',
            quest__skill_id__in=skill_ids,
        ).values('id', 'quest_id', 'quest__skill_id')
    )
    assignments_by_skill = {str(sid): [] for sid in skill_ids}
    assignment_ids = []
    quest_ids = []
    for row in active_assignments:
        sid = str(row['quest__skill_id'])
        assignments_by_skill.setdefault(sid, []).append(row)
        assignment_ids.append(row['id'])
        quest_ids.append(row['quest_id'])

    completed_assignment_ids = set()
    completed_quest_ids = set()
    if assignment_ids:
        for aid, qid in QuestAttempt.objects.filter(
            student=student,
            class_ref=classroom,
            state='finalized',
            completed_at__isnull=False,
        ).filter(
            Q(assignment_id__in=assignment_ids) | Q(quest_id__in=quest_ids)
        ).values_list('assignment_id', 'quest_id'):
            if aid:
                completed_assignment_ids.add(aid)
            if qid:
                completed_quest_ids.add(qid)

    skipped_skill_ids = {
        str(sid)
        for sid in ClassTopicSetting.objects.filter(
            class_ref=classroom,
            skill_id__in=skill_ids,
            skip_in_progression=True,
        ).values_list('skill_id', flat=True)
    }

    progress_map = {}
    for topic in topics:
        sid = str(topic.pk)
        rows = assignments_by_skill.get(sid, [])
        assigned_count = len(rows)
        completed_count = sum(
            1
            for r in rows
            if r['id'] in completed_assignment_ids or r['quest_id'] in completed_quest_ids
        )
        progress_percent = round(completed_count / assigned_count * 100) if assigned_count > 0 else 0
        is_skipped = sid in skipped_skill_ids
        completes_progression = (
            (assigned_count > 0 and completed_count >= assigned_count)
            or (assigned_count == 0 and is_skipped)
        )
        progress_map[sid] = {
            'assigned_count': assigned_count,
            'completed_count': completed_count,
            'progress_percent': progress_percent,
            'is_skipped': is_skipped,
            'completes_progression': completes_progression,
            'has_assigned_quizzes': assigned_count > 0,
            'empty_message': 'No quizzes assigned yet' if assigned_count == 0 else '',
        }
    return progress_map


def topic_teacher_quiz_progress(student, classroom, skill):
    return bulk_topic_quiz_progress(student, classroom, [skill]).get(
        str(skill.pk),
        {
            'assigned_count': 0,
            'completed_count': 0,
            'progress_percent': 0,
            'is_skipped': False,
            'completes_progression': False,
            'has_assigned_quizzes': False,
            'empty_message': 'No quizzes assigned yet',
        },
    )


def topic_island_empty_status(progress):
    """Lock a topic island when it has 0 active teacher quizzes and Skip in progression is OFF."""
    from .availability import result as avail_result

    assigned = int((progress or {}).get('assigned_count') or 0)
    is_skipped = bool((progress or {}).get('is_skipped', False))
    if assigned <= 0 and not is_skipped:
        return avail_result(
            'no_assigned_quizzes',
            'This topic has no teacher-assigned quiz yet.',
            'Ask your teacher to assign a quiz or turn on Skip in progression.',
        )
    return avail_result()


def adaptive_quiz_access_status(student, classroom, skill, *, progress=None):
    """Gate adaptive / Question Bank quizzes on 100% completion of teacher-assigned quizzes in this topic.

    Requires at least 1 active published teacher-assigned quiz AND 100% completion
    (completed_count >= assigned_count). Topics with 0 assigned quizzes keep the
    adaptive quiz locked even if Skip in progression is activated.
    """
    from .availability import result as avail_result

    q_prog = progress if progress is not None else topic_teacher_quiz_progress(student, classroom, skill)
    assigned = int(q_prog.get('assigned_count') or 0)
    completed = int(q_prog.get('completed_count') or 0)
    pct = int(q_prog.get('progress_percent') or 0)

    if assigned <= 0:
        return {
            **avail_result(
                'no_teacher_quizzes_assigned',
                'Adaptive quiz is locked until your teacher assigns quizzes and you reach 100% quiz progress in this topic.',
                'Wait for your teacher to assign quizzes for this topic.',
            ),
            'completed_count': 0,
            'assigned_count': 0,
            'progress_percent': 0,
        }
    if completed < assigned:
        return {
            **avail_result(
                'teacher_quizzes_incomplete',
                f'Complete all teacher-assigned quizzes in this topic first ({completed} of {assigned} completed, {pct}%).',
                'Finish every assigned quiz in this topic to unlock the adaptive quiz.',
            ),
            'completed_count': completed,
            'assigned_count': assigned,
            'progress_percent': pct,
        }
    return {
        **avail_result(),
        'completed_count': completed,
        'assigned_count': assigned,
        'progress_percent': 100,
    }


def ensure_persistent_unlocks(student, classroom, *, topics=None, progress_map=None):
    """Evaluate completion-based topic progression and persist earned unlocks permanently.

    Earned StudentTopicUnlock rows are NEVER revoked if a teacher later adds a new quiz
    or if subsequent answers lower BKT mastery.
    """
    if student is None or getattr(student, 'role', None) != 'student':
        return set()
    if topics is None:
        topics = ordered_topics(classroom)
    if not topics:
        return set()
    if progress_map is None:
        progress_map = bulk_topic_quiz_progress(student, classroom, topics)

    unlocked = {
        str(sid)
        for sid in StudentTopicUnlock.objects.filter(
            student=student, class_ref=classroom
        ).values_list('skill_id', flat=True)
    }

    by_term = {}
    for topic in topics:
        by_term.setdefault(topic.term_number, []).append(topic)

    sorted_terms = sorted(by_term.keys())
    to_create = []
    earlier_terms_complete = True

    for term_idx, term in enumerate(sorted_terms):
        term_topics = by_term[term]
        for idx, topic in enumerate(term_topics):
            sid = str(topic.pk)
            if sid in unlocked:
                continue
            if term_idx == 0 and idx == 0:
                unlocked.add(sid)
                to_create.append(
                    StudentTopicUnlock(
                        student=student,
                        class_ref=classroom,
                        skill=topic,
                        unlock_reason='initial',
                    )
                )
            elif idx == 0:
                # First topic of Term 2 or 3 unlocks once every earlier-term topic completes progression
                if earlier_terms_complete:
                    unlocked.add(sid)
                    to_create.append(
                        StudentTopicUnlock(
                            student=student,
                            class_ref=classroom,
                            skill=topic,
                            unlock_reason='quizzes_completed',
                        )
                    )
            else:
                prev_topic = term_topics[idx - 1]
                prev_sid = str(prev_topic.pk)
                prev_prog = progress_map.get(prev_sid, {})
                if prev_sid in unlocked and prev_prog.get('completes_progression'):
                    reason = (
                        'teacher_skipped'
                        if (prev_prog.get('assigned_count', 0) == 0 and prev_prog.get('is_skipped'))
                        else 'quizzes_completed'
                    )
                    unlocked.add(sid)
                    to_create.append(
                        StudentTopicUnlock(
                            student=student,
                            class_ref=classroom,
                            skill=topic,
                            unlock_reason=reason,
                        )
                    )

        if any(not progress_map.get(str(t.pk), {}).get('completes_progression') for t in term_topics):
            earlier_terms_complete = False

    if to_create:
        StudentTopicUnlock.objects.bulk_create(to_create, ignore_conflicts=True)

    return unlocked
