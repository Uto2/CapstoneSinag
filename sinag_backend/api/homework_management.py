"""Server-graded homework. No BKT interactions, quest runs or XP mutations."""
from django.db import transaction
from django.shortcuts import get_object_or_404
from django.utils import timezone
from rest_framework import serializers, viewsets
from rest_framework.decorators import action
from rest_framework.exceptions import PermissionDenied, ValidationError
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.throttling import ScopedRateThrottle
from sinag_core.models import Class, Skill, Homework, HomeworkAssignment, HomeworkResult


class HomeworkQuestion(serializers.Serializer):
    prompt = serializers.CharField(max_length=4000)
    choices = serializers.ListField(child=serializers.CharField(max_length=1500), min_length=4, max_length=4)
    correct_index = serializers.IntegerField(min_value=0, max_value=3)
    explanation = serializers.CharField(max_length=4000, allow_blank=True, default='')

    def validate_choices(self, value):
        if len({choice.casefold().strip() for choice in value}) != 4:
            raise ValidationError('Use four distinct answer choices.')
        return value


class HomeworkFields(serializers.ModelSerializer):
    title = serializers.CharField(max_length=160)
    instructions = serializers.CharField(max_length=10000, allow_blank=True, required=False)
    grade_level = serializers.IntegerField(min_value=7, max_value=10)
    questions = HomeworkQuestion(many=True, allow_empty=False, max_length=20)

    class Meta:
        model = Homework
        fields = ['id', 'title', 'instructions', 'questions', 'grade_level', 'ai_generated', 'approved_at', 'created_at']
        read_only_fields = ['id', 'ai_generated', 'approved_at', 'created_at']


class Target(serializers.Serializer):
    class_id = serializers.UUIDField()
    due_date = serializers.DateTimeField()


class Publish(serializers.Serializer):
    reviewed = serializers.BooleanField()
    targets = Target(many=True, allow_empty=False, max_length=100)


class Answer(serializers.Serializer):
    question_index = serializers.IntegerField(min_value=0, max_value=19)
    choice_index = serializers.IntegerField(min_value=0, max_value=3)


def teacher_only(user):
    if user.role != 'teacher':
        raise PermissionDenied('Only teachers can manage homework.')


def result_data(result):
    total = len(result.assignment.homework.questions)
    return {'id': str(result.pk), 'student_id': str(result.student_id),
            'student_name': result.student.get_full_name() or result.student.username,
            'answers': result.answers, 'correct_count': result.correct_count, 'total': total,
            'score': round(result.correct_count / total * 100, 2) if result.completed_at and total else None,
            'completed_at': result.completed_at, 'late': bool(result.completed_at and result.completed_at > result.assignment.due_date)}


class HomeworkViewSet(viewsets.GenericViewSet):
    permission_classes = [IsAuthenticated]
    throttle_scope = None

    def get_queryset(self):
        teacher_only(self.request.user)
        return Homework.objects.filter(teacher=self.request.user).order_by('-created_at')

    def list(self, request):
        return Response(HomeworkFields(self.get_queryset(), many=True).data)

    def create(self, request):
        teacher_only(request.user)
        fields = HomeworkFields(data=request.data)
        fields.is_valid(raise_exception=True)
        fields.save(teacher=request.user)
        return Response(fields.data, status=201)

    @transaction.atomic
    def partial_update(self, request, pk=None):
        homework = get_object_or_404(self.get_queryset().select_for_update(), pk=pk)
        if homework.assignments.exists():
            raise ValidationError('Assigned questions are preserved. Copy this homework to make a different quiz.')
        fields = HomeworkFields(homework, data=request.data, partial=True)
        fields.is_valid(raise_exception=True)
        fields.save(approved_at=None)
        return Response(fields.data)

    @action(detail=False, methods=['post'], throttle_classes=[ScopedRateThrottle], throttle_scope='ai_generation')
    def generate(self, request):
        teacher_only(request.user)
        classroom = get_object_or_404(Class, pk=serializers.UUIDField().run_validation(request.data.get('class_id')), teacher=request.user)
        skill = get_object_or_404(Skill, pk=serializers.UUIDField().run_validation(request.data.get('skill_id')), grade_level=classroom.grade_level)
        focus = serializers.CharField(max_length=2000, allow_blank=True).run_validation(request.data.get('focus', ''))
        count = serializers.IntegerField(min_value=1, max_value=10).run_validation(request.data.get('question_count', 5))
        from rag_engine.homework import generate_homework
        from rag_engine.utils import NoCurriculumContextError
        try:
            draft = generate_homework(skill, focus=focus, count=count)
            fields = HomeworkFields(data={**draft, 'grade_level': classroom.grade_level})
            fields.is_valid(raise_exception=True)
            if len(fields.validated_data['questions']) != count:
                raise ValueError('Wrong question count')
        except NoCurriculumContextError:
            return Response({'detail': 'No matching curriculum material was found. Choose another topic or write the questions manually.'}, status=422)
        except Exception:
            return Response({'detail': 'AI could not produce a valid homework draft. Retry or write the questions manually.'}, status=503)
        fields.save(teacher=request.user, ai_generated=True, generation_metadata=getattr(draft, 'metadata', {}))
        return Response(fields.data, status=201)

    @action(detail=True, methods=['post'])
    @transaction.atomic
    def assign(self, request, pk=None):
        homework = get_object_or_404(self.get_queryset().select_for_update(), pk=pk)
        fields = Publish(data=request.data)
        fields.is_valid(raise_exception=True)
        if not fields.validated_data['reviewed']:
            raise ValidationError('Review the questions and answer key before assigning.')
        targets = fields.validated_data['targets']
        ids = [target['class_id'] for target in targets]
        if len(set(ids)) != len(ids):
            raise ValidationError('Select each section once.')
        classes = list(Class.objects.select_for_update().filter(pk__in=ids, teacher=request.user).order_by('pk'))
        if len(classes) != len(ids):
            raise PermissionDenied('Select only your own sections.')
        if any(c.grade_level != homework.grade_level for c in classes):
            raise ValidationError('All sections must match the homework grade level.')
        homework.approved_at = homework.approved_at or timezone.now()
        homework.save(update_fields=['approved_at'])
        for target in targets:
            HomeworkAssignment.objects.get_or_create(homework=homework, classroom_id=target['class_id'], defaults={'due_date': target['due_date']})
        return Response({'detail': 'Assigned. Existing assignments kept their settings.'})


