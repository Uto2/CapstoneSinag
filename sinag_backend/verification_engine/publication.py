"""One atomic approval-to-library path for both teacher review APIs."""
import re
import json
from xml.etree import ElementTree
from django.db import transaction
from django.shortcuts import get_object_or_404
from django.utils import timezone
from rest_framework.exceptions import PermissionDenied, ValidationError
from sinag_core.models import (
    LessonReviewQueue, LessonTemplate, QuestLine, Problem, ScaffoldedStep,
    Hint, LessonModule, LessonItem, Class,
)


def validated_diagram(payload):
    kind = payload.get('diagram_type', 'none')
    data = payload.get('diagram_data')
    alt = payload.get('diagram_alt_text') or ''
    if not isinstance(alt, str) or len(alt) > 255:
        raise ValidationError('Diagram description must be at most 255 characters.')
    if kind == 'none':
        if data not in [None, '']:
            raise ValidationError('A diagram needs a supported diagram type.')
        return
    if kind != 'svg' or not isinstance(data, str) or len(data) > 30000 or not alt.strip():
        raise ValidationError('Generated diagrams must be bounded, accessible, self-contained SVG.')
    if re.search(r'<!|\b(?:href|on\w+)\s*=|url\s*\(|javascript:', data, re.I):
        raise ValidationError('SVG cannot contain external references or executable content.')
    try:
        root = ElementTree.fromstring(data)
    except ElementTree.ParseError:
        raise ValidationError('The SVG diagram is malformed.')
    allowed = {'svg', 'g', 'path', 'line', 'rect', 'circle', 'ellipse', 'polygon', 'polyline', 'text', 'tspan', 'title', 'desc'}
    if root.tag.split('}')[-1] != 'svg' or not root.get('viewBox'):
        raise ValidationError('An SVG diagram needs a viewBox.')
    try:
        box = [float(part) for part in root.get('viewBox').replace(',', ' ').split()]
        import math
        if len(box) != 4 or not all(math.isfinite(value) for value in box) or box[2] <= 0 or box[3] <= 0 or len(list(root.iter())) > 200:
            raise ValueError()
    except ValueError:
        raise ValidationError('The SVG viewBox or element count is invalid.')
    for node in root.iter():
        if node.tag.split('}')[-1] not in allowed or any(key.split('}')[-1].lower().startswith('on') or
            key.split('}')[-1].lower() in ['href', 'src'] or re.search(r'url\s*\(|javascript:|@import', value, re.I)
            for key, value in node.attrib.items()):
            raise ValidationError('The SVG includes an unsupported element or event handler.')


def validated_lesson(title, content):
    from rag_engine.utils import bounded_text
    try:
        title = bounded_text(title, 255)
        if not isinstance(content, dict):
            raise ValueError('Lesson content must be an object.')
        text = bounded_text(content.get('text'))
    except ValueError as error:
        raise ValidationError(str(error))
    from api.widget_schema import validate_content
    validate_content(content)
    return title, {**content, 'text': text}


def draft_class(user, class_id, skill):
    if not class_id:
        return None
    from rest_framework import serializers
    class_id = serializers.UUIDField().run_validation(class_id)
    classroom = get_object_or_404(Class, pk=class_id, teacher=user)
    if classroom.grade_level != skill.grade_level:
        raise ValidationError('This skill does not match the class grade.')
    return classroom


