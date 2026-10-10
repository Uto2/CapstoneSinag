from rest_framework import viewsets, permissions, status
from rest_framework.views import APIView
from rest_framework.response import Response
from django.shortcuts import get_object_or_404
from django.db import transaction
from sinag_core.models import (
    LessonTemplate, LessonReviewQueue, Skill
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
    permission_classes = [IsTeacher]

    @transaction.atomic
    def post(self, request):
        skill_id = request.data.get('skill_id')
        payload = request.data.get('payload')
        tier = request.data.get('tier', 'low_confidence') # default to needing review
        
        if not skill_id or not payload:
            return Response({"error": "skill_id and payload are required"}, status=status.HTTP_400_BAD_REQUEST)
            
        skill = get_object_or_404(Skill, id=skill_id)
        
        from .publication import draft_class, normalized_payload
        classroom = draft_class(request.user, request.data.get('class_id'), skill)
        payload = normalized_payload(payload, skill)
        from rest_framework import serializers
        tier = serializers.ChoiceField(choices=[key for key, _ in LessonTemplate.TIER_CHOICES]).run_validation(tier)

        # Create Template
        template = LessonTemplate.objects.create(
            created_by=request.user,
            target_class=classroom,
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
        from rest_framework.exceptions import ValidationError
        queryset = LessonReviewQueue.objects.filter(template__created_by=self.request.user).order_by('-created_at')
        review_status = self.request.query_params.get('status', 'pending')
        if review_status not in ['pending', 'approved', 'rejected', 'all']:
            raise ValidationError('Select a valid review status.')
        return queryset if review_status == 'all' else queryset.filter(status=review_status)

class ReviewActionView(APIView):
    """
    Teachers use this to Approve, Reject, or Edit AI content.
    """
    permission_classes = [IsTeacher]

    def post(self, request, queue_id):
        from .publication import review_draft
        return Response(review_draft(request.user, queue_id, request.data.get('status'), request.data.get('edited_payload')))
