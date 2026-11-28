"""Student topic entry, continuous delivery, and session-scoped summaries."""
from django.db import transaction
from django.db.models import Q
from django.shortcuts import get_object_or_404
from django.utils import timezone
from rest_framework.views import APIView
from rest_framework.permissions import IsAuthenticated
from rest_framework.exceptions import PermissionDenied, ValidationError
from rest_framework.response import Response
from sinag_core.models import (TopicSession, Skill, Enrollment, QuestAttempt, QuestAssignment,
    LessonItem, UserMastery, SinagUser, Interaction, Class)
from .access import require_status, require_quest_access
from .availability import learning_status
from .mastery import mastery_state


def scope(user, skill_id):
    if user.role != 'student':
        raise PermissionDenied('Student account required.')
    enrollment = Enrollment.objects.filter(student=user).select_related('enrolled_class').order_by('-enrolled_at').first()
    if not enrollment:
        raise PermissionDenied('Join a class first.')
    skill = get_object_or_404(Skill, pk=skill_id)
    require_status(learning_status(user, enrollment.enrolled_class, skill))
    return enrollment.enrolled_class, skill


def mastered(user, skill):
    return mastery_state(UserMastery.objects.filter(user=user, skill=skill).first())['is_mastered']


def destination(attempt):
    return {'quest_id': str(attempt.quest_id), 'assignment_id': str(attempt.assignment_id) if attempt.assignment_id else None,
        'completion_item_id': str(attempt.item_id) if attempt.item_id else None,
        'attempt_id': str(attempt.pk), 'delivery_mode': attempt.quest.delivery_mode}


def exposed_question_keys(user, skill):
    """Question text, not only quest IDs, determines whether content is fresh."""
    from .remediation import question_key
    return {question_key(row.get('problem__text', ''))
        for snapshot in QuestAttempt.objects.filter(student=user, quest__skill=skill).values_list(
            'content_snapshot', flat=True)
        for row in (snapshot or []) if row.get('problem__text')}


def has_fresh_questions(quest, exposed):
    from .completion import quest_snapshot
    from .remediation import question_key
    keys = {question_key(row.get('problem__text', '')) for row in quest_snapshot(quest)
        if row.get('problem__text')}
    return bool(keys) and not keys.intersection(exposed)