def _normalized_problem(problem_data, *, problem_index=None, allow_incomplete=False):
    prefix = f'Problem {problem_index + 1}, ' if problem_index is not None else ''
    if not isinstance(problem_data, dict):
        raise ValidationError(f'{prefix or "Quiz "}problem entry must be an object.')
    text = problem_data.get('problem_text') if 'problem_text' in problem_data else problem_data.get('text', '')
    if not isinstance(text, str):
        raise ValidationError('Quiz title and problem must be text.')
    text = text.strip()
    steps = problem_data.get('steps')
    if not text or len(text) > 10000 or not isinstance(steps, list) or not 1 <= len(steps) <= 20:
        raise ValidationError('Provide a title (up to 100 characters), problem text and at least one answered step.')
    validated_diagram(problem_data)
    from api.widget_schema import validate_widget,validate_answer_spec,validate_content
    validate_content(problem_data)
    config=problem_data.get('visual_widget_config') or {}
    if config:validate_widget(config)
    normalized_steps = []
    for index, step in enumerate(steps):
        step_label = f'{prefix}Step {index + 1}'
        if not isinstance(step, dict):
            raise ValidationError(f'{step_label} is invalid.')
        for key in ['answer_plain', 'answer_latex', 'expected_display', 'instruction', 'regex']:
            if key in step and (not isinstance(step[key], str) or len(step[key]) > 2000):
                raise ValidationError(f'{step_label} {key} must be bounded text.')
        if step.get('skill_id') or step.get('skill'):
            raise ValidationError('Step skills are assigned from the reviewed draft, not AI-provided IDs.')
        answer = (step.get('answer_plain') or '').strip()
        if answer:
            from api.grading import normalize_answer
            try:
                answer = normalize_answer(answer)
            except ValueError as error:
                raise ValidationError(f'{step_label}: {error}')
        pattern = re.escape(answer).replace(r'\ ', r'\s*') if answer else str(step.get('regex') or '').strip()
        if step.get('step_type')=='widget':
            if not config:raise ValidationError('Widget steps require a validated visual configuration.')
            validate_answer_spec(step.get('answer_spec'),config)
            pattern='__widget__'
        incomplete=allow_incomplete and not pattern and step.get('step_type','text_input')!='widget'
        if (not pattern and not incomplete) or len(pattern) > 255 or pattern in ['.*', '.+', '^.*$', '^.+$']:
            raise ValidationError(f'{step_label} needs a specific answer.')
        from api.grading import validated_pattern, InvalidAnswerPattern
        try:
            if not incomplete:validated_pattern(pattern)
        except InvalidAnswerPattern as error:
            raise ValidationError(f'{step_label}: {error}')
        step_type = step.get('step_type', 'text_input')
        options = step.get('options') or []
        if step_type not in ['text_input', 'multiple_choice', 'equation_input','widget']:
            raise ValidationError(f'{step_label} has an unsupported answer type.')
        if not isinstance(options, list) or (step_type == 'multiple_choice' and (not options or not all(isinstance(o, str) for o in options))):
            raise ValidationError(f'{step_label} needs valid choices.')
        if step_type == 'multiple_choice' and answer and answer not in options:
            raise ValidationError(f'{step_label} answer must match one of its choices.')
        if step_type == 'multiple_choice':
            from api.grading import grade_answer, normalize_answer
            try:
                normalized_choices = [normalize_answer(choice).casefold() for choice in options]
                if len(options) > 20 or len(set(normalized_choices)) != len(options) or sum(
                    grade_answer(pattern, choice, step_type='multiple_choice', options=options)[0] for choice in options) != 1:
                    raise ValueError('Provide distinct choices with exactly one correct answer.')
            except ValueError as error:
                raise ValidationError(f'{step_label}: {error}')
        normalized_hints = None
        if 'hints' in step and step['hints'] is not None:
            raw_hints = step['hints']
            if not isinstance(raw_hints, list) or len(raw_hints) > 4:
                raise ValidationError(f'{step_label} hints must be a list of up to 4 items.')
            normalized_hints = []
            from rag_engine.utils import bounded_text
            for h_item in raw_hints:
                h_raw = h_item.get('hint_text', '') if isinstance(h_item, dict) else h_item
                if not isinstance(h_raw, str):
                    raise ValidationError(f'{step_label} hint must be text.')
                h_trimmed = h_raw.strip()
                if not h_trimmed:
                    continue
                try:
                    normalized_hints.append(bounded_text(h_trimmed, 500))
                except ValueError as error:
                    raise ValidationError(f'{step_label} hint: {error}')
        step_out = {**step, **({'needs_answer':incomplete} if allow_incomplete else {}), **({'answer_plain': answer} if answer else {}), 'regex': pattern}
        if normalized_hints is not None:
            step_out['hints'] = normalized_hints
        normalized_steps.append(step_out)
    return {
        **({'visual_widget_config':config} if config else {}),
        'problem_text': text,
        'diagram_type': problem_data.get('diagram_type', 'none'),
        'diagram_data': problem_data.get('diagram_data'),
        'diagram_alt_text': problem_data.get('diagram_alt_text') or '',
        'steps': normalized_steps,
    }


MAX_FIXED_QUIZ_PROBLEMS = 20


