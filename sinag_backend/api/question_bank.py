"""Per-item shared Question Bank service, coverage, adaptive slicing, and shortage deduplication.

Design principles:
- Each bank item is generated, reviewed, edited, approved, rejected, or archived individually.
- Approved items live in a shared class/topic bank and are distributed one problem at a time
  to every student who needs that tier/micro-skill, with strict per-student exposure tracking.
- Approving new items into the bank never invalidates in-progress student attempts or alters BKT.
- Bank shortages are deduplicated per (class, skill, tier) and never treated as remediation.
"""
import hashlib
import json
from django.db import transaction
from django.db.models import Q
from django.shortcuts import get_object_or_404
from django.utils import timezone
from rest_framework.exceptions import PermissionDenied, ValidationError

from sinag_core.models import (
    BankShortageRequest,
    Class,
    Hint,
    MicroSkill,
    Problem,
    QuestAttempt,
    QuestLine,
    QuestionBankItem,
    ScaffoldedStep,
    Skill,
    UserMastery,
)
from .assessment_policy import review_fingerprint
from .remediation import question_key

BANK_MIN_ITEMS = 4
BANK_MAX_ITEMS = 6
BANK_SNAPSHOT_LIMIT = 18
VALID_TIERS = ('easy', 'medium', 'hard')
TIER_TO_DIFFICULTY = {'easy': 'easy', 'medium': 'average', 'hard': 'challenging'}


def default_bank_adaptive_config():
    return {
        'min_items': BANK_MIN_ITEMS,
        'max_items': BANK_MAX_ITEMS,
        'promote_streak': {'easy': 3, 'medium': 2},
        'demote_window': 3,
        'require_hard_for_fast_track': True,
    }


def ensure_default_micro_skill(skill):
    """Return an active MicroSkill for this topic, creating a compliant core fallback if none exist."""
    existing = (
        MicroSkill.objects.filter(skill=skill, is_active=True)
        .order_by('sort_order', 'code')
        .first()
    )
    if existing:
        return existing
    grade = skill.grade_level if skill.grade_level in (7, 8, 9, 10) else 7
    term = skill.term_number if skill.term_number in (1, 2, 3) else 1
    suffix = str(skill.pk).replace('-', '')[:8].lower()
    code = f'g{grade}_t{term}_core_{suffix}'
    micro, _ = MicroSkill.objects.get_or_create(
        code=code,
        defaults={
            'skill': skill,
            'name': (skill.name or 'Core Concept')[:160],
            'description': f'Core competency for {skill.name}.',
            'deped_code': skill.deped_code,
            'sort_order': 1,
            'is_active': True,
        },
    )
    return micro


def get_or_create_bank_quest(classroom, skill):
    """Return the single shared adaptive QuestLine container for (classroom, skill)."""
    quest = (
        QuestLine.objects.filter(
            content_origin='question_bank',
            assigned_class=classroom,
            skill=skill,
        )
        .order_by('pk')
        .first()
    )
    if quest:
        expected_cfg = default_bank_adaptive_config()
        if quest.delivery_mode != 'adaptive' or quest.adaptive_config != expected_cfg:
            quest.delivery_mode = 'adaptive'
            quest.adaptive_config = expected_cfg
            quest.save(update_fields=['delivery_mode', 'adaptive_config'])
        return quest
    return QuestLine.objects.create(
        skill=skill,
        name=f'{skill.name[:76]} · Adaptive Bank'[:100],
        created_by=classroom.teacher,
        assigned_class=classroom,
        is_shared=False,
        content_origin='question_bank',
        delivery_mode='adaptive',
        adaptive_config=default_bank_adaptive_config(),
    )


def _make_family_id(problem_text, explicit_family=''):
    cleaned = str(explicit_family or '').strip()[:64]
    if cleaned:
        return cleaned
    digest = hashlib.sha256(question_key(problem_text or '').encode('utf-8')).hexdigest()[:16]
    return f'bank-{digest}'