class HomeworkAssignmentViewSet(viewsets.GenericViewSet):
    permission_classes = [IsAuthenticated]

    def get_queryset(self):
        query = HomeworkAssignment.objects.select_related('homework', 'classroom')
        user = self.request.user
        if user.role == 'teacher':
            return query.filter(homework__teacher=user, classroom__teacher=user)
        if user.role == 'student':
            return query.filter(classroom__enrollments__student=user, homework__approved_at__isnull=False)
        return query.none()

    def _data(self, row, detail=False):
        data = {'id': str(row.pk), 'homework_id': str(row.homework_id), 'title': row.homework.title,
                'instructions': row.homework.instructions, 'class_id': str(row.classroom_id), 'class_name': row.classroom.name,
                'due_date': row.due_date, 'is_active': row.is_active, 'grade_level': row.homework.grade_level,
                'question_count': len(row.homework.questions)}
        if self.request.user.role == 'teacher':
            data['completed'] = row.results.filter(completed_at__isnull=False).count()
            data['total'] = row.classroom.enrollments.count()
            if detail:
                data['results'] = [result_data(r) for r in row.results.select_related('student', 'assignment__homework')]
                started = {r['student_id'] for r in data['results']}
                data['not_started'] = [{'id': str(e.student_id), 'name': e.student.get_full_name() or e.student.username}
                    for e in row.classroom.enrollments.select_related('student') if str(e.student_id) not in started]
                data['questions'] = row.homework.questions
        else:
            own = row.results.filter(student=self.request.user).select_related('student', 'assignment__homework').first()
            data['result'] = result_data(own) if own else None
            if detail:
                data['questions'] = [{'prompt': q['prompt'], 'choices': q['choices']} for q in row.homework.questions]
        return data

    def list(self, request):
        query = self.get_queryset().order_by('-assigned_at')
        if request.query_params.get('class_id'):
            query = query.filter(classroom_id=serializers.UUIDField().run_validation(request.query_params['class_id']))
        return Response([self._data(row) for row in query])

    def retrieve(self, request, pk=None):
        return Response(self._data(self.get_object(), detail=True))

    @transaction.atomic
    def partial_update(self, request, pk=None):
        teacher_only(request.user)
        row = get_object_or_404(self.get_queryset().select_for_update(), pk=pk)
        if not request.data or set(request.data) - {'due_date', 'is_active'}:
            raise ValidationError('Edit the deadline or close/reopen homework.')
        if 'due_date' in request.data:
            row.due_date = serializers.DateTimeField().run_validation(request.data['due_date'])
        if 'is_active' in request.data:
            row.is_active = serializers.BooleanField().run_validation(request.data['is_active'])
        row.save(update_fields=['due_date', 'is_active'])
        return Response(self._data(row))

    @action(detail=True, methods=['post'])
    @transaction.atomic
    def answer(self, request, pk=None):
        if request.user.role != 'student':
            raise PermissionDenied('Only enrolled students can answer homework.')
        row = get_object_or_404(self.get_queryset().select_for_update(), pk=pk)
        fields = Answer(data=request.data)
        fields.is_valid(raise_exception=True)
        index = fields.validated_data['question_index']
        choice = fields.validated_data['choice_index']
        result = HomeworkResult.objects.select_for_update().filter(assignment=row, student=request.user).first()
        # A retry after a lost response must return the saved answer, not count it twice.
        if result and index < len(result.answers):
            if result.answers[index]['choice_index'] != choice:
                raise ValidationError('This answer is already recorded and cannot be changed.')
            return Response(self._data(row, detail=True))
        if not row.is_active:
            raise ValidationError('This homework is closed.')
        if index != (len(result.answers) if result else 0) or index >= len(row.homework.questions):
            raise ValidationError('Answer the current question in order.')
        result = result or HomeworkResult(assignment=row, student=request.user)
        question = row.homework.questions[index]
        correct = choice == question['correct_index']
        result.answers = [*result.answers, {'question_index': index, 'choice_index': choice, 'correct': correct,
            'correct_index': question['correct_index'], 'explanation': question.get('explanation', '')}]
        result.correct_count += int(correct)
        if len(result.answers) == len(row.homework.questions):
            result.completed_at = timezone.now()
        result.save()
        return Response(self._data(row, detail=True))