def normalized_payload(payload, skill=None):
    if isinstance(payload,dict) and payload.get('schema')=='sinag://ai/tiered-pool/v1':
        if not skill:raise ValidationError('Tiered pools require a trusted topic context.')
        from api.tiered_pools import normalize_pool
        return normalize_pool(payload,skill)
    from api.widget_schema import validate_content
    validate_content(payload)
    if not isinstance(payload, dict):
        raise ValidationError('Quiz content must be an object.')
    if skill:
        for key, expected in [('skill_id', str(skill.pk)), ('skill_name', skill.name), ('grade_level', str(skill.grade_level)), ('grade', str(skill.grade_level))]:
            if key in payload and str(payload[key]).strip().casefold() != str(expected).strip().casefold():
                raise ValidationError('The draft declares a different skill or grade from its review context.')
        if skill.domain and 'domain' in payload and str(payload['domain']).strip().casefold() != skill.domain.strip().casefold():
            raise ValidationError('The draft domain does not match its skill.')
    if len(json.dumps(payload, default=str)) > 240000:
        raise ValidationError('Quiz content is too large.')
    title = payload.get('quest_name') or ''
    if not isinstance(title, str):
        raise ValidationError('Quiz title and problem must be text.')
    title = title.strip()
    if not title or len(title) > 100:
        raise ValidationError('Provide a title (up to 100 characters), problem text and at least one answered step.')
    raw_problems = payload.get('problems')
    if raw_problems is not None:
        if not isinstance(raw_problems, list) or not 1 <= len(raw_problems) <= MAX_FIXED_QUIZ_PROBLEMS:
            raise ValidationError(f'A quiz draft must contain between 1 and {MAX_FIXED_QUIZ_PROBLEMS} problems.')
        normalized_problems = [_normalized_problem(p, problem_index=idx) for idx, p in enumerate(raw_problems)]
        first = normalized_problems[0]
        result = {
            **payload,
            'quest_name': title,
            'problem_text': first['problem_text'],
            'diagram_type': first['diagram_type'],
            'diagram_data': first['diagram_data'],
            'diagram_alt_text': first['diagram_alt_text'],
            'steps': first['steps'],
            'problems': normalized_problems,
        }
        return result
    single = _normalized_problem(payload, problem_index=None)
    return {**payload, 'quest_name': title, 'problem_text': single['problem_text'], 'steps': single['steps']}


def locked_draft(user, queue_id):
    if user.role != 'teacher':
        raise PermissionDenied('Only teachers can review drafts.')
    queue = get_object_or_404(LessonReviewQueue.objects.select_for_update(), pk=queue_id, template__created_by=user)
    template = LessonTemplate.objects.select_for_update().get(pk=queue.template_id)
    if template.target_class_id and template.target_class.teacher_id != user.pk:
        raise PermissionDenied('This draft belongs to another teacher’s class.')
    return queue, template


def publication_result(template):
    meta = template.generation_metadata or {}
    module_id = meta.get('target_module_id')
    activity_item_id = meta.get('published_activity_item_id')
    if meta.get('mastery_followup'):
        message = 'Approved follow-up assessment is now assigned to the source student. Their BKT mastery carries forward.'
    elif template.remediation_id and template.remediation.origin == 'quiz_failure':
        message = 'Approved 5-item remedial has been released to the student.'
    elif template.remediation_id:
        message = 'Approved remediation draft is retained in your private library. Release its plan after both drafts are approved.'
    elif activity_item_id:
        message = 'Approved quiz has been published directly into the selected curriculum module.'
    else:
        message = 'Approved quiz is in your homework library. Assign it to a class to release it to students.'
    result = {
        'status': 'approved',
        'quest_id': str(template.published_quest_id),
        'class_id': str(template.target_class_id) if template.target_class_id else None,
        'message': message,
    }
    if module_id:
        result['module_id'] = str(module_id)
    if activity_item_id:
        result['activity_item_id'] = str(activity_item_id)
    return result


