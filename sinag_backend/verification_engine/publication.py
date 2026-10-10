"""One atomic approval-to-library path for both teacher review APIs."""
import re
import json
from xml.etree import ElementTree
from django.db import transaction
from django.shortcuts import get_object_or_404
from django.utils import timezone
from rest_framework.exceptions import PermissionDenied, ValidationError
from sinag_core.models import LessonReviewQueue, LessonTemplate, QuestLine, Problem, ScaffoldedStep, Class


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


def normalized_payload(payload, skill=None):
    if not isinstance(payload, dict):
        raise ValidationError('Quiz content must be an object.')
    if skill:
        for key, expected in [('skill_id', str(skill.pk)), ('skill_name', skill.name), ('grade_level', str(skill.grade_level)), ('grade', str(skill.grade_level))]:
            if key in payload and str(payload[key]).strip().casefold() != str(expected).strip().casefold():
                raise ValidationError('The draft declares a different skill or grade from its review context.')
        if skill.domain and 'domain' in payload and str(payload['domain']).strip().casefold() != skill.domain.strip().casefold():
            raise ValidationError('The draft domain does not match its skill.')
    if len(json.dumps(payload, default=str)) > 60000:
        raise ValidationError('Quiz content is too large.')
    title = payload.get('quest_name') or ''
    text = payload.get('problem_text') or ''
    if not isinstance(title, str) or not isinstance(text, str):
        raise ValidationError('Quiz title and problem must be text.')
    title, text = title.strip(), text.strip()
    steps = payload.get('steps')
    if not title or len(title) > 100 or not text or len(text) > 10000 or not isinstance(steps, list) or not 1 <= len(steps) <= 20:
        raise ValidationError('Provide a title (up to 100 characters), problem text and at least one answered step.')
    normalized = []
    validated_diagram(payload)
    for index, step in enumerate(steps):
        if not isinstance(step, dict):
            raise ValidationError(f'Step {index + 1} is invalid.')
        for key in ['answer_plain', 'answer_latex', 'expected_display', 'instruction', 'regex']:
            if key in step and (not isinstance(step[key], str) or len(step[key]) > 2000):
                raise ValidationError(f'Step {index + 1} {key} must be bounded text.')
        if step.get('skill_id') or step.get('skill'):
            raise ValidationError('Step skills are assigned from the reviewed draft, not AI-provided IDs.')
        answer = (step.get('answer_plain') or '').strip()
        if answer:
            from api.grading import normalize_answer
            try:
                answer = normalize_answer(answer)
            except ValueError as error:
                raise ValidationError(f'Step {index + 1}: {error}')
        pattern = re.escape(answer).replace(r'\ ', r'\s*') if answer else str(step.get('regex') or '').strip()
        if not pattern or len(pattern) > 255 or pattern in ['.*', '.+', '^.*$', '^.+$']:
            raise ValidationError(f'Step {index + 1} needs a specific answer.')
        from api.grading import validated_pattern, InvalidAnswerPattern
        try:
            validated_pattern(pattern)
        except InvalidAnswerPattern as error:
            raise ValidationError(f'Step {index + 1}: {error}')
        step_type = step.get('step_type', 'text_input')
        options = step.get('options') or []
        if step_type not in ['text_input', 'multiple_choice', 'equation_input']:
            raise ValidationError(f'Step {index + 1} has an unsupported answer type.')
        if not isinstance(options, list) or (step_type == 'multiple_choice' and (not options or not all(isinstance(o, str) for o in options))):
            raise ValidationError(f'Step {index + 1} needs valid choices.')
        if step_type == 'multiple_choice' and answer and answer not in options:
            raise ValidationError(f'Step {index + 1} answer must match one of its choices.')
        if step_type == 'multiple_choice':
            from api.grading import grade_answer, normalize_answer
            try:
                normalized_choices = [normalize_answer(choice).casefold() for choice in options]
                if len(options) > 20 or len(set(normalized_choices)) != len(options) or sum(
                    grade_answer(pattern, choice, step_type='multiple_choice', options=options)[0] for choice in options) != 1:
                    raise ValueError('Provide distinct choices with exactly one correct answer.')
            except ValueError as error:
                raise ValidationError(f'Step {index + 1}: {error}')
        normalized.append({**step, **({'answer_plain': answer} if answer else {}), 'regex': pattern})
    return {**payload, 'quest_name': title, 'problem_text': text, 'steps': normalized}


