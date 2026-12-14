"""Teacher Quiz authoring, AI draft generation, versioned editing, multi-class publishing, and withdrawal."""
import re
from uuid import UUID
from django.db import transaction
from django.db.models import Max, Q
from django.shortcuts import get_object_or_404
from django.utils import timezone
from rest_framework.exceptions import PermissionDenied, ValidationError

from sinag_core.models import (
    Class,
    ClassTopicSetting,
    Enrollment,
    Hint,
    MicroSkill,
    Problem,
    QuestAssignment,
    QuestAttempt,
    QuestLine,
    QuestProgress,
    ScaffoldedStep,
    Skill,
)
from .grading import InvalidAnswerPattern, grade_answer, normalize_answer, validated_pattern
from .question_bank import ensure_default_micro_skill

MAX_QUIZ_PROBLEMS = 25
VALID_STEP_TYPES = ('multiple_choice', 'text_input', 'equation_input')


def _require_teacher(user):
    if not user or user.role != 'teacher':
        raise PermissionDenied('Only teachers can manage teacher quizzes.')


def _require_writable_teacher(user):
    _require_teacher(user)
    from admin_engine.subscriptions import assert_subscription_writable
    assert_subscription_writable(getattr(user, 'school', None))


def _validate_passing_score(value, default=70):
    if value is None or value == '':
        return default
    try:
        parsed = int(value)
    except (TypeError, ValueError):
        raise ValidationError({'passing_score_percent': 'Passing score must be an integer between 1 and 100.'})
    if not 1 <= parsed <= 100:
        raise ValidationError({'passing_score_percent': 'Passing score must be between 1 and 100.'})
    return parsed


def _validate_name(name):
    if not isinstance(name, str) or not name.strip():
        raise ValidationError({'name': 'Quiz title is required.'})
    cleaned = name.strip()
    if len(cleaned) > 100:
        raise ValidationError({'name': 'Quiz title must be at most 100 characters.'})
    return cleaned


def _parse_uuid(raw, field_name='id'):
    try:
        return UUID(str(raw))
    except (ValueError, TypeError, AttributeError):
        raise ValidationError({field_name: f'Invalid UUID for {field_name}.'})


def _build_micro_skill_cache(skill):
    """Preload active micro-skills for a topic in a single query to avoid N+1 lookups per question."""
    active = list(MicroSkill.objects.filter(skill=skill, is_active=True))
    by_id = {ms.pk: ms for ms in active}
    default_ms = active[0] if active else ensure_default_micro_skill(skill)
    by_id[default_ms.pk] = default_ms
    return by_id, default_ms


def _resolve_micro_skill(skill, micro_skill_id=None, *, micro_skill_cache=None):
    if micro_skill_cache is not None:
        by_id, default_ms = micro_skill_cache
        if micro_skill_id:
            uid = _parse_uuid(micro_skill_id, 'micro_skill_id')
            ms = by_id.get(uid)
            if not ms:
                raise ValidationError({'micro_skill_id': 'Selected micro-skill does not belong to this topic.'})
            return ms
        return default_ms
    if micro_skill_id:
        uid = _parse_uuid(micro_skill_id, 'micro_skill_id')
        ms = MicroSkill.objects.filter(pk=uid, skill=skill, is_active=True).first()
        if not ms:
            raise ValidationError({'micro_skill_id': 'Selected micro-skill does not belong to this topic.'})
        return ms
    return ensure_default_micro_skill(skill)


