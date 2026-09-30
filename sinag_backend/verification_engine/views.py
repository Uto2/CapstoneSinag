from rest_framework import viewsets, permissions, status
from rest_framework.views import APIView
from rest_framework.response import Response
from django.shortcuts import get_object_or_404
from django.utils import timezone
from sinag_core.models import (
    LessonTemplate, LessonReviewQueue, Skill, 
    QuestLine, Problem, ScaffoldedStep
)
from api.serializers import LessonReviewQueueSerializer

class IsTeacher(permissions.BasePermission):
    """Only teachers may access lesson verification tools."""
    def has_permission(self, request, view):
        return request.user.is_authenticated and request.user.role == 'teacher'

class AISubmitView(APIView):
    """
    Internal API for the AI (or RAG Engine) to submit generated math problems.
    All submissions are queued for manual human review.
    """
    # In a real app, you might restrict this to an internal service account.
    permission_classes = [permissions.IsAuthenticated]

    def post(self, request):
        skill_id = request.data.get('skill_id')
        payload = request.data.get('payload')
        tier = request.data.get('tier', 'low_confidence') # default to needing review
        
        if not skill_id or not payload:
            return Response({"error": "skill_id and payload are required"}, status=status.HTTP_400_BAD_REQUEST)
            
        skill = get_object_or_404(Skill, id=skill_id)
        
        # Create Template
        template = LessonTemplate.objects.create(
            skill=skill,
            content_payload=payload,
            tier=tier
        )
        
        # EVERYTHING goes to the queue for manual review, per user request.
        queue_item = LessonReviewQueue.objects.create(
            template=template,
            skill=skill,
            tier=tier,
            status='pending'
        )
        
        return Response({"message": "Successfully submitted to review queue.", "queue_id": queue_item.id}, status=status.HTTP_201_CREATED)

class LessonReviewViewSet(viewsets.ReadOnlyModelViewSet):
    """
    Teachers use this to view the pending queue.
    """
    serializer_class = LessonReviewQueueSerializer
    permission_classes = [IsTeacher]

    def get_queryset(self):
        # Return pending items, prioritized by urgency (low_confidence = urgent/red)
        return LessonReviewQueue.objects.filter(status='pending').order_by('created_at')

class ReviewActionView(APIView):
    """
    Teachers use this to Approve, Reject, or Edit AI content.
    """
    permission_classes = [IsTeacher]

    def post(self, request, queue_id):
        queue_item = get_object_or_404(LessonReviewQueue, id=queue_id)
        
        if queue_item.status != 'pending':
            return Response({"error": "This item has already been reviewed."}, status=status.HTTP_400_BAD_REQUEST)
            
        action = request.data.get('status') # 'approved' or 'rejected'
        edited_payload = request.data.get('edited_payload', None)
        
        if action not in ['approved', 'rejected']:
            return Response({"error": "Status must be 'approved' or 'rejected'."}, status=status.HTTP_400_BAD_REQUEST)
            
        queue_item.status = action
        queue_item.reviewed_by = request.user
        queue_item.save()
        
        if action == 'approved':
            template = queue_item.template
            template.approved_by = request.user
            template.approved_at = timezone.now()
            
            # If the teacher edited the payload before approving, save the edits!
            if edited_payload:
                template.content_payload = edited_payload
                
            template.save()
            
            # --- CREATE THE LIVE CONTENT ---
            # Payload structure expected: {"quest_name": "...", "problem_text": "...", "steps": [{"text": "...", "regex": "..."}]}
            payload = template.content_payload
            
            quest, _ = QuestLine.objects.get_or_create(
                skill=template.skill,
                name=payload.get('quest_name', f"AI Quest: {template.skill.name}")
            )
            
            problem = Problem.objects.create(
                quest=quest,
                text=payload.get('problem_text', 'Missing problem text.'),
                is_generated=True,
                diagram_type=payload.get('diagram_type', 'none'),
                diagram_data=payload.get('diagram_data', ''),
                diagram_alt_text=payload.get('diagram_alt_text', '')
            )
            
            steps = payload.get('steps', [])
            for i, step_data in enumerate(steps):
                ScaffoldedStep.objects.create(
                    problem=problem,
                    skill=template.skill,
                    step_order=i+1,
                    expected_regex=step_data.get('regex', '.*'),
                    xp_reward=10,
                    instruction=step_data.get('instruction', ''),
                    step_type=step_data.get('step_type', 'text_input'),
                    options=step_data.get('options', []),
                    expected_display=step_data.get('answer_latex', step_data.get('answer_plain', ''))
                )
                
            return Response({"message": "Approved! The AI content is now live for students to play."}, status=status.HTTP_200_OK)
            
        elif action == 'rejected':
            return Response({"message": "Rejected! The AI content has been discarded."}, status=status.HTTP_200_OK)