def _normalize_single_bank_problem(raw_payload, *, tier='medium', micro_skill=None):
    from verification_engine.publication import _normalized_problem

    if not isinstance(raw_payload, dict):
        raise ValidationError('Bank item payload must be an object.')
    normalized = _normalized_problem(raw_payload)
    steps = normalized.get('steps') or []
    if len(steps) != 1:
        raise ValidationError('Adaptive bank items require one direct answer step per problem.')
    resolved_tier = str(raw_payload.get('difficulty_tier') or tier or 'medium').strip().lower()
    if resolved_tier not in VALID_TIERS:
        raise ValidationError('Difficulty tier must be easy, medium, or hard.')
    family_id = _make_family_id(normalized['problem_text'], raw_payload.get('family_id'))
    step_out = {**steps[0], 'presentation': 'direct'}
    if micro_skill is not None:
        step_out['micro_skill_code'] = micro_skill.code
    out = {
        **normalized,
        'steps': [step_out],
        'difficulty_tier': resolved_tier,
        'family_id': family_id,
    }
    if micro_skill is not None:
        out['micro_skill_code'] = micro_skill.code
    return out, resolved_tier, family_id


def student_exposed_bank_keys(user, skill):
    """Return (problem_ids, family_ids, text_keys) already exposed to this student for this skill.

    Adaptive runs mark ONLY served steps as exposed so unserved items from a previous run's
    frozen slice remain fresh for later attempts. Fixed runs mark all snapshot items exposed.
    """
    exposed_problem_ids = set()
    exposed_families = set()
    exposed_texts = set()
    qs = QuestAttempt.objects.filter(student=user, quest__skill=skill).values_list(
        'content_snapshot', 'served_step_ids', 'adaptive_state',
    )
    for snapshot, served, adaptive_state in qs:
        served_set = {str(s) for s in (served or [])}
        is_adaptive = bool(adaptive_state)
        for row in (snapshot or []):
            if is_adaptive and str(row.get('id')) not in served_set:
                continue
            if row.get('problem_id'):
                exposed_problem_ids.add(str(row['problem_id']))
            fam = row.get('family_id') or (row.get('assessment_metadata') or {}).get('family_id')
            if fam:
                exposed_families.add(str(fam))
            txt = row.get('problem__text')
            if txt:
                exposed_texts.add(question_key(txt))
    return exposed_problem_ids, exposed_families, exposed_texts


def approved_bank_items_qs(classroom, skill):
    return (
        QuestionBankItem.objects.filter(
            Q(class_ref=classroom) | Q(class_ref__isnull=True),
            skill=skill,
            review_status='approved',
            usage_mode='bank',
            published_problem__isnull=False,
            published_problem__revoked_at__isnull=True,
        )
        .select_related('published_problem', 'micro_skill', 'skill')
        .order_by('created_at', 'pk')
    )