@transaction.atomic
def review_draft(user, queue_id, decision, edited_payload=None):
    if decision not in ['approved', 'rejected']:
        raise ValidationError('Status must be approved or rejected.')
    queue, template = locked_draft(user, queue_id)
    if queue.status in ['pending', 'approved'] and decision == 'approved' and template.published_quest_id:
        if queue.status == 'pending':
            queue.status = 'approved'; queue.reviewed_by = user
            queue.save(update_fields=['status', 'reviewed_by'])
        return publication_result(template)
    if template.published_quest_id:
        raise ValidationError('Published content cannot be rejected through its draft.')
    if queue.status == 'rejected' and decision == 'rejected':
        return {'status': 'rejected', 'message': 'Draft retained in Rejected history. No learning content was published.'}
    if queue.status not in ['pending','in_review'] and not (queue.status == 'approved' and decision == 'approved' and not template.published_quest_id):
        raise ValidationError('This draft has already been reviewed.')
    if decision == 'rejected':
        queue.status = 'rejected'; queue.reviewed_by = user
        queue.save(update_fields=['status', 'reviewed_by'])
        if (template.generation_metadata or {}).get('mastery_followup'):
            from api.mastery_followup import retry_rejected
            retry_rejected(template)
        if template.remediation_id and template.remediation.origin == 'quiz_failure':
            from api.quiz_remediation import requeue_rejected_quiz_remediation
            requeue_rejected_quiz_remediation(template)
        return {'status': 'rejected', 'message': 'Draft retained in Rejected history. No learning content was published.'}
    tiered=bool((template.generation_metadata or {}).get('tiered_pool'))
    if tiered:
        from api.tiered_pools import fingerprint,normalize_pool,readiness,exposed,SCHEMA
        if fingerprint(template.content_payload)!=template.generation_metadata.get('draft_fingerprint'):raise ValidationError('Draft fingerprint changed outside review. Save a reviewed revision first.')
        candidate=edited_payload if edited_payload is not None else template.content_payload
        if not isinstance(candidate,dict) or candidate.get('schema')!=SCHEMA:raise ValidationError('An adaptive draft cannot silently become a fixed quiz.')
        if not template.target_class_id:raise ValidationError('Adaptive pool requires its original class context.')
        Class.objects.select_for_update().get(pk=template.target_class_id,teacher=user)
        payload=readiness(normalize_pool(candidate,template.skill,avoid=exposed(template.target_class)),template.skill)
    else:
        payload = normalized_payload(edited_payload if edited_payload is not None else template.content_payload, template.skill)
    if template.target_class_id and template.target_class.grade_level != template.skill.grade_level:
        raise ValidationError('Draft skill does not match the class grade.')
    if template.remediation_id:
        if template.remediation.origin!='struggle_event' and payload.get('problems') and not (1 <= len(payload['problems']) <= 6):
            raise ValidationError('Targeted remediation drafts must contain between 1 and 6 problems.')
        from api.remediation import validate_followup_payload
        validate_followup_payload(template.remediation, payload, template.purpose)
        if template.remediation.origin=='struggle_event':
            from api.remediation import validate_struggle_payload
            validate_struggle_payload(template.remediation,payload,template.purpose)
    followup_attempt = None
    if (template.generation_metadata or {}).get('mastery_followup'):
        from api.mastery_followup import publication_source
        followup_attempt = publication_source(template, user, payload)
    target_module = None
    target_module_id = (template.generation_metadata or {}).get('target_module_id')
    if target_module_id and not template.remediation_id:
        target_module = LessonModule.objects.select_for_update().filter(
            pk=target_module_id, class_ref__teacher=user
        ).select_related('class_ref', 'skill').first()
        if not target_module:
            raise ValidationError('Target curriculum module was not found or belongs to another teacher.')
        if template.target_class_id and target_module.class_ref_id != template.target_class_id:
            raise ValidationError('Target module does not belong to the draft target class.')
        if tiered and target_module.skill_id!=template.skill_id:raise ValidationError('Adaptive pool topic must match its target module.')
        if target_module.class_ref.grade_level != template.skill.grade_level:
            raise ValidationError('Target module class grade does not match the quiz skill grade.')
    quest = QuestLine.objects.create(
        skill=template.skill,
        name=payload['quest_name'],
        created_by=user,
        is_shared=False,
        delivery_mode='adaptive' if tiered else 'fixed',
        assigned_class=target_module.class_ref if target_module else None,
    )
    problems_list = payload.get('problems') or [payload]
    micro_skills_by_code = (
        {m.code: m for m in template.skill.micro_skills.filter(is_active=True)}
        if tiered else {}
    )
    problem_objs = []
    step_objs = []
    hint_objs = []
    hint_meta = template.generation_metadata or {}
    for prob_data in problems_list:
        problem = Problem(
            quest=quest,
            text=prob_data['problem_text'],
            **({'difficulty_tier':prob_data['difficulty_tier'],'family_id':prob_data['family_id']} if tiered else {}),
            is_generated=True,
            visual_widget_config=prob_data.get('visual_widget_config',{}),
            widget_schema_version=1 if prob_data.get('visual_widget_config') else 0,
            diagram_type=prob_data.get('diagram_type', 'none'),
            diagram_data=prob_data.get('diagram_data') or '',
            diagram_alt_text=prob_data.get('diagram_alt_text') or '',
        )
        problem_objs.append(problem)
        for index, step in enumerate(prob_data['steps']):
            step_obj = ScaffoldedStep(
                problem=problem,
                skill=template.skill,
                **({'micro_skill':micro_skills_by_code[step['micro_skill_code']],'presentation':step['presentation']} if tiered else {}),
                step_order=index + 1,
                expected_regex=step['regex'],
                instruction=step.get('instruction', ''),
                step_type=step.get('step_type', 'text_input'),
                answer_spec=step.get('answer_spec',{}),
                options=step.get('options', []),
                expected_display=step.get('answer_latex') or step.get('answer_plain') or step.get('expected_display', '') or (step.get('answer_spec',{}).get('expected','') if isinstance(step.get('answer_spec',{}).get('expected'),str) and len(step['answer_spec']['expected'])<=255 else ''),
                xp_reward=10,
            )
            step_objs.append(step_obj)
            for h_idx, h_text in enumerate(step.get('hints') or []):
                hint_objs.append(Hint(
                    step=step_obj,
                    student=None,
                    attempt=None,
                    hint_text=h_text,
                    hint_order=h_idx + 1,
                    xp_cost=2 if h_idx == 0 else 3,
                    generation_metadata=hint_meta,
                ))
    if problem_objs:
        Problem.objects.bulk_create(problem_objs)
    if step_objs:
        ScaffoldedStep.objects.bulk_create(step_objs)
    if hint_objs:
        Hint.objects.bulk_create(hint_objs)
    if tiered:
        from api.completion import quest_snapshot,content_version
        from bkt_engine.runtime import pool_from_snapshot
        from api.assessment_policy import review_fingerprint
        micros={str(m.pk):m.code for m in micro_skills_by_code.values()}
        snapshot=quest_snapshot(quest);pool_from_snapshot(snapshot)
        reviewed_at_iso = timezone.now().isoformat()
        steps_by_id = {str(s.pk): s for s in step_objs}
        steps_to_update = []
        for row in snapshot:
            meta={'purpose':'independent_assessment' if row['presentation']=='direct' else 'practice','support_level':'none' if row['presentation']=='direct' else 'scaffold','family_id':row['family_id'],'subskill_id':micros[row['micro_skill_id']],'review_status':'approved','reviewed_by':str(user.pk),'reviewed_at':reviewed_at_iso}
            row['assessment_metadata']=meta;meta['review_fingerprint']=review_fingerprint(row)
            step_inst = steps_by_id.get(str(row['id']))
            if step_inst is not None:
                step_inst.assessment_metadata = meta
                steps_to_update.append(step_inst)
            else:
                ScaffoldedStep.objects.filter(pk=row['id']).update(assessment_metadata=meta)
        if steps_to_update:
            ScaffoldedStep.objects.bulk_update(steps_to_update, ['assessment_metadata'])
        template.generation_metadata={**template.generation_metadata,'draft_fingerprint':fingerprint(payload),'approved_content_version':content_version(quest_snapshot(quest))}
    now = timezone.now()
    template.published_quest = quest; template.content_payload = payload
    template.approved_by = user; template.approved_at = now; template.save()
    if template.remediation_id and template.remediation.origin=='struggle_event':
        from api.remediation import configure_struggle_quest
        configure_struggle_quest(template,user)
    queue.status = 'approved'; queue.reviewed_by = user
    queue.save(update_fields=['status', 'reviewed_by'])
    if template.remediation_id and template.remediation.origin == 'quiz_failure':
        from api.quiz_remediation import release_quiz_failure_plan
        release_quiz_failure_plan(user, template.remediation, template)
    if followup_attempt:
        from api.mastery_followup import release
        release(template, followup_attempt, user)
    if target_module:
        if not target_module.is_published:
            target_module.is_published = True
            target_module.save(update_fields=['is_published'])
        from django.db.models import Max
        max_order = LessonItem.objects.filter(module=target_module).aggregate(Max('order'))['order__max']
        item_title = payload['quest_name'] if payload['quest_name'].lower().startswith(('quiz:', 'activity:')) else f"Quiz: {payload['quest_name']}"
        activity_item = LessonItem.objects.create(
            module=target_module,
            type='activity',
            status='published',
            ai_generated=True,
            reviewed_by=user,
            reviewed_at=now,
            title=item_title[:200],
            quest=quest,
            order=(max_order or 0) + 1,
            generation_metadata=template.generation_metadata or {},
        )
        template.generation_metadata = {
            **(template.generation_metadata or {}),
            'published_activity_item_id': str(activity_item.pk),
        }
        template.save(update_fields=['generation_metadata'])
    return publication_result(template)