def locked_draft(user, queue_id):
    if user.role != 'teacher':
        raise PermissionDenied('Only teachers can review drafts.')
    queue = get_object_or_404(LessonReviewQueue.objects.select_for_update(), pk=queue_id, template__created_by=user)
    template = LessonTemplate.objects.select_for_update().get(pk=queue.template_id)
    if template.target_class_id and template.target_class.teacher_id != user.pk:
        raise PermissionDenied('This draft belongs to another teacher’s class.')
    return queue, template


def publication_result(template):
    return {'status': 'approved', 'quest_id': str(template.published_quest_id),
            'class_id': str(template.target_class_id) if template.target_class_id else None,
            'message': 'Approved remediation draft is retained in your private library. Release its plan after both drafts are approved.' if template.remediation_id else
                'Approved quiz is in your homework library. Assign it to a class to release it to students.'}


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
    if queue.status != 'pending' and not (queue.status == 'approved' and decision == 'approved' and not template.published_quest_id):
        raise ValidationError('This draft has already been reviewed.')
    if decision == 'rejected':
        queue.status = 'rejected'; queue.reviewed_by = user
        queue.save(update_fields=['status', 'reviewed_by'])
        return {'status': 'rejected', 'message': 'Draft retained in Rejected history. No learning content was published.'}
    payload = normalized_payload(edited_payload if edited_payload is not None else template.content_payload, template.skill)
    if template.target_class_id and template.target_class.grade_level != template.skill.grade_level:
        raise ValidationError('Draft skill does not match the class grade.')
    if template.remediation_id:
        from api.remediation import validate_followup_payload
        validate_followup_payload(template.remediation, payload, template.purpose)
    quest = QuestLine.objects.create(skill=template.skill, name=payload['quest_name'], created_by=user, is_shared=False)
    problem = Problem.objects.create(quest=quest, text=payload['problem_text'], is_generated=True,
        diagram_type=payload.get('diagram_type', 'none'), diagram_data=payload.get('diagram_data', ''),
        diagram_alt_text=payload.get('diagram_alt_text', ''))
    for index, step in enumerate(payload['steps']):
        ScaffoldedStep.objects.create(problem=problem, skill=template.skill, step_order=index + 1,
            expected_regex=step['regex'], instruction=step.get('instruction', ''),
            step_type=step.get('step_type', 'text_input'), options=step.get('options', []),
            expected_display=step.get('answer_latex') or step.get('answer_plain') or step.get('expected_display', ''), xp_reward=10)
    template.published_quest = quest; template.content_payload = payload
    template.approved_by = user; template.approved_at = timezone.now(); template.save()
    queue.status = 'approved'; queue.reviewed_by = user
    queue.save(update_fields=['status', 'reviewed_by'])
    return publication_result(template)


@transaction.atomic
def edit_draft(user, queue_id, payload):
    queue, template = locked_draft(user, queue_id)
    if queue.status != 'pending':
        raise ValidationError('Only pending drafts can be edited.')
    template.content_payload = normalized_payload(payload, template.skill)
    if template.remediation_id:
        from api.remediation import validate_followup_payload
        validate_followup_payload(template.remediation, template.content_payload, template.purpose)
    template.save(update_fields=['content_payload'])


@transaction.atomic
def review_module_item(user, item_id, decision, changes=None):
    from sinag_core.models import LessonItem
    if user.role != 'teacher':
        raise PermissionDenied('Only the class teacher can review this lesson.')
    item = get_object_or_404(LessonItem.objects.select_for_update(), pk=item_id, module__class_ref__teacher=user)
    if decision not in ['approved', 'rejected']:
        raise ValidationError('Invalid review decision.')
    if item.status == 'published':
        if decision == 'approved':
            title, content = validated_lesson((changes or {}).get('title', item.title), (changes or {}).get('content', item.content))
            if title == item.title and content == item.content:
                return item
        raise ValidationError('Unpublish this lesson before changing its reviewed content.')
    if item.status == 'rejected' and decision != 'rejected':
        raise ValidationError('Move this rejected lesson to pending review before approving it.')
    changes = changes or {}
    if decision == 'approved':
        item.title, item.content = validated_lesson(changes.get('title', item.title), changes.get('content', item.content))
    item.status = 'published' if decision == 'approved' else 'rejected'
    item.reviewed_by = user
    item.reviewed_at = timezone.now()
    item.save(update_fields=['title', 'content', 'status', 'reviewed_by', 'reviewed_at'])
    return item