def unseen_bank_items(user, classroom, skill, *, limit=None):
    """Return approved QuestionBankItem rows not yet exposed to this student."""
    exposed_pids, exposed_fams, exposed_texts = student_exposed_bank_keys(user, skill)
    mastery = UserMastery.objects.filter(user=user, skill=skill).first()
    from bkt_engine import adaptive as adaptive_machine
    from bkt_engine.tiers import MODEL_VERSION

    target_tier = adaptive_machine.place(
        mastery.p_l if mastery else None,
        None,
        mastery.current_tier if mastery and mastery.model_version == MODEL_VERSION else None,
    )
    target_rank = VALID_TIERS.index(target_tier)

    fresh = []
    seen_families_local = set()
    seen_texts_local = set()
    for item in approved_bank_items_qs(classroom, skill):
        prob = item.published_problem
        if not prob:
            continue
        pid = str(prob.pk)
        fam = str(prob.family_id or item.family_id or '')
        tkey = question_key(prob.text)
        if pid in exposed_pids:
            continue
        if fam and (fam in exposed_fams or fam in seen_families_local):
            continue
        if tkey and (tkey in exposed_texts or tkey in seen_texts_local):
            continue
        fresh.append(item)
        if fam:
            seen_families_local.add(fam)
        if tkey:
            seen_texts_local.add(tkey)

    # Order closest to the student's current tier first while keeping variety across all tiers.
    fresh.sort(
        key=lambda it: (
            abs(VALID_TIERS.index(it.difficulty_tier) - target_rank),
            VALID_TIERS.index(it.difficulty_tier),
            str(it.pk),
        )
    )
    if limit is not None and len(fresh) > limit:
        # Guarantee up to BANK_MAX_ITEMS from the student's starting tier, then distribute remaining slots across all tiers.
        by_tier = {t: [it for it in fresh if it.difficulty_tier == t] for t in VALID_TIERS}
        picked = []
        tier_order = sorted(VALID_TIERS, key=lambda t: (abs(VALID_TIERS.index(t) - target_rank), VALID_TIERS.index(t)))
        primary_quota = min(limit, BANK_MAX_ITEMS)
        while by_tier[target_tier] and len(picked) < primary_quota:
            picked.append(by_tier[target_tier].pop(0))
        while len(picked) < limit:
            added = False
            for t in tier_order:
                if by_tier[t] and len(picked) < limit:
                    picked.append(by_tier[t].pop(0))
                    added = True
            if not added:
                break
        return picked
    return fresh


def bank_snapshot_for_student(user, classroom, skill, *, max_problems=BANK_SNAPSHOT_LIMIT):
    """Build an adaptive-compatible frozen content_snapshot from unseen approved bank items."""
    items = unseen_bank_items(user, classroom, skill, limit=max_problems)
    if not items:
        return []
    problem_ids = [item.published_problem_id for item in items]
    order_map = {pid: idx for idx, pid in enumerate(problem_ids)}
    raw_rows = list(
        ScaffoldedStep.objects.filter(problem_id__in=problem_ids)
        .order_by('pk')
        .values(
            'id', 'problem_id', 'problem__text', 'problem__diagram_type', 'problem__diagram_data',
            'problem__diagram_alt_text', 'skill_id', 'step_order', 'instruction', 'step_type',
            'options', 'expected_regex', 'expected_display', 'xp_reward', 'assessment_metadata',
            'answer_spec', 'problem__visual_widget_config',
            'presentation', 'micro_skill_id', 'micro_skill__is_active', 'micro_skill__skill_id',
            'problem__difficulty_tier', 'problem__family_id',
        )
    )
    rows = []
    for r in raw_rows:
        row = {
            'id': r['id'],
            'problem_id': r['problem_id'],
            'problem__text': r['problem__text'],
            'problem__diagram_type': r['problem__diagram_type'],
            'problem__diagram_data': r['problem__diagram_data'],
            'problem__diagram_alt_text': r['problem__diagram_alt_text'],
            'skill_id': r['skill_id'],
            'step_order': r['step_order'],
            'instruction': r['instruction'],
            'step_type': r['step_type'],
            'options': r['options'],
            'expected_regex': r['expected_regex'],
            'expected_display': r['expected_display'],
            'xp_reward': r['xp_reward'],
            'presentation': r['presentation'],
            'micro_skill_id': str(r['micro_skill_id']) if r['micro_skill_id'] else None,
            'micro_active': r['micro_skill__is_active'],
            'micro_parent_id': str(r['micro_skill__skill_id']) if r['micro_skill__skill_id'] else None,
            'difficulty_tier': r['problem__difficulty_tier'],
            'family_id': r['problem__family_id'],
        }
        config = r['problem__visual_widget_config']
        if config:
            from .widget_schema import validate_widget, validate_answer_spec
            row['widget_config'] = validate_widget(config)
            if r['step_type'] == 'widget':
                validate_answer_spec(r['answer_spec'], config)
        if r['answer_spec']:
            row['answer_spec'] = r['answer_spec']
        if r['assessment_metadata']:
            row['assessment_metadata'] = r['assessment_metadata']
        rows.append(row)

    rows.sort(key=lambda row: (order_map.get(row['problem_id'], 999), row['step_order'], str(row['id'])))
    for idx, row in enumerate(rows):
        row['review_order'] = idx
    return rows


