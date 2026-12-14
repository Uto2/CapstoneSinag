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
    enrollment = Enrollment.objects.filter(student=user).select_related('enrolled_class__teacher').order_by('-enrolled_at').first()
    if not enrollment:
        raise PermissionDenied('Join a class first.')
    skill = get_object_or_404(Skill, pk=skill_id)
    from .school_skills import resolve_skill_for_school
    resolve_skill_for_school(skill, enrollment.enrolled_class.teacher.school_id)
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
    # Priority 1: Resume an unfinished adaptive / Question Bank / adaptive-remedial run
    # (Teacher Quizzes are resumed directly from the Quizzes tab.)
    finalized_quests = QuestAttempt.objects.filter(student=user, class_ref=classroom,
        quest__skill=skill, completed_at__isnull=False).values_list('quest_id', flat=True)
    from .mastery import is_homework_attempt
    in_progress_runs = list(
        QuestAttempt.objects.filter(
            student=user, class_ref=classroom, quest__skill=skill,
            state='in_progress', completed_at__isnull=True,
        )
        .exclude(quest_id__in=finalized_quests)
        .exclude(quest__content_origin='teacher_quiz')
        .select_related('quest', 'assignment')
        .order_by('started_at')
    )
    # Prefer Question Bank / adaptive runs first when resuming from Floating Island PLAY/RESUME.
    in_progress_runs.sort(
        key=lambda a: (0 if a.quest.content_origin == 'question_bank' or a.quest.delivery_mode == 'adaptive' else 1, a.started_at)
    )
    for attempt in in_progress_runs:
        if is_homework_attempt(attempt):
            continue
        try:
            require_quest_access(user, attempt.quest, attempt.item_id, attempt.assignment_id)
            return destination(attempt)
        except PermissionDenied:
            continue

    # Priority 2: Ready teacher-approved 3-fail adaptive remedial (or blocking awaiting_teacher)
    from .mastery_followup import pending_activity
    pending = pending_activity(user, classroom, skill)
    if pending and pending.get('assignment_id'):
        return pending
    if pending and pending.get('support_kind') == 'remedial':
        return None

    # Priority 3: Go directly into the Adaptive BKT Question Bank when available.
    if classroom.adaptive_engine_enabled:
        from .question_bank import get_or_create_bank_quest, unseen_bank_items
        if unseen_bank_items(user, classroom, skill, limit=1):
            bank_quest = get_or_create_bank_quest(classroom, skill)
            try:
                require_quest_access(user, bank_quest)
                return {'quest_id': str(bank_quest.pk), 'delivery_mode': 'adaptive'}
            except PermissionDenied:
                pass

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

    # Priority 4: Any targeted student adaptive assignments (excluding quiz-failure remedials).
    from sinag_core.models import RemediationPlan
    quiz_failure_assign_ids = set(
        RemediationPlan.objects.filter(
            source_attempt__student=user, skill=skill, origin='quiz_failure',
            followup_assignment_id__isnull=False,
        ).values_list('followup_assignment_id', flat=True)
    )
    for assignment in QuestAssignment.objects.filter(class_ref=classroom, is_active=True,
            quest__skill=skill, target_student=user).exclude(
                quest_id__in=seen).exclude(pk__in=quiz_failure_assign_ids).select_related('quest').order_by('-assigned_at'):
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

    # Priority 5: Fallback to fresh starter module quiz only when no Question Bank items exist yet.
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
    return None