@transaction.atomic
def edit_draft(user, queue_id, payload):
    queue, template = locked_draft(user, queue_id)
    if queue.status not in ['pending','in_review']:
        raise ValidationError('Only pending drafts can be edited.')
    if (template.generation_metadata or {}).get('tiered_pool') and payload.get('schema')!='sinag://ai/tiered-pool/v1':raise ValidationError('Preserve adaptive pool metadata when editing.')
    normalized = normalized_payload(payload, template.skill)
    if template.remediation_id:
        if template.remediation.origin != 'struggle_event' and normalized.get('problems') and not (1 <= len(normalized['problems']) <= 6):
            raise ValidationError('Targeted remediation drafts must contain between 1 and 6 problems.')
        from api.remediation import validate_followup_payload
        validate_followup_payload(template.remediation, normalized, template.purpose)
        if template.remediation.origin == 'struggle_event':
            from api.remediation import validate_struggle_payload
            validate_struggle_payload(template.remediation,normalized,template.purpose)
        if template.remediation.origin in ('quiz_failure', 'assessment_review'):
            edited_expl = str(payload.get('explanation') or payload.get('concept_refresher') or '').strip()
            if edited_expl:
                normalized['explanation'] = edited_expl
                template.remediation.explanation = edited_expl
                template.remediation.save(update_fields=['explanation'])
    template.content_payload = normalized
    if (template.generation_metadata or {}).get('tiered_pool'):
        from api.tiered_pools import fingerprint
        template.generation_metadata={**template.generation_metadata,'draft_fingerprint':fingerprint(normalized)}
    template.save(update_fields=['content_payload','generation_metadata'])