def _normalize_problem_entry(raw, skill, index, *, allow_incomplete=False, micro_skill_cache=None):
    if not isinstance(raw, dict):
        raise ValidationError(f'Question {index + 1} must be an object.')
    text = raw.get('text') if 'text' in raw else raw.get('problem_text', '')
    if not isinstance(text, str) or not text.strip():
        raise ValidationError(f'Question {index + 1} text is required.')
    text = text.strip()
    if len(text) > 10000:
        raise ValidationError(f'Question {index + 1} text is too long.')

    explanation = raw.get('explanation') or ''
    if not isinstance(explanation, str):
        raise ValidationError(f'Question {index + 1} explanation must be text.')
    explanation = explanation.strip()[:5000]

    # Support either flat problem payload or nested single/multi step payload (from AI draft)
    if isinstance(raw.get('steps'), list) and raw['steps']:
        step_raw = raw['steps'][0]
    else:
        step_raw = raw

    raw_step_type = step_raw.get('step_type')
    raw_options = step_raw.get('options')
    if not raw_step_type:
        step_type = 'multiple_choice' if (isinstance(raw_options, list) and len(raw_options) > 0) else 'text_input'
    else:
        step_type = str(raw_step_type).strip()
    if step_type not in VALID_STEP_TYPES:
        raise ValidationError(f'Question {index + 1} has an unsupported question type.')

    options = []
    if step_type == 'multiple_choice':
        if not isinstance(raw_options, list):
            if not allow_incomplete:
                raise ValidationError(f'Question {index + 1} requires answer choices.')
        else:
            options = [str(o).strip() for o in raw_options if isinstance(o, (str, int, float)) and str(o).strip()]
            if not allow_incomplete and len(options) < 2:
                raise ValidationError(f'Question {index + 1} needs at least 2 choices.')
            if len(options) > 10:
                raise ValidationError(f'Question {index + 1} can have at most 10 choices.')

    expected_raw = (
        step_raw.get('expected_answer')
        if step_raw.get('expected_answer') not in (None, '')
        else step_raw.get('answer_plain')
        if step_raw.get('answer_plain') not in (None, '')
        else step_raw.get('expected_display', '')
    )
    expected_display = str(expected_raw or '').strip()
    expected_regex = str(step_raw.get('expected_regex') or step_raw.get('regex') or '').strip()

    if expected_display:
        try:
            normalized = normalize_answer(expected_display)
        except ValueError as err:
            raise ValidationError(f'Question {index + 1}: {err}')
        expected_regex = re.escape(normalized).replace(r'\ ', r'\s*')
        expected_display = normalized
    elif expected_regex:
        expected_display = expected_display or expected_regex

    if not expected_regex:
        if not allow_incomplete:
            raise ValidationError(f'Question {index + 1} requires a correct answer.')
    else:
        if len(expected_regex) > 255 or expected_regex in ('.*', '.+', '^.*$', '^.+$'):
            raise ValidationError(f'Question {index + 1} requires a specific valid answer.')
        try:
            validated_pattern(expected_regex)
        except InvalidAnswerPattern as err:
            raise ValidationError(f'Question {index + 1}: {err}')

    if step_type == 'multiple_choice' and options and expected_regex:
        try:
            norm_choices = [normalize_answer(c).casefold() for c in options]
        except ValueError as err:
            raise ValidationError(f'Question {index + 1}: {err}')
        if len(set(norm_choices)) != len(options):
            raise ValidationError(f'Question {index + 1} choices must be distinct.')
        matches = sum(
            1 for c in options
            if grade_answer(expected_regex, c, step_type='multiple_choice', options=options)[0]
        )
        if matches != 1:
            raise ValidationError(f'Question {index + 1} correct answer must match exactly one choice.')

    instruction = str(step_raw.get('instruction') or '').strip()
    if not instruction:
        instruction = 'Choose the correct answer.' if step_type == 'multiple_choice' else 'Enter your answer.'
    if len(instruction) > 2000:
        raise ValidationError(f'Question {index + 1} instruction is too long.')

    raw_hints = step_raw.get('hints') if step_raw.get('hints') is not None else raw.get('hints')
    hints = []
    if isinstance(raw_hints, list):
        for h in raw_hints[:4]:
            h_text = h.get('hint_text', '') if isinstance(h, dict) else str(h or '')
            h_text = h_text.strip()
            if h_text:
                hints.append(h_text[:500])

    micro_skill_id = step_raw.get('micro_skill_id') or raw.get('micro_skill_id')
    micro_skill = _resolve_micro_skill(skill, micro_skill_id, micro_skill_cache=micro_skill_cache)

    try:
        xp_reward = int(step_raw.get('xp_reward') or 10)
        xp_reward = max(1, min(xp_reward, 100))
    except (TypeError, ValueError):
        xp_reward = 10

    return {
        'text': text,
        'explanation': explanation,
        'step_type': step_type,
        'options': options,
        'expected_display': expected_display[:255],
        'expected_regex': expected_regex[:255],
        'instruction': instruction,
        'micro_skill': micro_skill,
        'hints': hints,
        'xp_reward': xp_reward,
        'diagram_type': raw.get('diagram_type', 'none') or 'none',
        'diagram_data': raw.get('diagram_data') or '',
        'diagram_alt_text': (raw.get('diagram_alt_text') or '')[:255],
    }