def current_student_tier(user, skill):
    from bkt_engine import adaptive as adaptive_machine
    from bkt_engine.tiers import MODEL_VERSION

    mastery = UserMastery.objects.filter(user=user, skill=skill).first()
    return adaptive_machine.place(
        mastery.p_l if mastery else None,
        None,
        mastery.current_tier if mastery and mastery.model_version == MODEL_VERSION else None,
    )


@transaction.atomic
def record_bank_shortage(user, classroom, skill, *, tier=None, requested_count=5):
    """Create or deduplicate an open BankShortageRequest for (classroom, skill, tier)."""
    Class.objects.select_for_update().get(pk=classroom.pk)
    resolved_tier = tier if tier in ('easy', 'medium', 'hard', 'any') else current_student_tier(user, skill)
    shortage = (
        BankShortageRequest.objects.select_for_update()
        .filter(class_ref=classroom, skill=skill, difficulty_tier=resolved_tier, status='open')
        .first()
    )
    sid = str(user.pk)
    if shortage:
        waiting = list(shortage.waiting_student_ids or [])
        if sid not in waiting:
            waiting.append(sid)
            shortage.waiting_student_ids = waiting
            shortage.save(update_fields=['waiting_student_ids', 'updated_at'])
        return shortage
    return BankShortageRequest.objects.create(
        class_ref=classroom,
        skill=skill,
        difficulty_tier=resolved_tier,
        status='open',
        waiting_student_ids=[sid],
        requested_count=max(1, min(int(requested_count or 5), 12)),
    )


def resolve_matching_shortages(classroom, skill, tier, user):
    """Auto-resolve open shortages for (classroom, skill) when matching bank items are approved."""
    if not classroom:
        return 0
    return BankShortageRequest.objects.filter(
        class_ref=classroom,
        skill=skill,
        status='open',
        difficulty_tier__in=[tier, 'any'],
    ).update(
        status='resolved',
        resolved_at=timezone.now(),
        resolved_by=user,
    )


def _existing_bank_problem_texts(classroom, skill):
    texts = []
    qs = QuestionBankItem.objects.filter(
        Q(class_ref=classroom) | Q(class_ref__isnull=True),
        skill=skill,
    ).only('content_payload')
    for row in qs:
        p = (row.content_payload or {}).get('problem_text')
        if p:
            texts.append(str(p).strip())
    # Also avoid repeating the topic's common baseline problems.
    for p_text in Problem.objects.filter(
        quest__skill=skill,
        quest__lesson_items__module__class_ref=classroom,
        quest__lesson_items__status='published',
    ).values_list('text', flat=True).distinct():
        if p_text:
            texts.append(str(p_text).strip())
    return list(dict.fromkeys(texts))


