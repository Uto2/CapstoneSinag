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


def ordered_topics(classroom):
    filtered = list(
        Skill.objects.filter(grade_level=classroom.grade_level)
        .filter(
            (Q(deped_code__isnull=False) & ~Q(deped_code=''))
            | Q(modules__class_ref=classroom)
            | Q(quests__assignments__class_ref=classroom)
            | Q(parent_skill__isnull=False)
            | Q(sub_skills__isnull=False)
        )
        .distinct()
    )
    if filtered:
        return sorted(filtered, key=skill_curriculum_sort_key)
    return sorted(Skill.objects.filter(grade_level=classroom.grade_level), key=skill_curriculum_sort_key)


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