def _replace_quiz_problems(quiz, normalized_problems, *, is_generated=False, clear_existing=True):
    """Replace quiz problems using batched bulk_create calls (3 SQL inserts instead of N*16 round-trips)."""
    if clear_existing:
        quiz.problems.all().delete()
    if not normalized_problems:
        return

    problem_objs = []
    step_objs = []
    hint_objs = []

    for p in normalized_problems:
        problem = Problem(
            quest=quiz,
            text=p['text'],
            explanation=p['explanation'],
            is_generated=is_generated,
            diagram_type=p['diagram_type'],
            diagram_data=p['diagram_data'],
            diagram_alt_text=p['diagram_alt_text'],
        )
        problem_objs.append(problem)
        step = ScaffoldedStep(
            problem=problem,
            skill_id=quiz.skill_id,
            micro_skill=p['micro_skill'],
            step_order=1,
            instruction=p['instruction'],
            step_type=p['step_type'],
            options=p['options'],
            expected_regex=p['expected_regex'],
            expected_display=p['expected_display'],
            xp_reward=p['xp_reward'],
        )
        step_objs.append(step)
        for idx, hint_text in enumerate(p['hints']):
            hint_objs.append(
                Hint(
                    step=step,
                    student=None,
                    attempt=None,
                    hint_text=hint_text,
                    hint_order=idx + 1,
                    xp_cost=2 if idx == 0 else 3,
                )
            )

    Problem.objects.bulk_create(problem_objs)
    ScaffoldedStep.objects.bulk_create(step_objs)
    if hint_objs:
        Hint.objects.bulk_create(hint_objs)


def has_started_attempts(quiz):
    return QuestAttempt.objects.filter(quest=quiz).exists()


def validate_quiz_ready_for_publish(quiz):
    problems = list(quiz.problems.prefetch_related('steps').order_by('pk'))
    if not problems:
        raise ValidationError('Add at least one complete question before publishing.')
    for idx, prob in enumerate(problems):
        if not (prob.text or '').strip():
            raise ValidationError(f'Question {idx + 1} is missing its prompt.')
        steps = list(prob.steps.all())
        if not steps:
            raise ValidationError(f'Question {idx + 1} is missing an answer step.')
        for step in steps:
            if not (step.expected_regex or '').strip():
                raise ValidationError(f'Question {idx + 1} is missing a correct answer.')
            try:
                validated_pattern(step.expected_regex)
            except InvalidAnswerPattern as err:
                raise ValidationError(f'Question {idx + 1}: {err}')
            if step.step_type == 'multiple_choice':
                opts = step.options or []
                if not isinstance(opts, list) or len(opts) < 2:
                    raise ValidationError(f'Question {idx + 1} needs at least 2 multiple-choice options.')
                matches = sum(
                    1 for c in opts
                    if grade_answer(step.expected_regex, c, step_type='multiple_choice', options=opts)[0]
                )
                if matches != 1:
                    raise ValidationError(f'Question {idx + 1} correct answer must match exactly one choice.')