class TopicEntryView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request, skill_id):
        from .topic_progression import adaptive_quiz_access_status

        classroom, skill = scope(request.user, skill_id)
        require_status(adaptive_quiz_access_status(request.user, classroom, skill))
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
        latest_remedial, past_remedials = _adaptive_remedials_summary(request.user, skill)

        payload = {
            'skill_id': str(skill.pk),
            'title': skill.name,
            'status': 'mastered' if is_mastered else
                'continue' if next_item and next_item.get('attempt_id') else 'start' if next_item else 'awaiting_teacher',
            'awaiting_kind': awaiting_kind,
            'latest_remedial': latest_remedial,
            'past_remedials': past_remedials,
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
        from .topic_progression import adaptive_quiz_access_status

        classroom, skill = scope(request.user, skill_id)
        require_status(adaptive_quiz_access_status(request.user, classroom, skill))
        if request.data.get('launch') is not True:
            Class.objects.select_for_update().get(pk=classroom.pk)
            SinagUser.objects.select_for_update().get(pk=request.user.pk)
            session, _ = TopicSession.objects.get_or_create(student=request.user, class_ref=classroom, skill=skill, ended_at=None)
            return Response({'session_id': str(session.pk)})

        # Fast 1-round-trip atomic launch for Floating Island PLAY / RESUME
        if mastered(request.user, skill):
            latest_remedial, past_remedials = _adaptive_remedials_summary(request.user, skill)
            return Response({
                'status': 'mastered',
                'skill_id': str(skill.pk),
                'title': skill.name,
                'latest_remedial': latest_remedial,
                'past_remedials': past_remedials,
            })

        Class.objects.select_for_update().get(pk=classroom.pk)
        SinagUser.objects.select_for_update().get(pk=request.user.pk)
        session, _ = TopicSession.objects.get_or_create(student=request.user, class_ref=classroom, skill=skill, ended_at=None)
        next_item = candidate(request.user, classroom, skill)
        if not next_item:
            latest_remedial, past_remedials = _adaptive_remedials_summary(request.user, skill)
            return Response({
                'status': 'awaiting_teacher',
                'skill_id': str(skill.pk),
                'title': skill.name,
                'session_id': str(session.pk),
                'latest_remedial': latest_remedial,
                'past_remedials': past_remedials,
            })

        from .completion import start_attempt
        from sinag_core.models import QuestLine
        quest = get_object_or_404(QuestLine, pk=next_item['quest_id'])
        attempt = start_attempt(
            request.user,
            quest,
            next_item.get('completion_item_id'),
            next_item.get('assignment_id'),
            topic_entry=True,
        )
        session.attempts.add(attempt)
        dest = destination(attempt)
        start_payload = _build_start_payload(request.user, attempt)
        adaptive_pack = None
        if attempt.quest.delivery_mode == 'adaptive' and attempt.adaptive_state and attempt.class_ref.adaptive_engine_enabled:
            try:
                from .adaptive_pack import build_pack
                adaptive_pack = build_pack(request.user, attempt.quest, attempt.pk)
            except Exception:
                adaptive_pack = None
        return Response({
            'status': 'ready',
            'skill_id': str(skill.pk),
            'title': skill.name,
            'session_id': str(session.pk),
            **dest,
            'start_payload': start_payload,
            'adaptive_pack': adaptive_pack,
        })


def _adaptive_remedials_summary(user, skill):
    from sinag_core.models import RemediationPlan
    from .quiz_remediation import attempt_score_breakdown

    adaptive_plans = list(
        RemediationPlan.objects.filter(
            source_attempt__student=user,
            skill=skill,
        )
        .exclude(origin='quiz_failure')
        .select_related('followup_assignment__quest', 'followup_attempt', 'practice_assignment__quest', 'practice_attempt')
        .order_by('-created_at')
    )
    active_rem = None
    completed_rems = []
    for plan in adaptive_plans:
        f_att = plan.followup_attempt
        if f_att and f_att.state == 'finalized' and f_att.completed_at:
            corr, tot, _, pct = attempt_score_breakdown(f_att)
            completed_rems.append({
                'id': str(plan.pk),
                'status': 'completed',
                'completed_at': f_att.completed_at.isoformat(),
                'quest_id': str(f_att.quest_id),
                'assignment_id': str(plan.followup_assignment_id) if plan.followup_assignment_id else None,
                'attempt_id': str(f_att.pk),
                'score_correct': corr,
                'score_total': tot,
                'score_percent': pct,
                'released_at': plan.released_at.isoformat() if plan.released_at else None,
                'explanation': (plan.explanation or '').strip() if plan.released_at else '',
            })
        elif active_rem is None:
            rem_status = 'ready' if plan.released_at else 'awaiting_teacher'
            if f_att and f_att.state == 'in_progress' and not f_att.completed_at:
                rem_status = 'in_progress'
            active_rem = {
                'id': str(plan.pk),
                'status': rem_status,
                'quest_id': str(plan.followup_assignment.quest_id) if (plan.released_at and plan.followup_assignment_id) else None,
                'assignment_id': str(plan.followup_assignment_id) if (plan.released_at and plan.followup_assignment_id) else None,
                'attempt_id': str(f_att.pk) if f_att else None,
                'released_at': plan.released_at.isoformat() if plan.released_at else None,
                'explanation': (plan.explanation or '').strip() if plan.released_at else '',
            }
    latest_remedial = active_rem or (completed_rems[0] if completed_rems else None)
    past_remedials = completed_rems if active_rem else completed_rems[1:]
    return latest_remedial, past_remedials


def _build_start_payload(user, attempt):
    import uuid
    from .completion import attempt_timing, attempt_problems
    from .remediation import assignment_plan

    remedial_explanation = ''
    if attempt.assignment_id and attempt.quest.content_origin == 'remediation':
        plan, _ = assignment_plan(attempt.assignment)
        remedial_explanation = (plan.explanation or '') if (plan and plan.released_at) else ''
    if getattr(attempt, '_just_created', False):
        hints = []
        failed_topics = []
        submitted_step_ids = []
    else:
        hints = list(attempt.requested_hints.filter(student=user).order_by('created_at').values('id', 'step_id', 'hint_text', 'event_id'))
        interaction_rows = list(attempt.interactions.values_list('step_id', 'is_correct', 'step__skill__name'))
        failed_topics = list(dict.fromkeys(skill_name for _, is_corr, skill_name in interaction_rows if not is_corr and skill_name))
        submitted_step_ids = [
            str(step_id) for step_id, is_corr, _ in interaction_rows
            if (is_corr if attempt.mode == 'practice' else True)
        ]
    return {
        'attempt_id': str(attempt.pk),
        'content_version': attempt.content_version,
        'name': attempt.quest.name,
        'delivery_mode': attempt.quest.delivery_mode,
        'started_at': attempt.started_at.isoformat(),
        'assignment_id': str(attempt.assignment_id) if attempt.assignment_id else None,
        'class_id': str(attempt.class_ref_id),
        'content_origin': attempt.quest.content_origin,
        'passing_score_percent': int(getattr(attempt.quest, 'passing_score_percent', 70) or 70),
        'remedial_explanation': remedial_explanation,
        **attempt_timing(attempt),
        'hints': hints,
        'event_ids': [str(uuid.uuid4()) for _ in range(max(64, len(attempt.step_ids) * 4))],
        'failed_topics': failed_topics,
        'problems': attempt_problems(attempt) if attempt.quest.delivery_mode == 'fixed' else None,
        'submitted_step_ids': submitted_step_ids,
    }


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


class TopicDetailView(APIView):
    """GET /api/v1/topics/{skill_id}/detail/

    Single authoritative payload for the Student Topic Page:
    - topic metadata, Topic mastery (BKT), and Teacher Quiz progress
    - Lessons (DepEd reading guides, teacher notes, approved AI lessons)
    - Teacher Quizzes (ordered, single-completion, with nested per-quiz Remedial card)
    - Extra Practice (predefined DepEd starter quizzes + optional adaptive Question Bank)
    """
    permission_classes = [IsAuthenticated]

    def get(self, request, skill_id):
        from sinag_core.curriculum_sequence import get_skill_curriculum_placement
        from sinag_core.models import (
            AIDraftJob,
            LessonItemProgress,
            LessonModule,
            RemediationPlan,
        )
        from .mastery import weak_knowledge_components
        from .question_bank import get_or_create_bank_quest, unseen_bank_items
        from .quiz_remediation import (
            KIND as QUIZ_REM_KIND,
            attempt_score_breakdown,
            compute_remedial_display_state,
        )
        from .topic_progression import topic_island_empty_status, topic_teacher_quiz_progress

        classroom, skill = scope(request.user, skill_id)
        user = request.user

        # 1. Topic mastery & quiz progress
        mastery_rec = UserMastery.objects.filter(user=user, skill=skill).first()
        m_state = mastery_state(mastery_rec)
        weak_kcs = weak_knowledge_components(user, skill)
        q_prog = topic_teacher_quiz_progress(user, classroom, skill)
        empty_gate = topic_island_empty_status(q_prog)
        if not empty_gate['available']:
            has_past_tq = QuestAttempt.objects.filter(
                student=user,
                class_ref=classroom,
                quest__skill=skill,
                quest__content_origin='teacher_quiz',
                state='finalized',
                completed_at__isnull=False,
            ).exists()
            if not has_past_tq:
                require_status(empty_gate)
        from .school_skills import effective_skill_placement
        bow = effective_skill_placement(skill)

        # 2. Lessons (DepEd reading guides, teacher notes, approved AI lessons)
        published_modules = list(
            LessonModule.objects.filter(class_ref=classroom, skill=skill, is_published=True)
            .prefetch_related('items')
            .order_by('order', 'created_at')
        )
        completed_item_ids = set(
            LessonItemProgress.objects.filter(
                student=user, item__module__in=published_modules
            ).values_list('item_id', flat=True)
        )
        lessons = []
        predefined_activity_items = []
        for mod in published_modules:
            for item in sorted(mod.items.all(), key=lambda i: (i.order, i.created_at)):
                if item.status != 'published' or item.type == 'poll':
                    continue
                if item.type in ('note', 'ai_lesson', 'resource'):
                    if item.type == 'ai_lesson' and (not item.reviewed_at or item.reviewed_by_id != classroom.teacher_id):
                        continue
                    lessons.append({
                        'id': str(item.pk),
                        'module_id': str(mod.pk),
                        'module_title': mod.title,
                        'title': item.title,
                        'type': item.type,
                        'is_completed': item.pk in completed_item_ids,
                        'resource_url': item.resource_url or '',
                        'has_document': bool(item.document),
                        'content_preview': (item.content.get('text') or '')[:220] if isinstance(item.content, dict) else '',
                    })
                elif item.type == 'activity' and item.quest_id:
                    predefined_activity_items.append((mod, item))

        # 3. Teacher Quizzes (active class-wide assignments + withdrawn quizzes the student finalized)
        all_tq_assignments = list(
            QuestAssignment.objects.filter(
                class_ref=classroom,
                target_student__isnull=True,
                quest__content_origin='teacher_quiz',
                quest__quiz_status='published',
                quest__skill=skill,
            )
            .select_related('quest')
            .prefetch_related('quest__problems')
            .order_by('assigned_at', 'pk')
        )
        tq_assignment_ids = [a.pk for a in all_tq_assignments]
        tq_attempts = list(
            QuestAttempt.objects.filter(
                student=user,
                class_ref=classroom,
                assignment_id__in=tq_assignment_ids,
            )
            .exclude(state='cancelled')
            .order_by('-started_at', '-pk')
        )
        attempt_by_assignment = {}
        for att in tq_attempts:
            aid = att.assignment_id
            prev = attempt_by_assignment.get(aid)
            # Prefer finalized attempt over in_progress
            if prev is None or (prev.state != 'finalized' and att.state == 'finalized'):
                attempt_by_assignment[aid] = att

        finalized_tq_attempt_ids = [
            att.pk for att in attempt_by_assignment.values() if att.state == 'finalized'
        ]
        remedials_by_source_attempt = {}
        if finalized_tq_attempt_ids:
            plans = list(
                RemediationPlan.objects.filter(
                    source_attempt_id__in=finalized_tq_attempt_ids,
                    skill=skill,
                    origin='quiz_failure',
                    micro_skill__isnull=True,
                ).select_related(
                    'source_attempt__student',
                    'skill',
                    'followup_assignment__quest',
                    'followup_attempt',
                )
            )
            jobs_by_attempt = {
                j.source_attempt_id: j
                for j in AIDraftJob.objects.filter(
                    source_attempt_id__in=finalized_tq_attempt_ids,
                    kind=QUIZ_REM_KIND,
                )
            }
            for plan in plans:
                remedials_by_source_attempt[plan.source_attempt_id] = compute_remedial_display_state(
                    plan,
                    student_mastery=mastery_rec,
                    weak_kcs=weak_kcs,
                    job=jobs_by_attempt.get(plan.source_attempt_id),
                )

        teacher_quizzes = []
        for assignment in all_tq_assignments:
            att = attempt_by_assignment.get(assignment.pk)
            is_withdrawn = not assignment.is_active
            if is_withdrawn and not (att and att.state == 'finalized' and att.completed_at):
                continue
            quest = assignment.quest
            passing_pct = int(getattr(quest, 'passing_score_percent', 70) or 70)
            if att and att.state == 'finalized' and att.completed_at:
                status_str = 'completed'
                correct, total, _, score_pct = attempt_score_breakdown(att)
                passed = (score_pct >= passing_pct) if score_pct is not None else None
                remedial_obj = remedials_by_source_attempt.get(att.pk)
            elif att and not att.completed_at:
                status_str = 'in_progress'
                correct = total = score_pct = passed = None
                remedial_obj = None
            else:
                status_str = 'not_started'
                correct = total = score_pct = passed = None
                remedial_obj = None

            teacher_quizzes.append({
                'id': str(quest.pk),
                'assignment_id': str(assignment.pk),
                'name': quest.name,
                'passing_score_percent': passing_pct,
                'problem_count': quest.problems.count(),
                'version_number': int(getattr(quest, 'version_number', 1) or 1),
                'withdrawn': is_withdrawn,
                'status': status_str,
                'attempt_id': str(att.pk) if att else None,
                'score_correct': correct,
                'score_total': total,
                'score_percent': score_pct,
                'passed': passed,
                'remedial': remedial_obj,
            })

        # 4. Extra Practice (predefined DepEd starter quizzes + Question Bank)
        item_ids = [item.pk for _, item in predefined_activity_items]
        item_attempts = list(
            QuestAttempt.objects.filter(
                student=user,
                class_ref=classroom,
                item_id__in=item_ids,
                mode='assessment',
            )
            .exclude(state='cancelled')
            .order_by('-started_at', '-pk')
        ) if item_ids else []
        attempt_by_item = {}
        for att in item_attempts:
            prev = attempt_by_item.get(att.item_id)
            if prev is None or (prev.state != 'finalized' and att.state == 'finalized'):
                attempt_by_item[att.item_id] = att

        predefined_quizzes = []
        for mod, item in predefined_activity_items:
            quest = item.quest
            if not quest or quest.content_origin == 'teacher_quiz':
                continue
            att = attempt_by_item.get(item.pk)
            if att and att.state == 'finalized' and att.completed_at:
                ep_status = 'completed'
                correct, total, _, score_pct = attempt_score_breakdown(att)
            elif att and not att.completed_at:
                ep_status = 'in_progress'
                correct = total = score_pct = None
            else:
                ep_status = 'not_started'
                correct = total = score_pct = None
            predefined_quizzes.append({
                'id': str(item.pk),
                'quest_id': str(quest.pk),
                'module_id': str(mod.pk),
                'title': item.title,
                'quest_name': quest.name,
                'problem_count': quest.problems.count(),
                'status': ep_status,
                'attempt_id': str(att.pk) if att else None,
                'score_correct': correct,
                'score_total': total,
                'score_percent': score_pct,
            })

        from .topic_progression import adaptive_quiz_access_status

        adaptive_gate = adaptive_quiz_access_status(user, classroom, skill, progress=q_prog)
        bank_unseen = (
            unseen_bank_items(user, classroom, skill)
            if (classroom.adaptive_engine_enabled and adaptive_gate['available'])
            else []
        )
        bank_quest_id = None
        if bank_unseen:
            bank_quest_id = str(get_or_create_bank_quest(classroom, skill).pk)

        return Response({
            'topic': {
                'id': str(skill.pk),
                'title': skill.name,
                'display_name': bow['display_name'] or skill.name,
                'term_number': skill.term_number,
                'grade_level': skill.grade_level,
                'deped_code': skill.deped_code or '',
                'is_locked': False,
                'lock_reason': None,
                'adaptive_unlocked': adaptive_gate['available'],
                'adaptive_lock_reason': adaptive_gate['code'],
                'adaptive_lock_detail': adaptive_gate['detail'],
                'topic_mastery': {
                    'p_l': round(float(m_state['p_l']), 4) if m_state['p_l'] is not None else None,
                    'percent': round(float(m_state['p_l']) * 100) if m_state['p_l'] is not None else None,
                    'mastery_band': m_state['mastery_band'],
                    'mastery_band_label': m_state['mastery_band_label'],
                    'is_mastered': m_state['is_mastered'],
                    'mastery_threshold': m_state['mastery_threshold'],
                    'weak_kcs': weak_kcs,
                },
                'quiz_progress': {
                    'completed': q_prog['completed_count'],
                    'total': q_prog['assigned_count'],
                    'percent': q_prog['progress_percent'],
                    'is_skipped': q_prog['is_skipped'],
                    'empty_message': q_prog['empty_message'],
                },
            },
            'lessons': lessons,
            'teacher_quizzes': teacher_quizzes,
            'extra_practice': {
                'predefined_quizzes': predefined_quizzes,
                'question_bank': {
                    'available': bool(bank_unseen and adaptive_gate['available']),
                    'locked': not adaptive_gate['available'],
                    'lock_reason': adaptive_gate['code'],
                    'lock_detail': adaptive_gate['detail'],
                    'unseen_count': len(bank_unseen),
                    'quest_id': bank_quest_id,
                },
            },
        })
