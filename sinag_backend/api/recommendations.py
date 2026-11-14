"""Read-only next actions over the existing released curriculum.

This first policy recommends modules containing real activities. It does not
grant placement, infer diagnostic content, or enforce a new evidence threshold.
"""
from django.db.models import Count, Exists, OuterRef, Q
from django.utils import timezone
from rest_framework.views import APIView
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from sinag_core.curriculum_inventory import MEASUREMENT_SEQUENCE_CLASSIFICATION
from sinag_core.models import LessonItem, LessonTemplate, LessonReviewQueue, ScaffoldedStep, Interaction, Hint, QuestAttempt, QuestAssignment
from .views_curriculum import MyLessonModulesView

POLICY = 'released-curriculum-next-action-v1'
_SEQUENCE_GUIDANCE_BY_MICRO = {
    step['micro_skill_code']: step
    for step in MEASUREMENT_SEQUENCE_CLASSIFICATION.get('steps', [])
    if step.get('micro_skill_code')
}
_SEQUENCE_GUIDANCE_BY_OBJECTIVE = {
    'M7-Q2-M1-ESTIMATION': (
        'Focus on Part 1 (Appropriate Metric Units & Approximating Measurement) '
        'for unit choice and benchmark estimation, then attempt a fresh measurement question.'
    ),
    'M7-Q2-M2-CONVERSION': (
        'Focus on Part 2 (Metric Place-Value Ladder & Unit Conversion Worked Examples), '
        'then attempt a fresh conversion question.'
    ),
}