def generate_bank_items(
    user,
    classroom,
    skill,
    *,
    tier='mixed',
    count=5,
    micro_skill_id=None,
    focus_context='',
):
    """Generate individual pending QuestionBankItem rows for teacher review (one row per problem)."""
    from rag_engine.utils import generate_quiz_item, generation_metadata

    if user.role != 'teacher' or classroom.teacher_id != user.pk:
        raise PermissionDenied('Only the class teacher can generate question bank items.')
    if classroom.grade_level != skill.grade_level:
        raise ValidationError('This topic does not match the class grade level.')
    try:
        total_count = max(1, min(int(count or 5), 12))
    except (TypeError, ValueError):
        raise ValidationError('Enter a valid item count between 1 and 12.')

    micro_skill = None
    if micro_skill_id:
        micro_skill = get_object_or_404(MicroSkill, pk=micro_skill_id, skill=skill, is_active=True)
    else:
        micro_skill = ensure_default_micro_skill(skill)

    tier_clean = str(tier or 'mixed').strip().lower()
    if tier_clean == 'mixed':
        # Distribute evenly across easy, medium, hard (e.g., 6 -> 2/2/2, 3 -> 1/1/1).
        base = total_count // 3
        rem = total_count % 3
        plan = [
            ('easy', base + (1 if rem >= 1 else 0)),
            ('medium', base + (1 if rem >= 2 else 0)),
            ('hard', base),
        ]
        plan = [(t, c) for t, c in plan if c > 0]
    elif tier_clean in VALID_TIERS:
        plan = [(tier_clean, total_count)]
    else:
        raise ValidationError('Tier must be mixed, easy, medium, or hard.')

    avoid = _existing_bank_problem_texts(classroom, skill)
    avoid_keys = {question_key(t) for t in avoid if t}
    staged = []

    for target_tier, batch_count in plan:
        diff = TIER_TO_DIFFICULTY[target_tier]
        micro_note = f'Target micro-skill: {micro_skill.name} ({micro_skill.code}). '
        extra_focus = (
            f'{micro_note}Generate {batch_count} distinct independent single-step multiple-choice '
            f'bank questions at {target_tier.upper()} difficulty for {skill.name}. '
            f'{str(focus_context or "").strip()}'
        )[:2000]
        raw = generate_quiz_item(
            skill.name,
            grade_level=skill.grade_level,
            domain=skill.domain,
            deped_code=skill.deped_code or '',
            purpose='assessment',
            question_count=batch_count,
            question_format='multiple_choice',
            difficulty=diff,
            focus_context=extra_focus,
            avoid_problems=avoid,
        )
        meta = generation_metadata(raw, skill)
        probs = raw.get('problems') if isinstance(raw.get('problems'), list) and raw['problems'] else [raw]
        for prob in probs:
            norm_prob, resolved_tier, family_id = _normalize_single_bank_problem(
                prob, tier=target_tier, micro_skill=micro_skill,
            )
            tkey = question_key(norm_prob['problem_text'])
            if tkey in avoid_keys:
                continue
            avoid_keys.add(tkey)
            avoid.append(norm_prob['problem_text'])
            staged.append((norm_prob, resolved_tier, family_id, {
                **meta,
                'origin': 'question_bank_ai',
                'requested_tier': target_tier,
                'micro_skill_code': micro_skill.code,
                'focus_context': str(focus_context or '')[:400],
            }))

    if not staged:
        raise ValidationError('AI did not return any new unique problems. Please try again.')

    with transaction.atomic():
        Class.objects.select_for_update().get(pk=classroom.pk)
        created = []
        for norm_prob, resolved_tier, family_id, item_meta in staged:
            created.append(
                QuestionBankItem.objects.create(
                    skill=skill,
                    micro_skill=micro_skill,
                    class_ref=classroom,
                    created_by=user,
                    difficulty_tier=resolved_tier,
                    usage_mode='bank',
                    review_status='pending',
                    family_id=family_id,
                    content_payload=norm_prob,
                    generation_metadata=item_meta,
                )
            )
    return created


@transaction.atomic
def edit_bank_item(user, item_id, payload, *, difficulty_tier=None, micro_skill_id=None):
    if user.role != 'teacher':
        raise PermissionDenied('Only teachers can edit bank items.')
    item = get_object_or_404(
        QuestionBankItem.objects.select_for_update().select_related('class_ref', 'skill', 'micro_skill'),
        pk=item_id,
    )
    if not item.class_ref or item.class_ref.teacher_id != user.pk:
        raise PermissionDenied('You do not own this question bank item.')
    if item.review_status != 'pending':
        raise ValidationError('Only pending bank items can be edited directly.')

    micro = item.micro_skill or ensure_default_micro_skill(item.skill)
    if micro_skill_id:
        micro = get_object_or_404(MicroSkill, pk=micro_skill_id, skill=item.skill, is_active=True)

    next_tier = difficulty_tier or payload.get('difficulty_tier') or item.difficulty_tier
    norm_prob, resolved_tier, family_id = _normalize_single_bank_problem(
        payload, tier=next_tier, micro_skill=micro,
    )
    item.content_payload = norm_prob
    item.difficulty_tier = resolved_tier
    item.micro_skill = micro
    item.family_id = family_id
    item.save(update_fields=['content_payload', 'difficulty_tier', 'micro_skill', 'family_id', 'updated_at'])
    return item