def candidate(user, classroom, skill):
    # Resume unfinished evidence before allocating more questions.
    finalized_quests = QuestAttempt.objects.filter(student=user, class_ref=classroom,
        quest__skill=skill, completed_at__isnull=False).values_list('quest_id', flat=True)
    from .mastery import is_homework_attempt
    for attempt in QuestAttempt.objects.filter(student=user, class_ref=classroom, quest__skill=skill,
            state='in_progress', completed_at__isnull=True).exclude(quest_id__in=finalized_quests).select_related(
                'quest', 'assignment').order_by('started_at'):
        if is_homework_attempt(attempt):
            continue
        try:
            require_quest_access(user, attempt.quest, attempt.item_id, attempt.assignment_id)
            return destination(attempt)
        except PermissionDenied:
            continue
    from .mastery_followup import pending_activity
    pending = pending_activity(user, classroom, skill)
    if pending and pending.get('assignment_id'):
        return pending
    # A required remedial draft blocks other quizzes until the teacher releases it.
    if pending and pending.get('support_kind') == 'remedial':
        return None
    seen = set(QuestAttempt.objects.filter(student=user, quest__skill=skill).values_list('quest_id', flat=True))
    exposed = exposed_question_keys(user, skill)
    from .mastery import teacher_generated_quest_ids
    activity_items = list(
        LessonItem.objects.filter(
            module__class_ref=classroom, module__skill=skill,
            module__is_published=True,
            type='activity', status='published', quest__isnull=False,
            ai_generated=False,
        ).exclude(quest_id__in=seen).select_related('quest', 'module').order_by('module__order', 'order', 'created_at')
    )
    excluded_teacher_quests = teacher_generated_quest_ids([it.quest_id for it in activity_items])
    # Step 1: Always serve the common initial baseline assessment (fixed) FIRST.
    baseline_items = [
        it for it in activity_items
        if it.quest.delivery_mode == 'fixed' and it.quest_id not in excluded_teacher_quests
    ]
    for item in baseline_items:
        try:
            require_quest_access(user, item.quest, item.pk)
            if not has_fresh_questions(item.quest, exposed):
                continue
            return {'quest_id': str(item.quest_id), 'completion_item_id': str(item.pk)}
        except PermissionDenied:
            continue

    # Step 2: Bank-wide adaptive delivery (shared per-item Question Bank, 1 item at a time, min 4 / max 6).
    if classroom.adaptive_engine_enabled:
        from .question_bank import get_or_create_bank_quest, unseen_bank_items
        if unseen_bank_items(user, classroom, skill, limit=1):
            bank_quest = get_or_create_bank_quest(classroom, skill)
            try:
                require_quest_access(user, bank_quest)
                return {'quest_id': str(bank_quest.pk), 'delivery_mode': 'adaptive'}
            except PermissionDenied:
                pass

    # Step 3: Any targeted student assignments (e.g. teacher-approved extra questions) or legacy adaptive items.
    for assignment in QuestAssignment.objects.filter(class_ref=classroom, is_active=True,
            quest__skill=skill, target_student=user).exclude(
                quest_id__in=seen).select_related('quest').order_by('-assigned_at'):
        item = assignment.quest.lesson_items.filter(module__class_ref=classroom, status='published').first()
        try:
            require_quest_access(user, assignment.quest, item.pk if item else None, assignment.pk)
            if not has_fresh_questions(assignment.quest, exposed):
                continue
            return {'quest_id': str(assignment.quest_id), 'assignment_id': str(assignment.pk),
                'completion_item_id': str(item.pk) if item else None}
        except PermissionDenied:
            continue

    adaptive_items = [
        it for it in activity_items
        if it.quest.delivery_mode != 'fixed' and it.quest_id not in excluded_teacher_quests
    ]
    for item in adaptive_items:
        try:
            require_quest_access(user, item.quest, item.pk)
            if not has_fresh_questions(item.quest, exposed):
                continue
            return {'quest_id': str(item.quest_id), 'completion_item_id': str(item.pk)}
        except PermissionDenied:
            continue
    return None


class TopicEntryView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request, skill_id):
        classroom, skill = scope(request.user, skill_id)
        is_mastered = mastered(request.user, skill)
        next_item = None if is_mastered else candidate(request.user, classroom, skill)
        from .mastery_followup import pending_activity
        pending = None if is_mastered else pending_activity(request.user, classroom, skill)
        awaiting_kind = None
        shortage_tier = None
        if not is_mastered and not next_item:
            if pending and pending.get('support_kind') == 'remedial':
                awaiting_kind = 'remedial_required'
            else:
                awaiting_kind = 'additional_mastery_questions'
                # Record a deduplicated bank shortage when a class uses the Question Bank.
                from sinag_core.models import QuestionBankItem
                if QuestionBankItem.objects.filter(
                    Q(class_ref=classroom) | Q(class_ref__isnull=True),
                    skill=skill,
                    usage_mode='bank',
                ).exists():
                    from .question_bank import current_student_tier, record_bank_shortage
                    shortage = record_bank_shortage(request.user, classroom, skill)
                    shortage_tier = shortage.difficulty_tier or current_student_tier(request.user, skill)
        payload = {
            'skill_id': str(skill.pk),
            'title': skill.name,
            'status': 'mastered' if is_mastered else
                'continue' if next_item and next_item.get('attempt_id') else 'start' if next_item else 'awaiting_teacher',
            'awaiting_kind': awaiting_kind,
            **({'shortage_tier': shortage_tier} if shortage_tier else {}),
        }
        if next_item and next_item.get('quest_id'):
            from sinag_core.models import QuestLine
            quest = QuestLine.objects.filter(pk=next_item['quest_id']).only('name', 'delivery_mode').first()
            payload['quest_id'] = str(next_item['quest_id'])
            if quest:
                payload['quest_name'] = quest.name
                payload['delivery_mode'] = quest.delivery_mode
            if next_item.get('assignment_id'):
                payload['assignment_id'] = str(next_item['assignment_id'])
            if next_item.get('completion_item_id'):
                payload['completion_item_id'] = str(next_item['completion_item_id'])
        return Response(payload)

    @transaction.atomic
    def post(self, request, skill_id):
        classroom, skill = scope(request.user, skill_id)
        Class.objects.select_for_update().get(pk=classroom.pk)
        SinagUser.objects.select_for_update().get(pk=request.user.pk)
        session, _ = TopicSession.objects.get_or_create(student=request.user, class_ref=classroom, skill=skill, ended_at=None)
        return Response({'session_id': str(session.pk)})