def serialize_teacher_quiz(
    quiz,
    *,
    include_problems=True,
    assignments=None,
    started=None,
):
    if assignments is None:
        assignments = list(
            QuestAssignment.objects.filter(quest=quiz, target_student__isnull=True)
            .select_related('class_ref')
            .order_by('assigned_at', 'pk')
        )
    active_assignments = [a for a in assignments if a.is_active]
    if started is None:
        started = has_started_attempts(quiz)

    prefetched = getattr(quiz, '_prefetched_objects_cache', None) or {}
    if 'problems' in prefetched:
        problems_list = sorted(prefetched['problems'], key=lambda p: str(p.pk))
    else:
        problems_list = list(quiz.problems.prefetch_related('steps__hints', 'steps__micro_skill').order_by('pk'))

    data = {
        'id': str(quiz.pk),
        'name': quiz.name,
        'skill_id': str(quiz.skill_id),
        'skill_name': quiz.skill.name,
        'grade_level': quiz.skill.grade_level,
        'term_number': quiz.skill.term_number,
        'content_origin': quiz.content_origin,
        'quiz_status': quiz.quiz_status,
        'passing_score_percent': int(quiz.passing_score_percent),
        'version_number': int(quiz.version_number),
        'supersedes_id': str(quiz.supersedes_id) if quiz.supersedes_id else None,
        'source_mode': quiz.source_mode,
        'has_started_attempts': started,
        'problem_count': len(problems_list),
        'assigned_class_ids': [str(a.class_ref_id) for a in active_assignments],
        'assigned_classes': [
            {
                'assignment_id': str(a.pk),
                'class_id': str(a.class_ref_id),
                'class_name': a.class_ref.name,
                'grade_level': a.class_ref.grade_level,
                'is_active': a.is_active,
                'assigned_at': a.assigned_at.isoformat() if a.assigned_at else None,
                'withdrawn_at': a.withdrawn_at.isoformat() if a.withdrawn_at else None,
            }
            for a in assignments
        ],
    }
    if include_problems:
        serialized_problems = []
        for prob in problems_list:
            steps = sorted(prob.steps.all(), key=lambda s: (s.step_order, str(s.pk)))
            first_step = steps[0] if steps else None
            hints = (
                [
                    h.hint_text
                    for h in sorted(first_step.hints.all(), key=lambda x: (x.hint_order, str(x.pk)))
                    if h.student_id is None and h.attempt_id is None
                ]
                if first_step
                else []
            )
            serialized_problems.append({
                'id': str(prob.pk),
                'text': prob.text,
                'explanation': prob.explanation or '',
                'step_type': first_step.step_type if first_step else 'text_input',
                'instruction': first_step.instruction if first_step else '',
                'options': list(first_step.options or []) if first_step else [],
                'expected_answer': first_step.expected_display if first_step else '',
                'expected_regex': first_step.expected_regex if first_step else '',
                'micro_skill_id': str(first_step.micro_skill_id) if first_step and first_step.micro_skill_id else None,
                'micro_skill_name': first_step.micro_skill.name if first_step and first_step.micro_skill else None,
                'hints': hints,
                'xp_reward': first_step.xp_reward if first_step else 10,
                'diagram_type': prob.diagram_type,
                'diagram_data': prob.diagram_data or '',
                'diagram_alt_text': prob.diagram_alt_text or '',
            })
        data['problems'] = serialized_problems
    return data


def serialize_teacher_quizzes_bulk(quizzes, *, include_problems=True):
    """Serialize a list of prefetched teacher quizzes using 2 bulk queries instead of 6*N."""
    quizzes = list(quizzes)
    if not quizzes:
        return []
    quiz_ids = [q.pk for q in quizzes]
    assignments_by_quiz = {qid: [] for qid in quiz_ids}
    for asgn in (
        QuestAssignment.objects.filter(quest_id__in=quiz_ids, target_student__isnull=True)
        .select_related('class_ref')
        .order_by('assigned_at', 'pk')
    ):
        assignments_by_quiz[asgn.quest_id].append(asgn)

    started_ids = set(
        QuestAttempt.objects.filter(quest_id__in=quiz_ids)
        .values_list('quest_id', flat=True)
        .distinct()
    )
    return [
        serialize_teacher_quiz(
            q,
            include_problems=include_problems,
            assignments=assignments_by_quiz.get(q.pk, []),
            started=q.pk in started_ids,
        )
        for q in quizzes
    ]


@transaction.atomic
def create_manual_draft(user, payload):
    from .school_skills import resolve_skill_for_school
    _require_writable_teacher(user)
    skill_id = _parse_uuid(payload.get('skill_id'), 'skill_id')
    skill = get_object_or_404(Skill, pk=skill_id)
    resolve_skill_for_school(skill, user.school_id, require_accessible=True)
    name = _validate_name(payload.get('name'))
    passing_score = _validate_passing_score(payload.get('passing_score_percent'), default=70)
    raw_problems = payload.get('problems')
    if not isinstance(raw_problems, list) or not (1 <= len(raw_problems) <= MAX_QUIZ_PROBLEMS):
        raise ValidationError({'problems': f'Provide between 1 and {MAX_QUIZ_PROBLEMS} questions.'})

    ms_cache = _build_micro_skill_cache(skill)
    normalized = [
        _normalize_problem_entry(p, skill, idx, allow_incomplete=True, micro_skill_cache=ms_cache)
        for idx, p in enumerate(raw_problems)
    ]
    quiz = QuestLine.objects.create(
        skill=skill,
        name=name,
        created_by=user,
        is_shared=False,
        content_origin='teacher_quiz',
        quiz_status='draft',
        passing_score_percent=passing_score,
        version_number=1,
        source_mode='manual',
        delivery_mode='fixed',
        due_date=None,
    )
    _replace_quiz_problems(quiz, normalized, is_generated=False, clear_existing=False)
    return quiz


