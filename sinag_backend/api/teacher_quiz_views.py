"""REST API views for Teacher Quizzes and per-class empty-topic skip settings."""
from django.shortcuts import get_object_or_404
from rest_framework import permissions, status, viewsets
from rest_framework.decorators import action
from rest_framework.exceptions import PermissionDenied, ValidationError
from rest_framework.response import Response
from rest_framework.views import APIView

from sinag_core.models import Class, QuestLine, Skill
from .teacher_quizzes import (
    create_manual_draft,
    delete_draft_teacher_quiz,
    generate_ai_draft,
    publish_teacher_quiz,
    revise_teacher_quiz,
    serialize_teacher_quiz,
    serialize_teacher_quizzes_bulk,
    set_topic_skip_progression,
    update_teacher_quiz,
    withdraw_teacher_quiz,
)


class TeacherQuizViewSet(viewsets.GenericViewSet):
    permission_classes = [permissions.IsAuthenticated]

    def get_queryset(self):
        user = self.request.user
        if user.role != 'teacher':
            raise PermissionDenied('Only teachers can manage teacher quizzes.')
        qs = (
            QuestLine.objects.filter(created_by=user, content_origin='teacher_quiz')
            .select_related('skill', 'supersedes')
            .order_by('-pk')
        )
        if self.action in ('list', 'retrieve'):
            qs = qs.prefetch_related('problems__steps__hints', 'problems__steps__micro_skill')
        return qs

    def list(self, request):
        qs = self.get_queryset()
        skill_id = request.query_params.get('skill_id')
        if skill_id:
            qs = qs.filter(skill_id=skill_id)
        quiz_status = request.query_params.get('status')
        if quiz_status:
            if quiz_status not in ('draft', 'published', 'archived'):
                raise ValidationError({'status': 'Status must be draft, published, or archived.'})
            qs = qs.filter(quiz_status=quiz_status)
        class_id = request.query_params.get('class_id')
        if class_id:
            qs = qs.filter(assignments__class_ref_id=class_id, assignments__is_active=True, assignments__target_student__isnull=True).distinct()
        grade_level = request.query_params.get('grade_level')
        if grade_level:
            try:
                qs = qs.filter(skill__grade_level=int(grade_level))
            except (TypeError, ValueError):
                raise ValidationError({'grade_level': 'grade_level must be an integer.'})

        return Response(serialize_teacher_quizzes_bulk(list(qs), include_problems=True))

    def retrieve(self, request, pk=None):
        quiz = self.get_object()
        return Response(serialize_teacher_quiz(quiz, include_problems=True))

    def create(self, request):
        quiz = create_manual_draft(request.user, request.data)
        return Response(serialize_teacher_quiz(quiz, include_problems=True), status=status.HTTP_201_CREATED)

    def partial_update(self, request, pk=None):
        quiz = self.get_object()
        updated, created_revision = update_teacher_quiz(request.user, quiz, request.data)
        data = serialize_teacher_quiz(updated, include_problems=True)
        data['created_revision'] = created_revision
        return Response(data, status=status.HTTP_201_CREATED if created_revision else status.HTTP_200_OK)

    def destroy(self, request, pk=None):
        quiz = self.get_object()
        delete_draft_teacher_quiz(request.user, quiz)
        return Response(status=status.HTTP_204_NO_CONTENT)

    @action(detail=False, methods=['post'], url_path='generate-draft')
    def generate_draft(self, request):
        try:
            quiz = generate_ai_draft(request.user, request.data)
        except (PermissionDenied, ValidationError):
            raise
        except Exception as err:
            from admin_engine.subscriptions import SubscriptionLimitError
            if isinstance(err, SubscriptionLimitError):
                raise
            from rag_engine.utils import NoCurriculumContextError
            if isinstance(err, NoCurriculumContextError):
                return Response({'error': str(err)}, status=status.HTTP_409_CONFLICT)
            return Response(
                {'error': 'AI draft generation failed. Please try again or create the quiz manually.'},
                status=status.HTTP_503_SERVICE_UNAVAILABLE,
            )
        return Response(serialize_teacher_quiz(quiz, include_problems=True), status=status.HTTP_201_CREATED)

    @action(detail=True, methods=['post'], url_path='revise')
    def revise(self, request, pk=None):
        quiz = self.get_object()
        revised = revise_teacher_quiz(request.user, quiz, request.data)
        data = serialize_teacher_quiz(revised, include_problems=True)
        data['created_revision'] = True
        return Response(data, status=status.HTTP_201_CREATED)

    @action(detail=True, methods=['post'], url_path='publish')
    def publish(self, request, pk=None):
        quiz = self.get_object()
        scope = request.data.get('scope', 'selected')
        class_ids = request.data.get('class_ids')
        published, classes = publish_teacher_quiz(request.user, quiz, scope=scope, class_ids=class_ids)
        data = serialize_teacher_quiz(published, include_problems=True)
        data['published_class_count'] = len(classes)
        return Response(data, status=status.HTTP_200_OK)

    @action(detail=True, methods=['post'], url_path='withdraw')
    def withdraw(self, request, pk=None):
        quiz = self.get_object()
        class_ids = request.data.get('class_ids')
        updated, affected = withdraw_teacher_quiz(request.user, quiz, class_ids=class_ids)
        data = serialize_teacher_quiz(updated, include_problems=True)
        data['withdrawn_class_ids'] = [str(c.pk) for c in affected]
        return Response(data, status=status.HTTP_200_OK)


class ClassTopicProgressionView(APIView):
    """PATCH /api/v1/classes/{class_id}/topics/{skill_id}/progression/"""
    permission_classes = [permissions.IsAuthenticated]

    def patch(self, request, class_id, skill_id):
        if request.user.role != 'teacher':
            raise PermissionDenied('Only teachers can update topic progression settings.')
        classroom = get_object_or_404(Class, pk=class_id, teacher=request.user)
        skill = get_object_or_404(Skill, pk=skill_id)
        from .school_skills import resolve_skill_for_school
        resolve_skill_for_school(skill, classroom.teacher.school_id, require_accessible=True)
        if 'skip_in_progression' not in request.data:
            raise ValidationError({'skip_in_progression': 'Boolean skip_in_progression is required.'})
        raw = request.data.get('skip_in_progression')
        if not isinstance(raw, bool):
            raise ValidationError({'skip_in_progression': 'skip_in_progression must be a boolean.'})
        setting = set_topic_skip_progression(request.user, classroom, skill, raw)
        return Response({
            'class_id': str(classroom.pk),
            'skill_id': str(skill.pk),
            'skip_in_progression': setting.skip_in_progression,
            'updated_at': setting.updated_at.isoformat(),
        })
