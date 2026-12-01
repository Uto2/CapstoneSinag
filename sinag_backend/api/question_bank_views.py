from django.shortcuts import get_object_or_404
from rest_framework import permissions, serializers, status, viewsets
from rest_framework.decorators import action
from rest_framework.exceptions import PermissionDenied, ValidationError
from rest_framework.response import Response

from admin_engine.subscriptions import SubscriptionLimitError
from sinag_core.models import BankShortageRequest, Class, QuestionBankItem, Skill
from .question_bank import (
    approve_bank_item,
    archive_bank_item,
    bank_coverage,
    edit_bank_item,
    generate_bank_items,
    reject_bank_item,
    serialize_bank_item,
    serialize_shortage,
)


class TeacherQuestionBankViewSet(viewsets.GenericViewSet):
    """Per-item teacher review, bank coverage inspection, generation, and shortage fulfillment."""
    permission_classes = [permissions.IsAuthenticated]

    def _require_teacher(self, request):
        if request.user.role != 'teacher':
            raise PermissionDenied('Only teachers can manage the question bank.')

    def list(self, request):
        self._require_teacher(request)
        qs = QuestionBankItem.objects.filter(
            class_ref__teacher=request.user,
        ).select_related('skill', 'micro_skill', 'class_ref').order_by('-created_at')

        status_filter = request.query_params.get('status', 'pending')
        if status_filter not in ('pending', 'approved', 'rejected', 'archived', 'all'):
            raise ValidationError('Select a valid bank item status.')
        if status_filter != 'all':
            qs = qs.filter(review_status=status_filter)

        if request.query_params.get('class_id'):
            class_uuid = serializers.UUIDField().run_validation(request.query_params['class_id'])
            qs = qs.filter(class_ref_id=class_uuid)
        if request.query_params.get('skill_id'):
            skill_uuid = serializers.UUIDField().run_validation(request.query_params['skill_id'])
            qs = qs.filter(skill_id=skill_uuid)
        if request.query_params.get('tier'):
            tier = request.query_params['tier'].strip().lower()
            if tier not in ('easy', 'medium', 'hard'):
                raise ValidationError('Tier must be easy, medium, or hard.')
            qs = qs.filter(difficulty_tier=tier)

        return Response([serialize_bank_item(item) for item in qs[:150]])

    def retrieve(self, request, pk=None):
        self._require_teacher(request)
        item_uuid = serializers.UUIDField().run_validation(pk)
        item = get_object_or_404(
            QuestionBankItem.objects.select_related('skill', 'micro_skill', 'class_ref'),
            pk=item_uuid,
            class_ref__teacher=request.user,
        )
        return Response(serialize_bank_item(item))

    def partial_update(self, request, pk=None):
        self._require_teacher(request)
        item_uuid = serializers.UUIDField().run_validation(pk)
        payload = request.data.get('content_payload')
        if not isinstance(payload, dict):
            raise ValidationError('content_payload is required.')
        item = edit_bank_item(
            request.user,
            item_uuid,
            payload,
            difficulty_tier=request.data.get('difficulty_tier'),
            micro_skill_id=request.data.get('micro_skill_id'),
        )
        return Response(serialize_bank_item(item))

    @action(detail=False, methods=['get'])
    def coverage(self, request):
        self._require_teacher(request)
        class_id = request.query_params.get('class_id')
        if not class_id:
            raise ValidationError('class_id is required.')
        classroom = get_object_or_404(
            Class,
            pk=serializers.UUIDField().run_validation(class_id),
            teacher=request.user,
        )
        skill = None
        if request.query_params.get('skill_id'):
            skill = get_object_or_404(
                Skill,
                pk=serializers.UUIDField().run_validation(request.query_params['skill_id']),
            )
        return Response({
            'class_id': str(classroom.pk),
            'class_name': classroom.name,
            'grade_level': classroom.grade_level,
            'topics': bank_coverage(classroom, skill=skill),
        })

    @action(detail=False, methods=['get'])
    def shortages(self, request):
        self._require_teacher(request)
        qs = BankShortageRequest.objects.filter(
            class_ref__teacher=request.user,
            status='open',
        ).select_related('class_ref', 'skill').order_by('-updated_at')
        if request.query_params.get('class_id'):
            qs = qs.filter(class_ref_id=serializers.UUIDField().run_validation(request.query_params['class_id']))
        return Response([serialize_shortage(row) for row in qs[:100]])

    @action(detail=False, methods=['post'])
    def generate(self, request):
        self._require_teacher(request)
        class_id = request.data.get('class_id')
        skill_id = request.data.get('skill_id')
        if not class_id or not skill_id:
            raise ValidationError('class_id and skill_id are required.')
        classroom = get_object_or_404(
            Class,
            pk=serializers.UUIDField().run_validation(class_id),
            teacher=request.user,
        )
        skill = get_object_or_404(
            Skill,
            pk=serializers.UUIDField().run_validation(skill_id),
        )
        try:
            items = generate_bank_items(
                request.user,
                classroom,
                skill,
                tier=request.data.get('tier', 'mixed'),
                count=request.data.get('count', 5),
                micro_skill_id=request.data.get('micro_skill_id'),
                focus_context=request.data.get('focus_context', ''),
            )
        except (PermissionDenied, ValidationError, SubscriptionLimitError):
            raise
        except Exception as error:
            from rag_engine.utils import NoCurriculumContextError
            return Response(
                {
                    'error': str(error)
                    if isinstance(error, NoCurriculumContextError)
                    else 'AI bank drafting failed. Please try again.'
                },
                status=status.HTTP_409_CONFLICT
                if isinstance(error, NoCurriculumContextError)
                else status.HTTP_503_SERVICE_UNAVAILABLE,
            )
        return Response(
            {
                'count': len(items),
                'items': [serialize_bank_item(item) for item in items],
            },
            status=status.HTTP_201_CREATED,
        )

    @action(detail=True, methods=['post'])
    def approve(self, request, pk=None):
        self._require_teacher(request)
        item_uuid = serializers.UUIDField().run_validation(pk)
        edited = request.data.get('content_payload')
        item = approve_bank_item(request.user, item_uuid, edited_payload=edited)
        return Response(serialize_bank_item(item))

    @action(detail=True, methods=['post'])
    def reject(self, request, pk=None):
        self._require_teacher(request)
        item_uuid = serializers.UUIDField().run_validation(pk)
        regenerate = bool(request.data.get('regenerate'))
        try:
            item, replacement = reject_bank_item(request.user, item_uuid, regenerate=regenerate)
        except (PermissionDenied, ValidationError, SubscriptionLimitError):
            raise
        except Exception as error:
            from rag_engine.utils import NoCurriculumContextError
            return Response(
                {
                    'error': str(error)
                    if isinstance(error, NoCurriculumContextError)
                    else 'Old item rejected, but replacement drafting failed. Retry generation.'
                },
                status=status.HTTP_409_CONFLICT
                if isinstance(error, NoCurriculumContextError)
                else status.HTTP_503_SERVICE_UNAVAILABLE,
            )
        return Response({
            'rejected': serialize_bank_item(item),
            'replacement': serialize_bank_item(replacement) if replacement else None,
        })

    @action(detail=True, methods=['post'])
    def archive(self, request, pk=None):
        self._require_teacher(request)
        item_uuid = serializers.UUIDField().run_validation(pk)
        item = archive_bank_item(request.user, item_uuid)
        return Response(serialize_bank_item(item))