@transaction.atomic
def approve_bank_item(user, item_id, edited_payload=None):
    """Approve a single QuestionBankItem, publish it to the shared bank QuestLine, and resolve shortages."""
    if user.role != 'teacher':
        raise PermissionDenied('Only teachers can approve bank items.')
    item = get_object_or_404(
        QuestionBankItem.objects.select_for_update().select_related('class_ref', 'skill', 'micro_skill'),
        pk=item_id,
    )
    if not item.class_ref or item.class_ref.teacher_id != user.pk:
        raise PermissionDenied('You do not own this question bank item.')
    if item.review_status == 'approved' and item.published_problem_id:
        return item
    if item.review_status in ('rejected', 'archived'):
        raise ValidationError('Rejected or archived bank items cannot be approved.')

    Class.objects.select_for_update().get(pk=item.class_ref_id)
    micro = item.micro_skill or ensure_default_micro_skill(item.skill)
    source_payload = edited_payload if edited_payload is not None else item.content_payload
    norm_prob, resolved_tier, family_id = _normalize_single_bank_problem(
        source_payload,
        tier=(edited_payload.get('difficulty_tier') if isinstance(edited_payload, dict) else None) or item.difficulty_tier,
        micro_skill=micro,
    )
    bank_quest = get_or_create_bank_quest(item.class_ref, item.skill)
    now = timezone.now()

    problem = Problem.objects.create(
        quest=bank_quest,
        text=norm_prob['problem_text'],
        difficulty_tier=resolved_tier,
        family_id=family_id,
        is_generated=True,
        visual_widget_config=norm_prob.get('visual_widget_config') or {},
        widget_schema_version=1 if norm_prob.get('visual_widget_config') else 0,
        diagram_type=norm_prob.get('diagram_type', 'none'),
        diagram_data=norm_prob.get('diagram_data') or '',
        diagram_alt_text=norm_prob.get('diagram_alt_text') or '',
    )
    step_data = norm_prob['steps'][0]
    step_obj = ScaffoldedStep.objects.create(
        problem=problem,
        skill=item.skill,
        micro_skill=micro,
        presentation='direct',
        step_order=1,
        expected_regex=step_data['regex'],
        instruction=step_data.get('instruction', ''),
        step_type=step_data.get('step_type', 'multiple_choice'),
        answer_spec=step_data.get('answer_spec') or {},
        options=step_data.get('options') or [],
        expected_display=step_data.get('answer_latex') or step_data.get('answer_plain') or step_data.get('expected_display', ''),
        xp_reward=10,
    )
    row_for_fp = {
        'id': step_obj.pk,
        'problem_id': problem.pk,
        'problem__text': problem.text,
        'problem__diagram_type': problem.diagram_type,
        'problem__diagram_data': problem.diagram_data,
        'problem__diagram_alt_text': problem.diagram_alt_text,
        'skill_id': item.skill_id,
        'instruction': step_obj.instruction,
        'step_type': step_obj.step_type,
        'options': step_obj.options,
        'expected_regex': step_obj.expected_regex,
        'expected_display': step_obj.expected_display,
        'answer_spec': step_obj.answer_spec,
        'widget_config': problem.visual_widget_config,
    }
    assessment_meta = {
        'purpose': 'independent_assessment',
        'support_level': 'none',
        'family_id': family_id,
        'subskill_id': micro.code,
        'review_status': 'approved',
        'reviewed_by': str(user.pk),
        'reviewed_at': now.isoformat(),
    }
    row_for_fp['assessment_metadata'] = assessment_meta
    assessment_meta['review_fingerprint'] = review_fingerprint(row_for_fp)
    step_obj.assessment_metadata = assessment_meta
    step_obj.save(update_fields=['assessment_metadata'])

    hint_meta = item.generation_metadata or {}
    for h_idx, h_text in enumerate(step_data.get('hints') or []):
        if isinstance(h_text, str) and h_text.strip():
            Hint.objects.create(
                step=step_obj,
                student=None,
                attempt=None,
                hint_text=h_text.strip()[:500],
                hint_order=h_idx + 1,
                xp_cost=2 if h_idx == 0 else 3,
                generation_metadata={
                    'origin': 'question_bank_reviewed_hint',
                    'skill_id': str(item.skill_id),
                    'sources': hint_meta.get('sources') or [],
                },
            )

    item.content_payload = norm_prob
    item.difficulty_tier = resolved_tier
    item.micro_skill = micro
    item.family_id = family_id
    item.published_problem = problem
    item.review_status = 'approved'
    item.reviewed_by = user
    item.reviewed_at = now
    item.save(update_fields=[
        'content_payload', 'difficulty_tier', 'micro_skill', 'family_id',
        'published_problem', 'review_status', 'reviewed_by', 'reviewed_at', 'updated_at',
    ])
    resolve_matching_shortages(item.class_ref, item.skill, resolved_tier, user)
    return item