class TopicSessionView(APIView):
    permission_classes = [IsAuthenticated]

    def owned(self, request, session_id):
        session = get_object_or_404(TopicSession.objects.select_related('skill', 'class_ref'), pk=session_id, student=request.user)
        classroom, _ = scope(request.user, session.skill_id)
        if classroom.pk != session.class_ref_id:
            raise PermissionDenied('This session belongs to an earlier class.')
        return session

    def _summary_payload(self, user, session):
        end = session.ended_at or timezone.now()
        attempts = list(session.attempts.all())
        rows = list(Interaction.objects.filter(user=user, attempt__in=attempts,
            timestamp__gte=session.started_at, timestamp__lte=end).select_related('step').order_by('timestamp'))
        review = []
        if session.ended_at:
            snapshots = {str(row['id']): row for a in attempts for row in (a.content_snapshot or [])}
            for row in rows:
                saved = snapshots.get(str(row.step_id), {})
                review.append({'id': str(row.pk), 'question': saved.get('problem__text', ''),
                    'answer': row.normalized_answer, 'correct': row.is_correct,
                    'expected': saved.get('expected_display') or ''})
        mastery = UserMastery.objects.filter(user=user, skill=session.skill).first()
        return {'session_id': str(session.pk), 'skill_id': str(session.skill_id), 'title': session.skill.name,
            'ended': bool(session.ended_at), 'end_reason': session.end_reason,
            'answered': len(rows), 'correct': sum(row.is_correct is True for row in rows),
            'xp': sum(row.xp_awarded or 0 for row in rows), 'mastered': mastered(user, session.skill),
            'mastery': mastery.p_l if mastery else None, 'review': review}

    def get(self, request, session_id):
        session = self.owned(request, session_id)
        return Response(self._summary_payload(request.user, session))

    def post(self, request, session_id):
        session = self.owned(request, session_id)
        if session.ended_at:
            return Response({'status': 'ended', 'session_id': str(session.pk), 'summary': self._summary_payload(request.user, session)})
        action = request.data.get('action')
        with transaction.atomic():
            if action != 'finish':
                Class.objects.select_for_update().get(pk=session.class_ref_id)
            SinagUser.objects.select_for_update().get(pk=request.user.pk)
            session = TopicSession.objects.select_for_update().select_related('skill', 'class_ref').get(pk=session.pk)
            if session.ended_at:
                return Response({'status': 'ended', 'session_id': str(session.pk), 'summary': self._summary_payload(request.user, session)})
            is_mastered = mastered(request.user, session.skill)
            unfinished = session.attempts.filter(completed_at__isnull=True).exclude(state='cancelled').exists()
            if action == 'finish' and (unfinished or not session.attempts.exists()):
                raise ValidationError({'code': 'questions_remaining', 'detail': 'Answer all current questions before finishing.'})
            if action == 'finish' or (is_mastered and not unfinished):
                session.ended_at = timezone.now()
                session.end_reason = 'mastered' if is_mastered else 'student_finished'
                session.save(update_fields=['ended_at', 'end_reason'])
                return Response({'status': 'ended', 'session_id': str(session.pk), 'summary': self._summary_payload(request.user, session)})
            next_item = candidate(request.user, session.class_ref, session.skill)
            if not next_item:
                session.ended_at = timezone.now()
                session.end_reason = 'awaiting_teacher'
                session.save(update_fields=['ended_at', 'end_reason'])
                return Response({'status': 'ended', 'session_id': str(session.pk), 'summary': self._summary_payload(request.user, session)})
            from .completion import start_attempt
            from sinag_core.models import QuestLine
            quest = get_object_or_404(QuestLine, pk=next_item['quest_id'])
            attempt = start_attempt(request.user, quest, next_item.get('completion_item_id'), next_item.get('assignment_id'), topic_entry=True)
            session.attempts.add(attempt)
            return Response({'status': 'ready', **destination(attempt), 'session_id': str(session.pk)})
