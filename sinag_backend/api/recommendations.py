"""Read-only next actions over the existing released curriculum.

This first policy recommends modules containing real activities. It does not
grant placement, infer diagnostic content, or enforce a new evidence threshold.
"""
from django.db.models import Exists, OuterRef, Q
from django.utils import timezone
from rest_framework.views import APIView
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from sinag_core.models import LessonItem, LessonTemplate, LessonReviewQueue, ScaffoldedStep, Interaction, Hint, QuestAttempt, QuestAssignment
from .views_curriculum import MyLessonModulesView

POLICY = 'released-curriculum-next-action-v1'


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
        for row in ScaffoldedStep.objects.filter(problem__quest_id__in=quest_ids).annotate(
                seen=Exists(seen), hinted=Exists(hinted)).values('id', 'problem__quest_id', 'seen', 'hinted'):
            key = str(row['problem__quest_id'])
            freshness[key] = freshness.get(key, True) and not row['seen'] and not row['hinted'] and str(row['id']) not in exposed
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
            rows.append({'skill_id': skill['id'], 'skill_name': skill['name'], 'action': action,
                'reason': reason, 'module_id': target['id'] if target else None,
                'mastery_status': skill['mastery_status'], 'policy_version': POLICY})
        # Prefer unfinished knowledge over optional reassessment of mastered skills.
        actionable = [row for row in rows if row['module_id']]
        priority = {'continue_assessment': 0, 'take_fresh_assessment': 1, 'practice_skill': 2, 'continue_module': 3}
        actionable.sort(key=lambda row: (0 if row['action'] == 'continue_assessment' else
            2 if row['mastery_status'] == 'mastered' else 1, priority[row['action']]))
        return Response({'class_id': data['class_id'], 'policy_version': POLICY,
            'primary': actionable[0] if actionable else None, 'skills': rows,
            'placement_enabled': False, 'evidence_enforcement_enabled': False})