class MyRecommendationsView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        curriculum = MyLessonModulesView().get(request)
        if curriculum.status_code != 200:
            return curriculum
        data = curriculum.data
        modules = [row for row in data['modules'] if not row['is_locked']]
        module_ids = [row['id'] for row in modules]
        # Bulk approval inputs: never one query per node, item or template.
        approved_queue = LessonReviewQueue.objects.filter(template_id=OuterRef('pk'), status='approved',
            reviewed_by_id=OuterRef('approved_by_id'))
        templates = {str(row.published_quest_id): row for row in LessonTemplate.objects.filter(
            published_quest__lesson_items__module_id__in=module_ids).annotate(queue_approved=Exists(approved_queue))}
        items = list(LessonItem.objects.filter(module_id__in=module_ids, status='published')
            .select_related('module__class_ref', 'quest').order_by('order', 'created_at', 'pk'))
        available = []
        for item in items:
            if item.quest_id and item.quest.skill_id != item.module.skill_id:
                continue
            if (item.ai_generated or item.type == 'ai_lesson') and (
                    not item.reviewed_at or item.reviewed_by_id != item.module.class_ref.teacher_id):
                continue
            template = templates.get(str(item.quest_id))
            if template and (not template.approved_at or not template.approved_by_id
                    or template.approved_by_id != template.created_by_id
                    or template.skill_id != item.quest.skill_id or not template.queue_approved):
                continue
            available.append(item)
        quest_ids = [item.quest_id for item in available if item.quest_id]
        modes = {str(quest_id): mode for quest_id, mode in QuestAssignment.objects.filter(
            class_ref_id=data['class_id'], quest_id__in=quest_ids, is_active=True).values_list('quest_id', 'mode')}
        exposed = {str(step_id) for step_ids in QuestAttempt.objects.filter(student=request.user,
            quest_id__in=quest_ids).values_list('step_ids', flat=True) for step_id in step_ids}
        seen = Interaction.objects.filter(user=request.user, step_id=OuterRef('pk'))
        hinted = Hint.objects.filter(student=request.user, step_id=OuterRef('pk'))
        freshness = {}
        skill_error_buckets = {}
        for row in ScaffoldedStep.objects.filter(problem__quest_id__in=quest_ids).annotate(
                seen=Exists(seen),
                hinted=Exists(hinted),
                error_count=Count('interactions', filter=Q(interactions__user=request.user, interactions__is_correct=False)),
        ).values(
                'id', 'problem__quest_id', 'skill_id', 'micro_skill__code', 'assessment_metadata', 'seen', 'hinted', 'error_count'
        ):
            key = str(row['problem__quest_id'])
            freshness[key] = freshness.get(key, True) and not row['seen'] and not row['hinted'] and str(row['id']) not in exposed
            err_cnt = int(row['error_count'] or 0)
            if err_cnt > 0:
                meta = row.get('assessment_metadata') or {}
                obj_code = meta.get('objective_code') or ''
                obj_title = meta.get('objective_title') or ''
                ms_code = row.get('micro_skill__code') or ''
                bucket_key = (obj_code, ms_code, obj_title)
                sk_buckets = skill_error_buckets.setdefault(str(row['skill_id']), {})
                sk_buckets[bucket_key] = sk_buckets.get(bucket_key, 0) + err_cnt
        active_items = set(str(value) for value in QuestAttempt.objects.filter(student=request.user,
            class_ref_id=data['class_id'], item_id__in=[item.pk for item in available],
            state='in_progress', completed_at__isnull=True).filter(
                Q(expires_at__isnull=True) | Q(expires_at__gt=timezone.now())).values_list('item_id', flat=True))
        by_module = {}
        for item in available:
            by_module.setdefault(str(item.module_id), []).append(item)
        rows = []
        for skill in data['skills']:
            candidates = [module for module in modules if module['skill_id'] == skill['id']]
            action, reason, target = 'teacher_review_needed', 'No suitable released activity is available for this skill.', None
            ranked = []
            for module in candidates:
                completed = {item['id'] for item in module['items'] if item['is_completed']}
                for item in by_module.get(module['id'], []):
                    if str(item.pk) in active_items:
                        ranked.append((0, 'continue_assessment', 'Resume your current activity in this module.', module))
                    elif item.type == 'activity' and modes.get(str(item.quest_id)) == 'practice' and str(item.pk) not in completed:
                        ranked.append((2, 'practice_skill', 'Released practice is available. Practice does not add independent mastery evidence.', module))
                    elif item.type == 'activity' and modes.get(str(item.quest_id)) != 'practice' and freshness.get(str(item.quest_id), False):
                        ranked.append((1, 'take_fresh_assessment', 'An activity with unseen, unhinted steps is available. Open the module to review it.', module))
                    elif str(item.pk) not in completed and item.type != 'activity':
                        ranked.append((3, 'continue_module', 'Continue the released learning material for this skill.', module))
            if ranked:
                _, action, reason, target = min(ranked, key=lambda row: row[0])
            elif skill['is_locked'] and not candidates:
                action, reason = 'blocked', skill['availability']['detail']
            elif candidates:
                reason = 'No fresh assessment or unfinished learning material is available. Ask your teacher for the next activity.'

            recommended_focus = None
            sk_buckets = skill_error_buckets.get(skill['id']) or {}
            repeated_buckets = [(b_key, cnt) for b_key, cnt in sk_buckets.items() if cnt >= 2]
            if repeated_buckets:
                (top_obj_code, top_ms_code, top_obj_title), top_cnt = max(
                    repeated_buckets, key=lambda pair: (pair[1], bool(pair[0][0]), bool(pair[0][1]))
                )
                seq_step = _SEQUENCE_GUIDANCE_BY_MICRO.get(top_ms_code)
                guidance = (
                    (seq_step and seq_step.get('practice_focus'))
                    or _SEQUENCE_GUIDANCE_BY_OBJECTIVE.get(top_obj_code)
                    or 'Review the targeted subskill worked example in this module before attempting a fresh question.'
                )
                recommended_focus = {
                    'step_id': seq_step['step_id'] if seq_step else (top_ms_code or top_obj_code or 'subskill_review'),
                    'objective_code': top_obj_code or None,
                    'objective_title': top_obj_title or (seq_step['title'] if seq_step else None),
                    'micro_skill_code': top_ms_code or None,
                    'error_count': top_cnt,
                    'practice_guidance': guidance,
                    'next_step': 'practice_then_fresh_question',
                    'keep_earned_access': True,
                }
                if not skill['is_locked']:
                    reason = f"{reason} Targeted practice focus: {guidance}"

            row_payload = {
                'skill_id': skill['id'],
                'skill_name': skill['name'],
                'action': action,
                'reason': reason,
                'module_id': target['id'] if target else None,
                'mastery_status': skill['mastery_status'],
                'policy_version': POLICY,
            }
            if recommended_focus is not None:
                row_payload['recommended_focus'] = recommended_focus
            rows.append(row_payload)
        # Prefer unfinished knowledge over optional reassessment of mastered skills.
        actionable = [row for row in rows if row['module_id']]
        priority = {'continue_assessment': 0, 'take_fresh_assessment': 1, 'practice_skill': 2, 'continue_module': 3}
        actionable.sort(key=lambda row: (0 if row['action'] == 'continue_assessment' else
            2 if row['mastery_status'] == 'mastered' else 1, priority[row['action']]))
        return Response({'class_id': data['class_id'], 'policy_version': POLICY,
            'primary': actionable[0] if actionable else None, 'skills': rows,
            'placement_enabled': False, 'evidence_enforcement_enabled': False})