def generate_ai_draft(user, payload):
    """Generate an AI quiz draft grounded in DepEd curriculum and save into draft QuestLine (never auto-publishes)."""
    from .school_skills import resolve_skill_for_school
    _require_writable_teacher(user)
    skill_id = _parse_uuid(payload.get('skill_id'), 'skill_id')
    skill = get_object_or_404(Skill, pk=skill_id)
    resolve_skill_for_school(skill, user.school_id, require_accessible=True)
    passing_score = _validate_passing_score(payload.get('passing_score_percent'), default=70)
    try:
        question_count = max(1, min(int(payload.get('question_count') or 5), MAX_QUIZ_PROBLEMS))
    except (TypeError, ValueError):
        question_count = 5
    difficulty = str(payload.get('difficulty') or 'average').strip().lower()
    if difficulty not in ('easy', 'average', 'challenging'):
        difficulty = 'average'
    q_format = str(payload.get('question_format') or 'multiple_choice').strip().lower()
    if q_format not in ('multiple_choice', 'mixed', 'scaffolded'):
        q_format = 'multiple_choice'
    focus_context = str(payload.get('focus_context') or '').strip()[:1500]
    custom_name = str(payload.get('name') or '').strip()

    from rag_engine.utils import generate_quiz_item
    from verification_engine.publication import normalized_payload

    # Generate outside DB write transaction
    raw = generate_quiz_item(
        skill.name,
        grade_level=skill.grade_level,
        domain=skill.domain,
        deped_code=skill.deped_code or '',
        purpose='assessment',
        question_count=question_count,
        question_format=q_format,
        difficulty=difficulty,
        focus_context=focus_context,
    )
    cleaned = normalized_payload(raw, skill)
    title = _validate_name(custom_name or cleaned.get('quest_name') or f'{skill.name} Quiz')
    raw_problems = cleaned.get('problems') or [cleaned]
    if len(raw_problems) != question_count:
        raise ValidationError(
            f'AI generated {len(raw_problems)} question(s) instead of {question_count}. Please try again.'
        )

    ms_cache = _build_micro_skill_cache(skill)
    normalized = [
        _normalize_problem_entry(p, skill, idx, allow_incomplete=False, micro_skill_cache=ms_cache)
        for idx, p in enumerate(raw_problems)
    ]

    with transaction.atomic():
        quiz = QuestLine.objects.create(
            skill=skill,
            name=title,
            created_by=user,
            is_shared=False,
            content_origin='teacher_quiz',
            quiz_status='draft',
            passing_score_percent=passing_score,
            version_number=1,
            source_mode='ai',
            delivery_mode='fixed',
            due_date=None,
        )
        _replace_quiz_problems(quiz, normalized, is_generated=True, clear_existing=False)
    return quiz


