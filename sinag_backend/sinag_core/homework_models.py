"""Auto-graded homework quizzes, independent of quest/BKT evidence and XP."""
import uuid
from django.conf import settings
from django.db import models


class Homework(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    teacher = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.PROTECT, related_name='homework_quizzes')
    grade_level = models.PositiveSmallIntegerField()
    title = models.CharField(max_length=160)
    instructions = models.TextField(blank=True)
    questions = models.JSONField(default=list)
    ai_generated = models.BooleanField(default=False)
    generation_metadata = models.JSONField(default=dict, blank=True)
    approved_at = models.DateTimeField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)


class HomeworkAssignment(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    homework = models.ForeignKey(Homework, on_delete=models.PROTECT, related_name='assignments')
    classroom = models.ForeignKey('sinag_core.Class', on_delete=models.PROTECT, related_name='homework_quizzes')
    due_date = models.DateTimeField()
    is_active = models.BooleanField(default=True)
    assigned_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        constraints = [models.UniqueConstraint(fields=['homework', 'classroom'], name='unique_homework_quiz_class')]


class HomeworkResult(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    assignment = models.ForeignKey(HomeworkAssignment, on_delete=models.PROTECT, related_name='results')
    student = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.PROTECT, related_name='homework_results')
    answers = models.JSONField(default=list)
    correct_count = models.PositiveSmallIntegerField(default=0)
    started_at = models.DateTimeField(auto_now_add=True)
    completed_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        constraints = [models.UniqueConstraint(fields=['assignment', 'student'], name='unique_homework_quiz_result')]