def reject_bank_item(user, item_id, *, regenerate=False):
    """Reject a single pending QuestionBankItem; optionally draft 1 fresh replacement immediately."""
    if user.role != 'teacher':
        raise PermissionDenied('Only teachers can reject bank items.')
    with transaction.atomic():
        item = get_object_or_404(
            QuestionBankItem.objects.select_for_update().select_related('class_ref', 'skill', 'micro_skill'),
            pk=item_id,
        )
        if not item.class_ref or item.class_ref.teacher_id != user.pk:
            raise PermissionDenied('You do not own this question bank item.')
        if item.published_problem_id or item.review_status == 'approved':
            raise ValidationError('Approved bank items cannot be rejected; archive them instead.')
        item.review_status = 'rejected'
        item.reviewed_by = user
        item.reviewed_at = timezone.now()
        item.save(update_fields=['review_status', 'reviewed_by', 'reviewed_at', 'updated_at'])
        classroom = item.class_ref
        skill = item.skill
        tier = item.difficulty_tier
        micro_id = item.micro_skill_id
        focus = (item.generation_metadata or {}).get('focus_context') or ''

    replacement = None
    if regenerate:
        created = generate_bank_items(
            user,
            classroom,
            skill,
            tier=tier,
            count=1,
            micro_skill_id=micro_id,
            focus_context=focus,
        )
        replacement = created[0] if created else None
    return item, replacement


@transaction.atomic
def archive_bank_item(user, item_id):
    """Retire an approved bank item from future runs without deleting historical attempts."""
    if user.role != 'teacher':
        raise PermissionDenied('Only teachers can archive bank items.')
    item = get_object_or_404(
        QuestionBankItem.objects.select_for_update().select_related('class_ref', 'published_problem'),
        pk=item_id,
    )
    if not item.class_ref or item.class_ref.teacher_id != user.pk:
        raise PermissionDenied('You do not own this question bank item.')
    item.review_status = 'archived'
    item.reviewed_by = user
    item.reviewed_at = timezone.now()
    item.save(update_fields=['review_status', 'reviewed_by', 'reviewed_at', 'updated_at'])
    if item.published_problem_id and not item.published_problem.revoked_at:
        item.published_problem.revoked_at = timezone.now()
        item.published_problem.revoked_reason = 'Archived by teacher from question bank'
        item.published_problem.save(update_fields=['revoked_at', 'revoked_reason'])
    return item