def _clone_quiz_as_revision(user, source_quiz, payload=None):
    """Clone an existing quiz into a new draft revision (version_number + 1) without mutating source."""
    payload = payload or {}
    root = source_quiz
    while root.supersedes_id:
        root = root.supersedes
    # Determine highest version number in this lineage
    lineage_max = max(
        source_quiz.version_number,
        QuestLine.objects.filter(
            Q(pk=source_quiz.pk) | Q(supersedes=source_quiz) | Q(supersedes=root)
        ).aggregate(Max('version_number'))['version_number__max'] or source_quiz.version_number,
    )
    next_version = lineage_max + 1

    name = _validate_name(payload['name']) if 'name' in payload else source_quiz.name
    passing_score = (
        _validate_passing_score(payload['passing_score_percent'], default=source_quiz.passing_score_percent)
        if 'passing_score_percent' in payload
        else source_quiz.passing_score_percent
    )

    revised = QuestLine.objects.create(
        skill=source_quiz.skill,
        name=name,
        created_by=user,
        is_shared=False,
        content_origin='teacher_quiz',
        quiz_status='draft',
        passing_score_percent=passing_score,
        version_number=next_version,
        supersedes=source_quiz,
        source_mode=source_quiz.source_mode,
        delivery_mode=source_quiz.delivery_mode,
        due_date=None,
    )

    if 'problems' in payload:
        raw_problems = payload['problems']
        if not isinstance(raw_problems, list) or not (1 <= len(raw_problems) <= MAX_QUIZ_PROBLEMS):
            raise ValidationError({'problems': f'Provide between 1 and {MAX_QUIZ_PROBLEMS} questions.'})
        ms_cache = _build_micro_skill_cache(source_quiz.skill)
        normalized = [
            _normalize_problem_entry(p, source_quiz.skill, idx, allow_incomplete=True, micro_skill_cache=ms_cache)
            for idx, p in enumerate(raw_problems)
        ]
        _replace_quiz_problems(revised, normalized, is_generated=source_quiz.source_mode == 'ai', clear_existing=False)
    else:
        problem_objs = []
        step_objs = []
        hint_objs = []
        for prob in source_quiz.problems.prefetch_related('steps__hints').order_by('pk'):
            new_prob = Problem(
                quest=revised,
                text=prob.text,
                explanation=prob.explanation,
                is_generated=prob.is_generated,
                diagram_type=prob.diagram_type,
                diagram_data=prob.diagram_data,
                diagram_alt_text=prob.diagram_alt_text,
            )
            problem_objs.append(new_prob)
            for step in sorted(prob.steps.all(), key=lambda s: (s.step_order, str(s.pk))):
                new_step = ScaffoldedStep(
                    problem=new_prob,
                    skill_id=step.skill_id,
                    micro_skill_id=step.micro_skill_id,
                    step_order=step.step_order,
                    instruction=step.instruction,
                    step_type=step.step_type,
                    options=list(step.options or []),
                    expected_regex=step.expected_regex,
                    expected_display=step.expected_display,
                    xp_reward=step.xp_reward,
                )
                step_objs.append(new_step)
                static_hints = sorted(
                    (h for h in step.hints.all() if h.student_id is None and h.attempt_id is None),
                    key=lambda x: (x.hint_order, str(x.pk)),
                )
                for hint in static_hints:
                    hint_objs.append(
                        Hint(
                            step=new_step,
                            student=None,
                            attempt=None,
                            hint_text=hint.hint_text,
                            hint_order=hint.hint_order,
                            xp_cost=hint.xp_cost,
                        )
                    )
        if problem_objs:
            Problem.objects.bulk_create(problem_objs)
        if step_objs:
            ScaffoldedStep.objects.bulk_create(step_objs)
        if hint_objs:
            Hint.objects.bulk_create(hint_objs)
    return revised


@transaction.atomic
def update_teacher_quiz(user, quiz, payload):
    _require_writable_teacher(user)
    quiz = QuestLine.objects.select_for_update().get(pk=quiz.pk)
    skill = Skill.objects.get(pk=quiz.skill_id)
    quiz.skill = skill
    if quiz.created_by_id != user.pk or quiz.content_origin != 'teacher_quiz':
        raise PermissionDenied('You can only edit your own teacher quizzes.')

    create_revision = bool(payload.get('create_revision'))
    if quiz.quiz_status != 'draft' and has_started_attempts(quiz):
        if create_revision:
            revised = _clone_quiz_as_revision(user, quiz, payload)
            return revised, True
        raise ValidationError({
            'code': 'quiz_has_attempts',
            'detail': 'Students have already started this quiz. Create a revised draft version instead so existing scores stay intact.',
        })

    if 'name' in payload:
        quiz.name = _validate_name(payload['name'])
    if 'passing_score_percent' in payload:
        quiz.passing_score_percent = _validate_passing_score(payload['passing_score_percent'], default=quiz.passing_score_percent)
    if 'quiz_status' in payload and payload['quiz_status'] == 'archived':
        quiz.quiz_status = 'archived'

    quiz.save(update_fields=['name', 'passing_score_percent', 'quiz_status'])

    if 'problems' in payload:
        raw_problems = payload['problems']
        if not isinstance(raw_problems, list) or not (1 <= len(raw_problems) <= MAX_QUIZ_PROBLEMS):
            raise ValidationError({'problems': f'Provide between 1 and {MAX_QUIZ_PROBLEMS} questions.'})
        allow_incomplete = quiz.quiz_status == 'draft'
        ms_cache = _build_micro_skill_cache(skill)
        normalized = [
            _normalize_problem_entry(p, skill, idx, allow_incomplete=allow_incomplete, micro_skill_cache=ms_cache)
            for idx, p in enumerate(raw_problems)
        ]
        _replace_quiz_problems(quiz, normalized, is_generated=quiz.source_mode == 'ai', clear_existing=True)

    return quiz, False