@transaction.atomic
def review_module_item(user, item_id, decision, changes=None):
    from sinag_core.models import LessonItem
    if user.role != 'teacher':
        raise PermissionDenied('Only the class teacher can review this lesson.')
    item = get_object_or_404(
        LessonItem.objects.select_for_update().select_related('module'),
        pk=item_id,
        module__class_ref__teacher=user,
    )
    if decision not in ['approved', 'rejected']:
        raise ValidationError('Invalid review decision.')
    if item.status == 'published':
        if decision == 'approved':
            title, content = validated_lesson((changes or {}).get('title', item.title), (changes or {}).get('content', item.content))
            if title == item.title and content == item.content:
                if not item.module.is_published:
                    item.module.is_published = True
                    item.module.save(update_fields=['is_published'])
                return item
        raise ValidationError('Unpublish this lesson before changing its reviewed content.')
    if item.status == 'rejected' and decision != 'rejected':
        raise ValidationError('Move this rejected lesson to pending review before approving it.')
    changes = changes or {}
    if decision == 'approved':
        item.title, item.content = validated_lesson(changes.get('title', item.title), changes.get('content', item.content))
        if not item.module.is_published:
            item.module.is_published = True
            item.module.save(update_fields=['is_published'])
    item.status = 'published' if decision == 'approved' else 'rejected'
    item.reviewed_by = user
    item.reviewed_at = timezone.now()
    item.save(update_fields=['title', 'content', 'status', 'reviewed_by', 'reviewed_at'])
    return item