def serialize_bank_item(item):
    return {
        'id': str(item.pk),
        'skill_id': str(item.skill_id),
        'skill_name': item.skill.name,
        'micro_skill_id': str(item.micro_skill_id) if item.micro_skill_id else None,
        'micro_skill_code': item.micro_skill.code if item.micro_skill_id else None,
        'micro_skill_name': item.micro_skill.name if item.micro_skill_id else None,
        'class_id': str(item.class_ref_id) if item.class_ref_id else None,
        'class_name': item.class_ref.name if item.class_ref_id else 'Shared Core',
        'grade_level': item.class_ref.grade_level if item.class_ref_id else item.skill.grade_level,
        'difficulty_tier': item.difficulty_tier,
        'usage_mode': item.usage_mode,
        'review_status': item.review_status,
        'family_id': item.family_id,
        'content_payload': item.content_payload,
        'generation_metadata': item.generation_metadata,
        'published_problem_id': str(item.published_problem_id) if item.published_problem_id else None,
        'reviewed_at': item.reviewed_at.isoformat() if item.reviewed_at else None,
        'created_at': item.created_at.isoformat() if item.created_at else None,
    }


def serialize_shortage(shortage):
    waiting = shortage.waiting_student_ids if isinstance(shortage.waiting_student_ids, list) else []
    return {
        'id': str(shortage.pk),
        'class_id': str(shortage.class_ref_id),
        'class_name': shortage.class_ref.name,
        'grade_level': shortage.class_ref.grade_level,
        'skill_id': str(shortage.skill_id),
        'skill_name': shortage.skill.name,
        'difficulty_tier': shortage.difficulty_tier,
        'status': shortage.status,
        'waiting_count': len(waiting),
        'waiting_student_ids': waiting,
        'requested_count': shortage.requested_count,
        'created_at': shortage.created_at.isoformat() if shortage.created_at else None,
        'updated_at': shortage.updated_at.isoformat() if shortage.updated_at else None,
    }


def bank_coverage(classroom, skill=None):
    """Return per-topic Easy/Medium/Hard coverage counts and open shortage requests for a class."""
    from .school_skills import visible_skills_for_school
    school_id = classroom.teacher.school_id if classroom.teacher_id else None
    skills = visible_skills_for_school(school_id, grade_level=classroom.grade_level)
    if skill is not None:
        skills = [s for s in skills if s.pk == skill.pk]
    skills.sort(key=lambda s: (s.term_number, s.deped_code or '', s.name or ''))
    skill_ids = [s.pk for s in skills]
    items = list(
        QuestionBankItem.objects.filter(
            Q(class_ref=classroom) | Q(class_ref__isnull=True),
            skill_id__in=skill_ids,
            usage_mode='bank',
            review_status__in=['pending', 'approved'],
        ).values('skill_id', 'difficulty_tier', 'review_status')
    )
    shortages = list(
        BankShortageRequest.objects.filter(
            class_ref=classroom,
            skill_id__in=skill_ids,
            status='open',
        ).select_related('class_ref', 'skill')
    )
    by_skill = {
        s.pk: {
            'skill_id': str(s.pk),
            'skill_name': s.name,
            'term_number': s.term_number,
            'easy': {'approved': 0, 'pending': 0},
            'medium': {'approved': 0, 'pending': 0},
            'hard': {'approved': 0, 'pending': 0},
            'total_approved': 0,
            'total_pending': 0,
            'open_shortages': [],
        }
        for s in skills
    }
    for row in items:
        bucket = by_skill.get(row['skill_id'])
        if not bucket:
            continue
        tier = row['difficulty_tier']
        st = row['review_status']
        if tier in VALID_TIERS and st in ('approved', 'pending'):
            bucket[tier][st] += 1
            bucket[f'total_{st}'] += 1
    for sh in shortages:
        bucket = by_skill.get(sh.skill_id)
        if bucket:
            bucket['open_shortages'].append(serialize_shortage(sh))
    return list(by_skill.values())