@transaction.atomic
def revise_teacher_quiz(user, quiz, payload=None):
    _require_writable_teacher(user)
    quiz = QuestLine.objects.select_for_update().get(pk=quiz.pk)
    quiz.skill = Skill.objects.get(pk=quiz.skill_id)
    if quiz.created_by_id != user.pk or quiz.content_origin != 'teacher_quiz':
        raise PermissionDenied('You can only revise your own teacher quizzes.')
    return _clone_quiz_as_revision(user, quiz, payload or {})


@transaction.atomic
def publish_teacher_quiz(user, quiz, *, scope='selected', class_ids=None):
    _require_writable_teacher(user)
    quiz = QuestLine.objects.select_for_update().get(pk=quiz.pk)
    skill = Skill.objects.get(pk=quiz.skill_id)
    quiz.skill = skill
    if quiz.created_by_id != user.pk or quiz.content_origin != 'teacher_quiz':
        raise PermissionDenied('You can only publish your own teacher quizzes.')

    validate_quiz_ready_for_publish(quiz)

    scope = str(scope or 'selected').strip().lower()
    if scope not in ('selected', 'all_relevant'):
        raise ValidationError({'scope': "Scope must be 'selected' or 'all_relevant'."})

    if scope == 'all_relevant':
        classes = list(Class.objects.filter(teacher=user, grade_level=skill.grade_level).order_by('name'))
        if not classes:
            raise ValidationError('You have no classes matching this topic’s grade level.')
    else:
        if not isinstance(class_ids, list) or not class_ids:
            raise ValidationError({'class_ids': 'Select at least one class to publish this quiz.'})
        parsed_ids = [_parse_uuid(cid, 'class_ids') for cid in class_ids]
        found = list(Class.objects.filter(pk__in=parsed_ids))
        if len(found) != len(set(parsed_ids)):
            raise ValidationError({'class_ids': 'One or more selected classes were not found.'})
        for cls in found:
            if cls.teacher_id != user.pk:
                raise PermissionDenied('You can only publish quizzes to your own classes.')
            if cls.grade_level != skill.grade_level:
                raise ValidationError(
                    f'Class "{cls.name}" (Grade {cls.grade_level}) does not match this topic’s grade (Grade {skill.grade_level}).'
                )
        classes = found

    quiz.quiz_status = 'published'
    quiz.due_date = None
    quiz.save(update_fields=['quiz_status', 'due_date'])

    # Batch-upsert class assignments and student QuestProgress rows to minimize remote DB round-trips.
    class_id_list = [cls.pk for cls in classes]
    existing_assignments = {
        a.class_ref_id: a
        for a in QuestAssignment.objects.filter(
            quest=quiz,
            class_ref_id__in=class_id_list,
            target_student__isnull=True,
        )
    }
    to_create = []
    to_update = []
    for cls in classes:
        asgn = existing_assignments.get(cls.pk)
        if asgn is None:
            to_create.append(
                QuestAssignment(
                    quest=quiz,
                    class_ref=cls,
                    target_student=None,
                    due_date=None,
                    is_active=True,
                    withdrawn_at=None,
                    mode='assessment',
                    time_limit_seconds=900,
                )
            )
        else:
            asgn.due_date = None
            asgn.is_active = True
            asgn.withdrawn_at = None
            asgn.mode = 'assessment'
            asgn.time_limit_seconds = 900
            to_update.append(asgn)
    if to_create:
        QuestAssignment.objects.bulk_create(to_create)
    if to_update:
        QuestAssignment.objects.bulk_update(
            to_update,
            ['due_date', 'is_active', 'withdrawn_at', 'mode', 'time_limit_seconds'],
        )

    enrollment_pairs = list(
        Enrollment.objects.filter(enrolled_class_id__in=class_id_list)
        .values_list('enrolled_class_id', 'student_id')
    )
    if enrollment_pairs:
        progress_rows = [
            QuestProgress(student_id=student_id, quest=quiz, class_ref_id=cls_id, status='pending')
            for cls_id, student_id in enrollment_pairs
        ]
        QuestProgress.objects.bulk_create(progress_rows, ignore_conflicts=True)

    # Once a topic has at least one published teacher quiz, Skip in progression must turn off.
    ClassTopicSetting.objects.filter(
        class_ref_id__in=class_id_list,
        skill=quiz.skill,
        skip_in_progression=True,
    ).update(skip_in_progression=False, updated_by=user)

    return quiz, classes


@transaction.atomic
def withdraw_teacher_quiz(user, quiz, *, class_ids=None):
    _require_writable_teacher(user)
    quiz = QuestLine.objects.select_for_update().get(pk=quiz.pk)
    quiz.skill = Skill.objects.get(pk=quiz.skill_id)
    if quiz.created_by_id != user.pk or quiz.content_origin != 'teacher_quiz':
        raise PermissionDenied('You can only withdraw your own teacher quizzes.')

    assignments_qs = QuestAssignment.objects.select_for_update().filter(
        quest=quiz,
        class_ref__teacher=user,
        target_student__isnull=True,
        is_active=True,
    ).select_related('class_ref')

    if class_ids:
        parsed_ids = [_parse_uuid(cid, 'class_ids') for cid in class_ids]
        assignments_qs = assignments_qs.filter(class_ref_id__in=parsed_ids)

    assignments = list(assignments_qs)
    if not assignments:
        raise ValidationError('No active class assignments found to withdraw.')

    now = timezone.now()
    affected_classes = []
    for assignment in assignments:
        assignment.is_active = False
        assignment.withdrawn_at = now
        assignment.save(update_fields=['is_active', 'withdrawn_at'])
        affected_classes.append(assignment.class_ref)
        # Cancel only unfinished runs; preserve ALL finalized attempts and QuestProgress history
        QuestAttempt.objects.filter(
            quest=quiz,
            class_ref=assignment.class_ref,
            completed_at__isnull=True,
        ).exclude(state='finalized').update(state='cancelled')

    # Re-evaluate topic unlocks for all enrolled students in each affected class
    from .topic_progression import ensure_persistent_unlocks
    for cls in affected_classes:
        for enrollment in Enrollment.objects.filter(enrolled_class=cls).select_related('student'):
            ensure_persistent_unlocks(enrollment.student, cls)

    return quiz, affected_classes


@transaction.atomic
def delete_draft_teacher_quiz(user, quiz):
    """Delete an unpublished draft Teacher Quiz that has never been started by students."""
    _require_writable_teacher(user)
    quiz = QuestLine.objects.select_for_update().get(pk=quiz.pk)
    if quiz.created_by_id != user.pk or quiz.content_origin != 'teacher_quiz':
        raise PermissionDenied('You can only delete your own teacher quizzes.')
    if quiz.quiz_status != 'draft':
        raise ValidationError('Only draft quizzes can be deleted. Withdraw a published quiz instead.')
    if has_started_attempts(quiz) or QuestAssignment.objects.filter(quest=quiz, is_active=True).exists():
        raise ValidationError('This quiz already has assignments or student attempts and cannot be deleted.')
    quiz.delete()


@transaction.atomic
def set_topic_skip_progression(user, classroom, skill, skip_in_progression):
    _require_writable_teacher(user)
    if classroom.teacher_id != user.pk:
        raise PermissionDenied('You do not own this class.')
    if skill.grade_level != classroom.grade_level:
        raise ValidationError('This topic does not match the class grade level.')

    want_skip = bool(skip_in_progression)
    if want_skip:
        has_assigned_quiz = QuestAssignment.objects.filter(
            class_ref=classroom,
            target_student__isnull=True,
            is_active=True,
            quest__content_origin='teacher_quiz',
            quest__quiz_status='published',
            quest__skill=skill,
        ).exists()
        if has_assigned_quiz:
            raise ValidationError({
                'skip_in_progression': 'Skip in progression can only be activated for a topic that has no teacher-assigned quizzes.',
            })

    setting, _ = ClassTopicSetting.objects.update_or_create(
        class_ref=classroom,
        skill=skill,
        defaults={
            'skip_in_progression': want_skip,
            'updated_by': user,
        },
    )
    if setting.skip_in_progression:
        from .topic_progression import ensure_persistent_unlocks
        for enrollment in Enrollment.objects.filter(enrolled_class=classroom).select_related('student'):
            ensure_persistent_unlocks(enrollment.student, classroom)
    return setting
