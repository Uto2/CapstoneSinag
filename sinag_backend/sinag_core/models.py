import re
import uuid
from django.core.exceptions import ValidationError
from django.core.validators import RegexValidator, MinValueValidator, MaxValueValidator
from django.db import models
from django.contrib.auth.models import AbstractUser
from django.utils import timezone
from datetime import timedelta

# ==============================================================================
# GROUP 1: IDENTITY & AUTHENTICATION
# ==============================================================================

class School(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False, db_column='School_ID')
    name = models.CharField(max_length=150, db_column='School_Name')
    school_code = models.CharField(max_length=10, unique=True, db_column='School_Code')
    region = models.CharField(max_length=100, db_column='School_Region')
    division = models.CharField(max_length=150, blank=True, default='')
    created_at = models.DateTimeField(auto_now_add=True, db_column='School_CreatedAt')

    def __str__(self):
        return f"{self.name} ({self.school_code})"

    class Meta:
        db_table = 'SCHOOLS'
        ordering = ['name']


class SinagUser(AbstractUser):
    ROLE_STUDENT = 'student'
    ROLE_TEACHER = 'teacher'
    ROLE_ADMIN = 'admin'
    ROLE_CHOICES = [
        (ROLE_STUDENT, 'Student'),
        (ROLE_TEACHER, 'Teacher'),
        (ROLE_ADMIN, 'Admin'),
    ]
    STATUS_PENDING = 'pending'
    STATUS_ACTIVE = 'active'
    STATUS_INACTIVE = 'inactive'
    STATUS_ARCHIVED = 'archived'
    STATUS_CHOICES = [
        (STATUS_PENDING, 'Pending first login'),
        (STATUS_ACTIVE, 'Active'),
        (STATUS_INACTIVE, 'Inactive'),
        (STATUS_ARCHIVED, 'Archived'),
    ]

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False, db_column='User_ID')
    role = models.CharField(max_length=20, choices=ROLE_CHOICES, default=ROLE_STUDENT, db_column='User_Role')
    school = models.ForeignKey(School, on_delete=models.SET_NULL, null=True, blank=True, related_name='users', db_column='User_SchoId')
    
    student_id_number = models.CharField(max_length=50, blank=True, null=True, db_column='User_StudentId')
    teacher_id_number = models.CharField(max_length=6, blank=True, null=True, unique=True, db_column='User_TeacherId')
    account_created_by = models.ForeignKey('self', on_delete=models.SET_NULL, null=True, blank=True, related_name='created_accounts', db_column='User_CreatedBy')
    is_first_login = models.BooleanField(default=True, db_column='User_IsFirstLogin')
    account_status = models.CharField(max_length=20, choices=STATUS_CHOICES, default=STATUS_PENDING, db_column='User_Status')

    current_xp = models.IntegerField(default=0, db_column='User_CurrentXp')
    lifetime_xp = models.PositiveIntegerField(default=0)
    lifetime_xp_is_estimate = models.BooleanField(default=False)
    level = models.PositiveIntegerField(default=1, db_column='User_Level')
    unlimited_xp = models.BooleanField(default=False, db_column='User_UnlimitedXp')
    avatar_id = models.PositiveSmallIntegerField(default=0, db_column='User_AvatarId')
    profile_bio = models.CharField(max_length=160, blank=True, default='', db_column='User_ProfileBio')
    profile_banner = models.CharField(max_length=20, default='midnight', db_column='User_ProfileBanner')
    login_streak = models.IntegerField(default=0, db_column='User_Streak')
    last_login_date = models.DateField(null=True, blank=True, db_column='User_LastLoginDate')

    assigned_grade_levels = models.JSONField(default=list, blank=True, db_column='User_AssignedGrades')

    class Meta:
        db_table = 'USERS'

    def __str__(self):
        return f"{self.username} ({self.get_role_display()})"


class UserSession(models.Model):
    school = models.ForeignKey(School, null=True, blank=True, on_delete=models.SET_NULL, related_name='login_events')
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False, db_column='Session_ID')
    user = models.ForeignKey(SinagUser, on_delete=models.CASCADE, related_name='sessions', db_column='Session_UserId')
    login_time = models.DateTimeField(auto_now_add=True, db_column='Session_LoginTime')
    logout_time = models.DateTimeField(null=True, blank=True, db_column='Session_LogoutTime')
    device_type = models.CharField(max_length=50, null=True, blank=True, db_column='Session_DeviceType')

    class Meta:
        db_table = 'SESSIONS'

    def __str__(self):
        return f"{self.user.username} - {self.login_time}"


class RememberedDevice(models.Model):
    user = models.ForeignKey(SinagUser, on_delete=models.CASCADE, related_name='remembered_devices')
    token_hash = models.CharField(max_length=64, unique=True)
    password_hash = models.CharField(max_length=128)
    created_at = models.DateTimeField(auto_now_add=True)


class PasswordResetOTP(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    user = models.ForeignKey(SinagUser, on_delete=models.CASCADE, related_name='otp_requests')
    # Store a one-way hash, never the six-digit code itself.
    otp_code = models.CharField(max_length=128)
    created_at = models.DateTimeField(auto_now_add=True)
    expires_at = models.DateTimeField()
    is_used = models.BooleanField(default=False)
    failed_attempts = models.PositiveSmallIntegerField(default=0)

    def is_valid(self):
        return not self.is_used and timezone.now() < self.expires_at

    def __str__(self):
        return f"OTP for {self.user.username} (Used: {self.is_used})"


# ==============================================================================
# GROUP 2: CLASSROOM MANAGEMENT
# ==============================================================================

class Class(models.Model):
    adaptive_engine_enabled = models.BooleanField(default=True)
    struggle_alerts_enabled = models.BooleanField(default=True)
    calculator_enabled = models.BooleanField(default=True)
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False, db_column='Class_ID')
    teacher = models.ForeignKey(SinagUser, on_delete=models.CASCADE, related_name='classes_taught', limit_choices_to={'role': 'teacher'}, db_column='Class_UserId')
    name = models.CharField(max_length=100, db_column='Class_Name')
    invite_code = models.CharField(max_length=10, unique=True, db_column='Class_InviteCode')
    grade_level = models.IntegerField(db_column='Class_GradeLevel')

    term1_locked = models.BooleanField(default=False, db_column='Class_Term1_Locked')
    term2_locked = models.BooleanField(default=True, db_column='Class_Term2_Locked')
    term3_locked = models.BooleanField(default=True, db_column='Class_Term3_Locked')
    mastery_evidence_policy = models.CharField(max_length=40, default='independent-first-v2',
        choices=[('independent-first-v2', 'Legacy independent answers'), ('reviewed-first-v3', 'Reviewed independent assessment')])

    class Meta:
        db_table = 'CLASSES'

    def __str__(self):
        return f"{self.name} (Grade {self.grade_level})"


class Enrollment(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False, db_column='Enrollment_ID')
    enrolled_class = models.ForeignKey(Class, on_delete=models.CASCADE, related_name='enrollments', db_column='Enrollment_ClasId')
    student = models.ForeignKey(SinagUser, on_delete=models.CASCADE, related_name='enrollments', limit_choices_to={'role': 'student'}, db_column='Enrollment_UserId')
    enrolled_at = models.DateTimeField(auto_now_add=True, db_column='Enrollment_CreatedAt')

    def save(self, *args, **kwargs):
        from django.db import transaction
        with transaction.atomic():
            Class.objects.select_for_update().get(pk=self.enrolled_class_id)
            return super().save(*args, **kwargs)

    class Meta:
        db_table = 'ENROLLMENTS'
        unique_together = ('enrolled_class', 'student')
        constraints = [models.UniqueConstraint(fields=['student'], name='one_class_per_student')]

    def __str__(self):
        return f"{self.student.username} in {self.enrolled_class.name}"





class Skill(models.Model):
    domain = models.CharField(max_length=80, blank=True)
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False, db_column='Skill_ID')
    name = models.CharField(max_length=100, db_column='Skill_Name')
    parent_skill = models.ForeignKey('self', on_delete=models.SET_NULL, null=True, blank=True, related_name='sub_skills', db_column='Skill_SkilId')
    deped_code = models.CharField(max_length=50, null=True, blank=True, db_column='Skill_DepedCode')
    term_number = models.IntegerField(db_column='Skill_TermNumber')
    grade_level = models.IntegerField(db_column='Skill_GradeLevel')
    school = models.ForeignKey(
        School,
        on_delete=models.CASCADE,
        null=True,
        blank=True,
        related_name='custom_skills',
        db_column='Skill_SchoolId',
    )

    class Meta:
        db_table = 'SKILLS'

    def __str__(self):
        return self.name


class SchoolSkillOverride(models.Model):
    """Per-school customization (rename, remap, or hide/delete) of a shared DepEd Skill."""
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    school = models.ForeignKey(School, on_delete=models.CASCADE, related_name='skill_overrides')
    skill = models.ForeignKey(Skill, on_delete=models.CASCADE, related_name='school_overrides')
    name = models.CharField(max_length=100, null=True, blank=True)
    deped_code = models.CharField(max_length=50, null=True, blank=True)
    domain = models.CharField(max_length=80, null=True, blank=True)
    term_number = models.IntegerField(null=True, blank=True)
    grade_level = models.IntegerField(null=True, blank=True)
    is_hidden = models.BooleanField(default=False)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = 'SCHOOL_SKILL_OVERRIDES'
        constraints = [
            models.UniqueConstraint(fields=['school', 'skill'], name='uniq_school_skill_override'),
        ]
        indexes = [
            models.Index(fields=['school', 'is_hidden'], name='sso_school_hidden_idx'),
        ]

    def __str__(self):
        return f"{self.school_id}:{self.skill_id} ({'hidden' if self.is_hidden else 'override'})"


# ==============================================================================
# GROUP 4: LEARNING CONTENT (MODULES & QUESTS)
# ==============================================================================

class LessonModule(models.Model):
    """A teacher-created learning unit inside an admin-defined DepEd Skill/Topic."""
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False, db_column='Module_ID')
    class_ref = models.ForeignKey(Class, on_delete=models.CASCADE, related_name='modules', db_column='Module_ClassId')
    skill = models.ForeignKey(Skill, on_delete=models.CASCADE, related_name='modules', db_column='Module_SkillId')
    title = models.CharField(max_length=200, db_column='Module_Title')
    description = models.TextField(blank=True, db_column='Module_Desc')
    order = models.IntegerField(default=0, db_column='Module_Order')
    is_published = models.BooleanField(default=False, db_column='Module_IsPub')
    unlock_at = models.DateTimeField(null=True, blank=True, db_column='Module_UnlockAt')
    prerequisite = models.ForeignKey('self', on_delete=models.SET_NULL, null=True, blank=True, related_name='dependent_modules', db_column='Module_PrereqId')
    created_at = models.DateTimeField(auto_now_add=True, db_column='Module_Created')

    class Meta:
        db_table = 'LESSON_MODULES'
        ordering = ['order', 'created_at']

    def __str__(self):
        return f"{self.title} ({self.class_ref.name})"


class LessonItem(models.Model):
    """An individual piece of content inside a LessonModule."""
    TYPE_CHOICES = [
        ('note', 'Lecture Note'),
        ('ai_lesson', 'AI-Generated Lesson'),
        ('activity', 'Activity/Quiz'),
        ('resource', 'Resource/Link'),
        ('poll', 'Formative Poll'),
    ]
    STATUS_CHOICES = [
        ('draft', 'Draft'),
        ('pending_review', 'Pending Teacher Review'),
        ('published', 'Published'),
        ('rejected', 'Rejected'),
    ]
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False, db_column='Item_ID')
    module = models.ForeignKey(LessonModule, on_delete=models.CASCADE, related_name='items', db_column='Item_ModuleId')
    type = models.CharField(max_length=20, choices=TYPE_CHOICES, db_column='Item_Type')
    status = models.CharField(max_length=20, choices=STATUS_CHOICES, default='draft', db_column='Item_Status')
    title = models.CharField(max_length=200, db_column='Item_Title')
    content = models.JSONField(default=dict, blank=True, db_column='Item_Content')
    ai_generated = models.BooleanField(default=False, db_column='Item_AIGen')
    generation_metadata = models.JSONField(default=dict, blank=True)
    reviewed_by = models.ForeignKey('SinagUser', on_delete=models.SET_NULL, null=True, blank=True, related_name='reviewed_items', db_column='Item_ReviewerId')
    reviewed_at = models.DateTimeField(null=True, blank=True, db_column='Item_ReviewDate')
    quest = models.ForeignKey('QuestLine', on_delete=models.SET_NULL, null=True, blank=True, related_name='lesson_items', db_column='Item_QuestId')
    resource_url = models.URLField(blank=True, db_column='Item_Url')
    from .document_storage import private_document_storage, document_path
    document = models.FileField(storage=private_document_storage, upload_to=document_path, blank=True)
    order = models.IntegerField(default=0, db_column='Item_Order')
    created_at = models.DateTimeField(auto_now_add=True, db_column='Item_Created')

    class Meta:
        db_table = 'LESSON_ITEMS'
        ordering = ['order', 'created_at']

    def __str__(self):
        return f"{self.title} ({self.get_type_display()})"


class LessonItemProgress(models.Model):
    """Tracks whether a student has completed a specific LessonItem."""
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False, db_column='ItemProg_ID')
    student = models.ForeignKey(SinagUser, on_delete=models.CASCADE, related_name='item_progress', db_column='ItemProg_UserId')
    item = models.ForeignKey(LessonItem, on_delete=models.CASCADE, related_name='student_progress', db_column='ItemProg_ItemId')
    completed_at = models.DateTimeField(auto_now_add=True, db_column='ItemProg_CompletedAt')
    poll_choice = models.CharField(max_length=200, blank=True, null=True, db_column='ItemProg_PollChoice')

    class Meta:
        db_table = 'LESSON_ITEM_PROGRESS'
        unique_together = ('student', 'item')

    def __str__(self):
        return f"{self.student.username} completed {self.item.title}"


class LessonReadingProgress(models.Model):
    """Tracks PDF reading position and reading status separately from quiz completion."""
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    student = models.ForeignKey(SinagUser, on_delete=models.CASCADE, related_name='reading_progress')
    package_id = models.CharField(max_length=120, db_index=True)
    module = models.ForeignKey(LessonModule, on_delete=models.SET_NULL, null=True, blank=True, related_name='reading_progress')
    last_page = models.PositiveIntegerField(default=1)
    max_page_reached = models.PositiveIntegerField(default=1)
    total_pages = models.PositiveIntegerField(default=0)
    is_read = models.BooleanField(default=False)
    read_completed_at = models.DateTimeField(null=True, blank=True)
    last_opened_at = models.DateTimeField(auto_now=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = 'LESSON_READING_PROGRESS'
        constraints = [
            models.UniqueConstraint(fields=['student', 'package_id'], name='unique_student_package_reading'),
        ]

    def __str__(self):
        return f"{self.student.username} reading {self.package_id} (p.{self.last_page})"


class QuestLine(models.Model):
    def save(self, *args, **kwargs):
        if self._state.adding:
            return super().save(*args, **kwargs)
        from django.db import transaction
        from api.core_releases import lock_quests
        with transaction.atomic():
            lock_quests([self.pk])
            old=type(self).objects.filter(pk=self.pk).first()
            if old and old.content_origin=='core_pool' and Problem.objects.filter(quest=old,pk__in=released_problem_ids()).exists():
                if any(getattr(old,f.attname)!=getattr(self,f.attname) for f in self._meta.concrete_fields):
                    raise ModelValidationError('Shipped Core Pool quests are immutable. Create a new quest.')
            return super().save(*args, **kwargs)

    def delete(self, *args, **kwargs):
        from django.db import transaction
        from api.core_releases import lock_quests
        with transaction.atomic():
            lock_quests([self.pk])
            ids = released_problem_ids()
            if ids and Problem.objects.filter(quest_id=self.pk, pk__in=ids).exists():
                raise ModelValidationError('Released Core Pool content is immutable; create replacement rows.')
            with _released_delete_already_guarded():
                return super().delete(*args, **kwargs)

    content_origin = models.CharField(
        max_length=16,
        default="teacher",
        choices=[
            ("teacher", "Teacher"),
            ("teacher_quiz", "Teacher quiz"),
            ("core_pool", "Core pool"),
            ("remediation", "Remediation"),
            ("question_bank", "Question bank"),
        ],
    )
    quiz_status = models.CharField(
        max_length=16,
        default='published',
        db_default='published',
        choices=[
            ('draft', 'Draft'),
            ('published', 'Published'),
            ('archived', 'Archived'),
        ],
    )
    passing_score_percent = models.PositiveSmallIntegerField(
        default=70,
        db_default=70,
        validators=[MinValueValidator(1), MaxValueValidator(100)],
    )
    version_number = models.PositiveSmallIntegerField(default=1, db_default=1)
    supersedes = models.ForeignKey(
        'self',
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name='revisions',
    )
    source_mode = models.CharField(
        max_length=16,
        default='manual',
        db_default='manual',
        choices=[('manual', 'Manual'), ('ai', 'AI Draft')],
    )
    delivery_mode = models.CharField(max_length=10, default='fixed', choices=[('fixed', 'Fixed'), ('adaptive', 'Adaptive')])
    adaptive_config = models.JSONField(default=dict, blank=True)
    is_shared = models.BooleanField(default=True)
    created_by = models.ForeignKey(SinagUser, on_delete=models.SET_NULL, null=True, blank=True, related_name='created_quests')
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False, db_column='Quest_ID')
    skill = models.ForeignKey(Skill, on_delete=models.CASCADE, related_name='quests', db_column='Quest_SkilId')
    name = models.CharField(max_length=100, db_column='Quest_Name')
    
    assigned_class = models.ForeignKey(Class, on_delete=models.SET_NULL, related_name='quests', null=True, blank=True, db_column='Quest_ClassId')
    due_date = models.DateTimeField(null=True, blank=True, db_column='Quest_DueDate')
    xp_multiplier = models.FloatField(default=1.0, db_column='Quest_XpMultiplier')

    class Meta:
        db_table = 'QUEST_LINES'

    def __str__(self):
        return self.name


class QuestProgress(models.Model):
    """Tracks a student's progress and submission status for a specific Quest/Homework."""
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False, db_column='Prog_ID')
    student = models.ForeignKey(SinagUser, on_delete=models.CASCADE, related_name='quest_progress', db_column='Prog_Student')
    quest = models.ForeignKey(QuestLine, on_delete=models.CASCADE, related_name='progress', db_column='Prog_Quest')
    class_ref = models.ForeignKey(Class, on_delete=models.CASCADE, related_name='quest_progress', db_column='Prog_Class')
    status = models.CharField(max_length=20, choices=[
        ('pending', 'Pending'),
        ('completed', 'Completed'),
        ('overdue', 'Overdue')
    ], default='pending', db_column='Prog_Status')
    completed_at = models.DateTimeField(null=True, blank=True, db_column='Prog_CompletedAt')

    class Meta:
        db_table = 'QUEST_PROGRESS'
        unique_together = ('student', 'quest', 'class_ref')

    def __str__(self):
        return f"{self.student.username} - {self.quest.name} ({self.status})"


class QuestAssignment(models.Model):
    """Reusable content assigned independently to each class."""
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    quest = models.ForeignKey(QuestLine, on_delete=models.CASCADE, related_name='assignments')
    target_student = models.ForeignKey(SinagUser, on_delete=models.CASCADE, null=True, blank=True, related_name='targeted_assignments')
    class_ref = models.ForeignKey(Class, on_delete=models.CASCADE, related_name='quest_assignments')
    due_date = models.DateTimeField(null=True, blank=True)
    is_active = models.BooleanField(default=True)
    mode = models.CharField(max_length=20, choices=[('assessment', 'Assessment'), ('practice', 'Practice')], default='assessment')
    time_limit_seconds = models.PositiveIntegerField(default=900)
    assigned_at = models.DateTimeField(auto_now_add=True)
    withdrawn_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        constraints = [
            models.UniqueConstraint(fields=['quest', 'class_ref'], condition=models.Q(target_student__isnull=True), name='unique_class_quest_assignment'),
            models.UniqueConstraint(fields=['quest', 'class_ref', 'target_student'], condition=models.Q(target_student__isnull=False), name='unique_student_quest_assignment'),
        ]


class RewardLedger(models.Model):
    """Immutable application ledger; opening entries are not reconstructed earnings."""
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    user = models.ForeignKey(SinagUser, on_delete=models.CASCADE, related_name='reward_entries')
    source_key = models.CharField(max_length=160)
    kind = models.CharField(max_length=32)
    balance_delta = models.IntegerField()
    earned_delta = models.PositiveIntegerField(default=0)
    balance_after = models.IntegerField()
    created_at = models.DateTimeField(auto_now_add=True)
    metadata = models.JSONField(default=dict)

    class Meta:
        constraints = [models.UniqueConstraint(fields=['user', 'source_key'], name='unique_user_reward_source')]


class ClassSkillPrerequisite(models.Model):
    """Teacher-owned skill dependencies; changes affect only this class."""
    class_ref = models.ForeignKey(Class, on_delete=models.CASCADE, related_name='skill_prerequisites')
    skill = models.ForeignKey(Skill, on_delete=models.CASCADE, related_name='+')
    required_skill = models.ForeignKey(Skill, on_delete=models.PROTECT, related_name='+')

    class Meta:
        constraints = [models.UniqueConstraint(fields=['class_ref', 'skill', 'required_skill'], name='unique_class_skill_prerequisite'),
            models.CheckConstraint(condition=~models.Q(skill=models.F('required_skill')), name='no_self_skill_prerequisite')]


class LearningAccessOverride(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    module = models.ForeignKey(LessonModule, on_delete=models.CASCADE, null=True, blank=True, related_name='access_overrides')
    assignment = models.ForeignKey(QuestAssignment, on_delete=models.CASCADE, null=True, blank=True, related_name='access_overrides')
    student = models.ForeignKey(SinagUser, on_delete=models.CASCADE, related_name='learning_overrides')
    granted_by = models.ForeignKey(SinagUser, on_delete=models.PROTECT, related_name='granted_learning_overrides')
    reason = models.CharField(max_length=500)
    gates = models.JSONField(default=list)
    expires_at = models.DateTimeField()
    revoked_at = models.DateTimeField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    placement_attempt = models.ForeignKey('QuestAttempt', on_delete=models.PROTECT, null=True, blank=True,
        related_name='placement_grants')
    placement_evidence = models.JSONField(default=dict, blank=True)

    class Meta:
        constraints = [models.CheckConstraint(condition=(models.Q(module__isnull=False, assignment__isnull=True) | models.Q(module__isnull=True, assignment__isnull=False)), name='override_one_learning_target')]


class QuestAttempt(models.Model):
    origin = models.CharField(max_length=16, default="online_started", choices=[("online_started","Online"),("offline_started","Offline")])
    client_started_at = models.DateTimeField(null=True, blank=True)
    core_pool_release = models.ForeignKey("ContentPackRelease", null=True, blank=True, on_delete=models.PROTECT)
    served_step_ids = models.JSONField(default=list, blank=True)
    adaptive_state = models.JSONField(default=dict, blank=True)
    terminal_reason = models.CharField(max_length=24, blank=True, default='')
    """Authorized assessment/practice run with a frozen grading context."""
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    student = models.ForeignKey(SinagUser, on_delete=models.CASCADE, related_name='quest_attempts')
    quest = models.ForeignKey(QuestLine, on_delete=models.CASCADE, related_name='attempts')
    class_ref = models.ForeignKey(Class, on_delete=models.CASCADE)
    item = models.ForeignKey(LessonItem, on_delete=models.CASCADE, null=True, blank=True)
    step_ids = models.JSONField(default=list)
    started_at = models.DateTimeField(auto_now_add=True)
    expires_at = models.DateTimeField(null=True, blank=True)
    completed_at = models.DateTimeField(null=True, blank=True)
    assignment = models.ForeignKey(QuestAssignment, on_delete=models.PROTECT, null=True, blank=True, related_name='attempts')
    content_version = models.CharField(max_length=64, blank=True)
    content_snapshot = models.JSONField(default=list)
    state = models.CharField(max_length=24, default='in_progress', choices=[('in_progress', 'In progress'), ('submitted', 'Submitted'), ('awaiting_validation', 'Awaiting validation'), ('finalized', 'Finalized'), ('cancelled', 'Cancelled')])
    mode = models.CharField(max_length=20, default='assessment')
    submitted_at = models.DateTimeField(null=True, blank=True)
    evidence_policy_version = models.CharField(max_length=40, default='independent-first-v2')

    class Meta:
        constraints = [
            models.UniqueConstraint(
                fields=['student', 'assignment'],
                condition=models.Q(assignment__isnull=False, state='finalized'),
                name='unique_finalized_student_assignment_attempt',
            ),
            models.UniqueConstraint(
                fields=['student', 'item'],
                condition=models.Q(item__isnull=False, mode='assessment', state='finalized'),
                name='unique_finalized_student_item_assessment',
            ),
        ]


class StudentTopicUnlock(models.Model):
    """Persisted topic unlock so earned unlocks are never revoked."""
    REASON_CHOICES = [
        ('initial', 'Initial'),
        ('quizzes_completed', 'Quizzes completed'),
        ('teacher_skipped', 'Teacher skipped'),
        ('override', 'Override'),
    ]
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    student = models.ForeignKey(SinagUser, on_delete=models.CASCADE, related_name='topic_unlocks')
    class_ref = models.ForeignKey(Class, on_delete=models.CASCADE, related_name='student_topic_unlocks')
    skill = models.ForeignKey(Skill, on_delete=models.CASCADE, related_name='student_unlocks')
    unlocked_at = models.DateTimeField(auto_now_add=True)
    unlock_reason = models.CharField(max_length=24, choices=REASON_CHOICES, default='quizzes_completed')

    class Meta:
        db_table = 'STUDENT_TOPIC_UNLOCKS'
        constraints = [
            models.UniqueConstraint(fields=['student', 'class_ref', 'skill'], name='unique_student_class_skill_unlock'),
        ]
        indexes = [
            models.Index(fields=['student', 'class_ref'], name='stu_unlock_cls_idx'),
        ]

    def __str__(self):
        return f"{self.student.username} unlocked {self.skill.name} ({self.unlock_reason})"


class ClassTopicSetting(models.Model):
    """Per-class topic progression settings (e.g. skip empty topic in progression)."""
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    class_ref = models.ForeignKey(Class, on_delete=models.CASCADE, related_name='topic_settings')
    skill = models.ForeignKey(Skill, on_delete=models.CASCADE, related_name='class_topic_settings')
    skip_in_progression = models.BooleanField(default=False)
    updated_by = models.ForeignKey(SinagUser, on_delete=models.SET_NULL, null=True, blank=True, related_name='updated_topic_settings')
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = 'CLASS_TOPIC_SETTINGS'
        constraints = [
            models.UniqueConstraint(fields=['class_ref', 'skill'], name='unique_class_topic_setting'),
        ]

    def __str__(self):
        return f"{self.class_ref.name} - {self.skill.name} (skip={self.skip_in_progression})"


class ModuleCompletion(models.Model):
    """Durable, once-per-student/module completion reward claim."""
    student = models.ForeignKey(SinagUser, on_delete=models.CASCADE)
    module = models.ForeignKey(LessonModule, on_delete=models.CASCADE)
    xp_awarded = models.PositiveIntegerField(default=0)
    completed_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        constraints = [models.UniqueConstraint(fields=['student', 'module'], name='unique_student_module_reward')]


class ReleasedContentQuerySet(models.QuerySet):
    def update(self, **kwargs):
        from django.db import transaction
        from api.core_releases import lock_content_queryset
        with transaction.atomic():
            lock_content_queryset(self)
            return self._guarded_update(**kwargs)

    def _guarded_update(self, **kwargs):
        if self.model.__name__ == 'Problem' and set(kwargs) <= {'revoked_at','revoked_reason'}:
            return super().update(**kwargs)
        ids = released_problem_ids()
        target=kwargs.get('problem_id',kwargs.get('problem'))
        if target is not None and str(getattr(target,'pk',target)) in ids:
            raise ModelValidationError('Cannot move steps into a released problem.')
        lookup = 'problem_id__in' if self.model.__name__ == 'ScaffoldedStep' else 'pk__in'
        if ids and self.filter(**{lookup: ids}).exists():
            raise ModelValidationError('Released Core Pool content is immutable.')
        return super().update(**kwargs)

    def delete(self):
        from django.db import transaction
        from api.core_releases import lock_content_queryset
        with transaction.atomic():
            lock_content_queryset(self)
            ids = released_problem_ids()
            if ids:
                lookup = 'problem_id__in' if self.model.__name__ == 'ScaffoldedStep' else 'pk__in'
                if self.filter(**{lookup: ids}).exists():
                    raise ModelValidationError('Released Core Pool content is immutable; create replacement rows.')
            with _released_delete_already_guarded():
                return super().delete()

    def bulk_create(self, objs, **kwargs):
        from django.db import transaction
        from api.core_releases import lock_instances
        objs = list(objs)
        with transaction.atomic():
            lock_instances(objs)
            return self._guarded_bulk_create(objs, **kwargs)

    def _guarded_bulk_create(self, objs, **kwargs):
        objs = list(objs)
        if kwargs.get('update_conflicts'):
            raise ModelValidationError('Bulk upserts are not permitted for graded content.')
        if self.model.__name__ == 'ScaffoldedStep':
            ids = released_problem_ids()
            if any(str(obj.problem_id) in ids for obj in objs):
                raise ModelValidationError('Cannot add steps to released Core Pool problems.')
        return super().bulk_create(objs, **kwargs)


class Problem(models.Model):
    def save(self, *args, **kwargs):
        from api.core_releases import save_content
        return save_content(self, lambda: super(Problem, self).save(*args, **kwargs))

    objects = ReleasedContentQuerySet.as_manager()
    revoked_at = models.DateTimeField(null=True, blank=True)
    revoked_reason = models.CharField(max_length=200, blank=True, default="")
    visual_widget_config = models.JSONField(default=dict, blank=True)
    widget_schema_version = models.PositiveSmallIntegerField(default=0)
    difficulty_tier = models.CharField(max_length=8, default='medium', choices=[('easy', 'Easy'), ('medium', 'Medium'), ('hard', 'Hard')])
    family_id = models.CharField(max_length=64, blank=True, default='', db_index=True)
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False, db_column='Problem_ID')
    quest = models.ForeignKey(QuestLine, on_delete=models.CASCADE, related_name='problems', db_column='Problem_QuesId')
    text = models.TextField(db_column='Problem_Text')
    explanation = models.TextField(blank=True, default='', db_default='')
    is_generated = models.BooleanField(default=False, help_text="True if generated by AI, False if human-authored", db_column='Problem_IsGenerated')
    
    # Diagram Enhancements
    diagram_type = models.CharField(
        max_length=20,
        choices=[('none', 'None'), ('svg', 'SVG Vector'), ('image_url', 'Image URL')],
        default='none',
        db_column='Problem_DiagramType'
    )
    diagram_data = models.TextField(
        blank=True, 
        null=True, 
        help_text="Raw SVG XML string or CDN Image URL",
        db_column='Problem_DiagramData'
    )
    diagram_alt_text = models.CharField(
        max_length=255, 
        blank=True, 
        help_text="Accessible screen-reader description",
        db_column='Problem_DiagramAlt'
    )

    class Meta:
        db_table = 'PROBLEMS'
        indexes = [models.Index(fields=['quest', 'difficulty_tier'], name='problem_quest_tier_idx')]
        constraints = [models.CheckConstraint(condition=models.Q(difficulty_tier__in=['easy', 'medium', 'hard']), name='problem_valid_tier')]

    def __str__(self):
        return f"Problem: {self.text[:30]}..."


class ScaffoldedStep(models.Model):
    def save(self, *args, **kwargs):
        from api.core_releases import save_content
        return save_content(self, lambda: super(ScaffoldedStep, self).save(*args, **kwargs))

    objects = ReleasedContentQuerySet.as_manager()
    micro_skill = models.ForeignKey('MicroSkill', on_delete=models.PROTECT, null=True, blank=True)
    presentation = models.CharField(max_length=10, default='direct', choices=[('direct', 'Direct'), ('scaffold', 'Scaffold')])
    answer_spec = models.JSONField(default=dict, blank=True)
    assessment_metadata = models.JSONField(default=dict, blank=True)
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False, db_column='Step_ID')
    problem = models.ForeignKey(Problem, on_delete=models.CASCADE, related_name='steps', db_column='Step_ProblemId')
    skill = models.ForeignKey(Skill, on_delete=models.CASCADE, related_name='steps', db_column='Step_SkilId')
    
    step_order = models.IntegerField(db_column='Step_Order')
    expected_regex = models.CharField(max_length=255, db_column='Step_Expected')
    xp_reward = models.IntegerField(default=10, db_column='Step_XpReward')

    # Scaffolding Pedagogy Enhancements
    instruction = models.TextField(
        default='', 
        help_text="Prompt shown to student for this specific step",
        db_column='Step_Instruction'
    )
    step_type = models.CharField(
        max_length=25,
        choices=[
            ('text_input', 'Text / Numeric Input'),
            ('multiple_choice', 'Multiple Choice Chips'),
            ('equation_input', 'Math Equation'),
            ('widget', 'Visual math input')
        ],
        default='text_input',
        db_column='Step_Type'
    )
    options = models.JSONField(
        blank=True, 
        null=True, 
        help_text="Array of choices for multiple_choice steps: ['Supplementary', 'Complementary']",
        db_column='Step_Options'
    )
    expected_display = models.CharField(
        max_length=255, 
        blank=True, 
        help_text="Human-readable answer shown upon review or worked example",
        db_column='Step_ExpectedDisplay'
    )

    class Meta:
        db_table = 'SCAFFOLDED_STEPS'
        ordering = ['step_order']

    def __str__(self):
        return f"Step {self.step_order} for {self.problem.id}"


class Hint(models.Model):
    generation_metadata = models.JSONField(default=dict, blank=True)
    student = models.ForeignKey(SinagUser, on_delete=models.SET_NULL, null=True, blank=True)
    attempt = models.ForeignKey(QuestAttempt, on_delete=models.SET_NULL, null=True, blank=True, related_name='requested_hints')
    event_id = models.UUIDField(null=True, blank=True, unique=True)
    created_at = models.DateTimeField(auto_now_add=True, null=True)
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False, db_column='Hint_ID')
    step = models.ForeignKey(ScaffoldedStep, on_delete=models.CASCADE, related_name='hints', db_column='Hint_ScafId')
    hint_text = models.TextField(db_column='Hint_Text')  # TextField to support long AI-generated hints
    hint_order = models.IntegerField(db_column='Hint_Order')
    xp_cost = models.IntegerField(default=2, db_column='Hint_XpCost')

    class Meta:
        db_table = 'HINTS'
        ordering = ['hint_order']

    def __str__(self):
        return f"Hint {self.hint_order} for Step {self.step.id}"


# ==============================================================================
# GROUP 5: BKT ENGINE (TRACKING & INTERACTIONS)
# ==============================================================================

class UserMastery(models.Model):
    current_tier = models.CharField(max_length=8, default='easy', choices=[('easy', 'Easy'), ('medium', 'Medium'), ('hard', 'Hard')])
    model_version = models.CharField(max_length=40, blank=True, default='')
    mastered_at = models.DateTimeField(null=True, blank=True)
    fast_tracked_at = models.DateTimeField(null=True, blank=True)
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False, db_column='Mastery_ID')
    user = models.ForeignKey(SinagUser, on_delete=models.CASCADE, related_name='masteries', db_column='Mastery_UserId')
    skill = models.ForeignKey(Skill, on_delete=models.CASCADE, related_name='student_masteries', db_column='Mastery_SkilId')
    
    p_l = models.FloatField(default=0.3, db_column='Mastery_PL')  # Prior Knowledge P(L0)
    p_t = models.FloatField(default=0.1, db_column='Mastery_PT')  # Learn Rate P(T)
    p_s = models.FloatField(default=0.2, db_column='Mastery_PS')  # Slip Rate P(S)
    p_g = models.FloatField(default=0.2, db_column='Mastery_PG')  # Guess Rate P(G)
    
    consecutive_failures = models.IntegerField(default=0, db_column='Mastery_ConsecutiveFailures')
    
    is_mastered = models.BooleanField(default=False, db_column='Mastery_IsMastered')
    last_updated = models.DateTimeField(auto_now=True, db_column='Mastery_LastUpdated')

    class Meta:
        db_table = 'USER_MASTERY'
        unique_together = ('user', 'skill')

    def __str__(self):
        return f"{self.user.username} - {self.skill.name}: {self.p_l*100:.1f}%"


class Interaction(models.Model):
    difficulty_tier = models.CharField(max_length=8, blank=True, default='')
    micro_skill = models.ForeignKey('MicroSkill', on_delete=models.SET_NULL, null=True, blank=True)
    answer_payload = models.JSONField(default=dict, blank=True)
    scaffold_depth = models.PositiveSmallIntegerField(default=0)
    client_provisional = models.JSONField(default=dict, blank=True)
    evidence_audit = models.JSONField(default=dict, blank=True)
    mastery_eligible = models.BooleanField(null=True, blank=True)
    evidence_exclusion_reason = models.CharField(max_length=40, blank=True)
    normalized_answer = models.CharField(max_length=8192, blank=True)
    event_id = models.UUIDField(null=True, blank=True, unique=True)
    occurred_at = models.DateTimeField(null=True, blank=True)
    payload_hash = models.CharField(max_length=64, blank=True)
    response_payload = models.JSONField(default=dict)
    submission_index = models.PositiveIntegerField(null=True, blank=True)
    mastery_before = models.FloatField(null=True, blank=True)
    mastery_after = models.FloatField(null=True, blank=True)
    mastery_parameters = models.JSONField(default=dict)
    evidence_policy_version = models.CharField(max_length=40, blank=True)
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False, db_column='Interaction_ID')
    user = models.ForeignKey(SinagUser, on_delete=models.CASCADE, related_name='interactions', db_column='Interaction_UserId')
    step = models.ForeignKey(ScaffoldedStep, on_delete=models.CASCADE, related_name='interactions', db_column='Interaction_StepId')
    attempt = models.ForeignKey(QuestAttempt, on_delete=models.SET_NULL, null=True, blank=True, related_name='interactions')
    xp_awarded = models.PositiveIntegerField(null=True, blank=True)
    
    is_correct = models.BooleanField(db_column='Interaction_IsCorrect')
    used_hint = models.BooleanField(default=False, db_column='Interaction_UsedHint')
    
    timestamp = models.DateTimeField(auto_now_add=True, db_column='Interaction_Timestamp')
    last_synced = models.DateTimeField(null=True, blank=True, db_column='Interaction_LastSynced')

    class Meta:
        db_table = 'INTERACTIONS'
        indexes = [
            models.Index(fields=['user', 'step'], name='idx_interaction_user_step'),
        ]

    def __str__(self):
        status = "Correct" if self.is_correct else "Incorrect"
        return f"{self.user.username} - Step {self.step.id} - {status}"


# ==============================================================================
# GROUP 6: AI LESSON VERIFICATION (NEW TIERED SYSTEM)
# ==============================================================================

class LessonTemplate(models.Model):
    generation_metadata = models.JSONField(default=dict, blank=True)
    remediation = models.ForeignKey('RemediationPlan', on_delete=models.CASCADE, null=True, blank=True, related_name='templates')
    purpose = models.CharField(max_length=20, blank=True, choices=[('practice', 'Practice'), ('followup', 'Follow-up assessment')])
    target_class = models.ForeignKey(Class, on_delete=models.SET_NULL, null=True, blank=True)
    published_quest = models.OneToOneField(QuestLine, on_delete=models.SET_NULL, null=True, blank=True)
    created_by = models.ForeignKey(SinagUser, on_delete=models.SET_NULL, null=True, blank=True, related_name='created_lesson_templates')
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False, db_column='Template_ID')
    skill = models.ForeignKey(Skill, on_delete=models.CASCADE, related_name='lesson_templates', db_column='Template_SkilId')
    
    content_payload = models.JSONField(db_column='Template_Payload')
    
    TIER_CHOICES = [
        ('high_confidence', 'High Confidence - Auto Approved'),
        ('medium_confidence', 'Medium Confidence - Batch Review'),
        ('low_confidence', 'Low Confidence - Urgent Review'),
    ]
    tier = models.CharField(max_length=20, choices=TIER_CHOICES, db_column='Template_Tier')
    
    approved_by = models.ForeignKey(SinagUser, on_delete=models.SET_NULL, null=True, blank=True, related_name='approved_lessons', db_column='Template_ApprovedBy')
    approved_at = models.DateTimeField(null=True, blank=True, db_column='Template_ApprovedAt')
    created_at = models.DateTimeField(auto_now_add=True, db_column='Template_CreatedAt')

    class Meta:
        db_table = 'LESSON_TEMPLATES'
        # Rejected revisions remain in history. Active draft creation locks the plan.


class RemediationPlan(models.Model):
    micro_skill = models.ForeignKey('MicroSkill', on_delete=models.PROTECT, null=True, blank=True)
    origin = models.CharField(max_length=24, default='assessment_review', choices=[('assessment_review', 'Assessment review'), ('struggle_event', 'Struggle event'), ('quiz_failure', 'Quiz failure')])
    """A recorded gap, teacher-approved practice and the first follow-up run."""
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    source_attempt = models.ForeignKey(QuestAttempt, on_delete=models.CASCADE, related_name='remediations')
    skill = models.ForeignKey(Skill, on_delete=models.PROTECT)
    explanation = models.TextField(blank=True)
    generation_metadata = models.JSONField(default=dict, blank=True)
    practice_assignment = models.OneToOneField(QuestAssignment, on_delete=models.SET_NULL, null=True, blank=True, related_name='practice_remediation')
    followup_assignment = models.OneToOneField(QuestAssignment, on_delete=models.SET_NULL, null=True, blank=True, related_name='followup_remediation')
    practice_attempt = models.OneToOneField(QuestAttempt, on_delete=models.SET_NULL, null=True, blank=True, related_name='remediation_practice')
    followup_attempt = models.OneToOneField(QuestAttempt, on_delete=models.SET_NULL, null=True, blank=True, related_name='remediation_followup')
    released_by = models.ForeignKey(SinagUser, on_delete=models.SET_NULL, null=True, blank=True)
    released_at = models.DateTimeField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        constraints = [models.UniqueConstraint(fields=['source_attempt', 'skill'], condition=models.Q(micro_skill__isnull=True), name='unique_attempt_skill_remediation'),
            models.UniqueConstraint(fields=['source_attempt','micro_skill'],condition=models.Q(micro_skill__isnull=False),name='unique_attempt_micro_remediation')]


class LessonReviewQueue(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False, db_column='Queue_ID')
    template = models.ForeignKey(LessonTemplate, on_delete=models.CASCADE, related_name='queue_items', db_column='Queue_TempId')
    skill = models.ForeignKey(Skill, on_delete=models.CASCADE, db_column='Queue_SkilId')
    tier = models.CharField(max_length=20, choices=LessonTemplate.TIER_CHOICES, db_column='Queue_Tier')
    
    STATUS_CHOICES = [
        ('pending', 'Pending'),
        ('in_review', 'In review'),
        ('approved', 'Approved'),
        ('rejected', 'Rejected'),
        ('needs_edit', 'Needs Edit'),
    ]
    status = models.CharField(max_length=20, choices=STATUS_CHOICES, default='pending', db_column='Queue_Status')
    
    created_at = models.DateTimeField(auto_now_add=True, db_column='Queue_CreatedAt')
    escalates_at = models.DateTimeField(null=True, blank=True, help_text="For urgent items, deadline before admin alert.", db_column='Queue_EscalatesAt')
    
    reviewed_by = models.ForeignKey(SinagUser, on_delete=models.SET_NULL, null=True, blank=True, db_column='Queue_ReviewedBy')

    class Meta:
        db_table = 'LESSON_REVIEW_QUEUE'


class QuestionBankItem(models.Model):
    """Individual teacher-reviewed problem stored in a shared topic Question Bank."""
    TIER_CHOICES = [('easy', 'Easy'), ('medium', 'Medium'), ('hard', 'Hard')]
    USAGE_CHOICES = [('bank', 'Adaptive Bank'), ('baseline', 'Common Baseline'), ('remedial', 'Remedial')]
    STATUS_CHOICES = [
        ('pending', 'Pending'),
        ('approved', 'Approved'),
        ('rejected', 'Rejected'),
        ('archived', 'Archived'),
    ]

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    skill = models.ForeignKey(Skill, on_delete=models.CASCADE, related_name='bank_items')
    micro_skill = models.ForeignKey('MicroSkill', on_delete=models.PROTECT, null=True, blank=True, related_name='bank_items')
    class_ref = models.ForeignKey(Class, on_delete=models.CASCADE, null=True, blank=True, related_name='bank_items')
    created_by = models.ForeignKey(SinagUser, on_delete=models.SET_NULL, null=True, blank=True, related_name='created_bank_items')
    reviewed_by = models.ForeignKey(SinagUser, on_delete=models.SET_NULL, null=True, blank=True, related_name='reviewed_bank_items')
    reviewed_at = models.DateTimeField(null=True, blank=True)
    difficulty_tier = models.CharField(max_length=8, choices=TIER_CHOICES, default='medium')
    usage_mode = models.CharField(max_length=16, choices=USAGE_CHOICES, default='bank')
    review_status = models.CharField(max_length=16, choices=STATUS_CHOICES, default='pending')
    family_id = models.CharField(max_length=64, blank=True, default='', db_index=True)
    content_payload = models.JSONField(default=dict)
    generation_metadata = models.JSONField(default=dict, blank=True)
    published_problem = models.OneToOneField(Problem, on_delete=models.SET_NULL, null=True, blank=True, related_name='bank_item')
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = 'QUESTION_BANK_ITEMS'
        indexes = [
            models.Index(fields=['class_ref', 'skill', 'review_status', 'difficulty_tier'], name='qbank_cls_skl_st_tier_idx'),
            models.Index(fields=['skill', 'review_status', 'difficulty_tier'], name='qbank_skl_st_tier_idx'),
        ]
        constraints = [
            models.CheckConstraint(condition=models.Q(difficulty_tier__in=['easy', 'medium', 'hard']), name='qbank_valid_tier'),
            models.CheckConstraint(condition=models.Q(review_status__in=['pending', 'approved', 'rejected', 'archived']), name='qbank_valid_status'),
        ]

    def __str__(self):
        return f"BankItem({self.skill.name}, {self.difficulty_tier}, {self.review_status})"


class BankShortageRequest(models.Model):
    """Deduplicated teacher alert when students exhaust unseen items in a topic Question Bank."""
    TIER_CHOICES = [('easy', 'Easy'), ('medium', 'Medium'), ('hard', 'Hard'), ('any', 'Any')]
    STATUS_CHOICES = [('open', 'Open'), ('resolved', 'Resolved')]

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    class_ref = models.ForeignKey(Class, on_delete=models.CASCADE, related_name='bank_shortages')
    skill = models.ForeignKey(Skill, on_delete=models.CASCADE, related_name='bank_shortages')
    difficulty_tier = models.CharField(max_length=8, choices=TIER_CHOICES, default='any')
    status = models.CharField(max_length=16, choices=STATUS_CHOICES, default='open')
    waiting_student_ids = models.JSONField(default=list, blank=True)
    requested_count = models.PositiveSmallIntegerField(default=3)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)
    resolved_at = models.DateTimeField(null=True, blank=True)
    resolved_by = models.ForeignKey(SinagUser, on_delete=models.SET_NULL, null=True, blank=True, related_name='resolved_bank_shortages')

    class Meta:
        db_table = 'BANK_SHORTAGE_REQUESTS'
        indexes = [
            models.Index(fields=['class_ref', 'status', '-updated_at'], name='shortage_cls_status_idx'),
        ]
        constraints = [
            models.UniqueConstraint(
                fields=['class_ref', 'skill', 'difficulty_tier'],
                condition=models.Q(status='open'),
                name='unique_open_bank_shortage',
            ),
        ]

    def __str__(self):
        return f"Shortage({self.class_ref.name}, {self.skill.name}, {self.difficulty_tier}, {self.status})"


# ==============================================================================
# GROUP 7: GAMIFICATION & REWARD SHOP
# ==============================================================================

class Achievement(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False, db_column='Achievement_ID')
    badge_name = models.CharField(max_length=100, db_column='Achievement_BadgeName')
    description = models.TextField(db_column='Achievement_Desc')
    icon_asset = models.CharField(max_length=255, db_column='Achievement_Icon')
    xp_bonus = models.IntegerField(default=50, db_column='Achievement_XpBonus')

    class Meta:
        db_table = 'ACHIEVEMENTS'

    def __str__(self):
        return self.badge_name


class UserAchievement(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False, db_column='UserAchievement_ID')
    user = models.ForeignKey(SinagUser, on_delete=models.CASCADE, related_name='achievements', db_column='UserAchievement_UserId')
    achievement = models.ForeignKey(Achievement, on_delete=models.CASCADE, db_column='UserAchievement_AchiId')
    awarded_at = models.DateTimeField(auto_now_add=True, db_column='UserAchievement_AwardedAt')

    class Meta:
        db_table = 'USER_ACHIEVEMENTS'
        unique_together = ('user', 'achievement')

    def __str__(self):
        return f"{self.user.username} unlocked {self.achievement.badge_name}"


class ShopItem(models.Model):
    ITEM_TYPES = [
        ('avatar', 'Avatar Cosmetic'),
        ('theme', 'App Theme'),
        ('title', 'Profile Title'),
    ]
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False, db_column='ShopItem_ID')
    name = models.CharField(max_length=100, db_column='ShopItem_Name')
    item_type = models.CharField(max_length=20, choices=ITEM_TYPES, db_column='ShopItem_Type')
    xp_cost = models.IntegerField(db_column='ShopItem_XpCost')
    asset_key = models.CharField(max_length=100, help_text="Identifier for the frontend to render", db_column='ShopItem_Asset')

    class Meta:
        db_table = 'SHOP_ITEMS'

    def __str__(self):
        return f"{self.name} ({self.xp_cost} XP)"


class UserInventory(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False, db_column='Inventory_ID')
    user = models.ForeignKey(SinagUser, on_delete=models.CASCADE, related_name='inventory', db_column='Inventory_UserId')
    item = models.ForeignKey(ShopItem, on_delete=models.CASCADE, db_column='Inventory_ItemId')
    purchased_at = models.DateTimeField(auto_now_add=True, db_column='Inventory_PurchasedAt')
    is_equipped = models.BooleanField(default=False, db_column='Inventory_IsEquipped')

    class Meta:
        db_table = 'USER_INVENTORIES'
        unique_together = ('user', 'item')

    def __str__(self):
        return f"{self.user.username} owns {self.item.name}"


# ==============================================================================
# GROUP 7: RAG KNOWLEDGE BASE
# ==============================================================================

class CurriculumDocument(models.Model):
    domain = models.CharField(max_length=80, blank=True)
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False, db_column='CurrDoc_ID')
    grade_level = models.CharField(max_length=50, db_column='CurrDoc_GradeLevel')
    source_filename = models.CharField(max_length=255, db_column='CurrDoc_Filename')
    chunk_index = models.IntegerField(db_column='CurrDoc_ChunkIndex')
    content = models.TextField(db_column='CurrDoc_Content')
    uploaded_at = models.DateTimeField(auto_now_add=True, db_column='CurrDoc_UploadedAt')

    class Meta:
        db_table = 'CURRICULUM_DOCUMENTS'
        ordering = ['grade_level', 'source_filename', 'chunk_index']
        indexes = [models.Index(fields=['grade_level'], name='idx_currdoc_grade')]

    def __str__(self):
        return f"{self.source_filename} chunk {self.chunk_index} (Grade {self.grade_level})"


class DocumentEmbedding(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False, db_column='Embed_ID')
    document = models.OneToOneField(CurriculumDocument, on_delete=models.CASCADE, related_name='embedding', db_column='Embed_DocId')
    embedding_vector = models.JSONField(default=list, db_column='Embed_Vector')
    model_version = models.CharField(max_length=100, default='gemini-embedding-2', db_column='Embed_ModelVersion')
    created_at = models.DateTimeField(auto_now_add=True, db_column='Embed_CreatedAt')

    class Meta:
        db_table = 'DOCUMENT_EMBEDDINGS'

    def __str__(self):
        return f"Embedding for {self.document.source_filename} chunk {self.document.chunk_index}"


# ==============================================================================
# GROUP 8: SYSTEM TELEMETRY
# ==============================================================================

class TelemetryLog(models.Model):
    school = models.ForeignKey(School, null=True, blank=True, on_delete=models.SET_NULL, related_name='ai_telemetry')
    model_name = models.CharField(max_length=100, blank=True)
    input_tokens = models.PositiveIntegerField(null=True, blank=True)
    output_tokens = models.PositiveIntegerField(null=True, blank=True)
    estimated_cost_usd = models.DecimalField(max_digits=18, decimal_places=8, null=True, blank=True)
    pricing_version = models.CharField(max_length=100, blank=True)
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False, db_column='Tele_ID')
    endpoint_name = models.CharField(max_length=255, db_column='Tele_Endpoint')
    latency_ms = models.IntegerField(db_column='Tele_LatencyMs')
    token_count = models.IntegerField(default=0, db_column='Tele_TokenCount')
    timestamp = models.DateTimeField(auto_now_add=True, db_column='Tele_Timestamp')
    is_success = models.BooleanField(default=True, db_column='Tele_IsSuccess')
    error_message = models.TextField(blank=True, null=True, db_column='Tele_ErrorMsg')

    class Meta:
        db_table = 'TELEMETRY_LOGS'
        indexes = [
            models.Index(fields=['timestamp'], name='idx_tele_timestamp'),
        ]

    def __str__(self):
        return f"{self.endpoint_name} - {self.latency_ms}ms ({self.token_count} tokens)"


class SchoolApplication(models.Model):
    id = models.CharField(max_length=64, primary_key=True, default=uuid.uuid4)
    school_name = models.CharField(max_length=150)
    school_code = models.CharField(max_length=10)
    region = models.CharField(max_length=100)
    division = models.CharField(max_length=150, blank=True)
    contact_first_name = models.CharField(max_length=150, blank=True)
    contact_last_name = models.CharField(max_length=150, blank=True)
    contact_name = models.CharField(max_length=301, blank=True)
    contact_role = models.CharField(max_length=80)
    email = models.EmailField(unique=True)
    location_requires_review = models.BooleanField(default=False)
    status = models.CharField(max_length=24, default='pending_review')
    created_at = models.DateTimeField(default=timezone.now)
    legacy_data = models.JSONField(default=dict, blank=True)


class AdminInvitation(models.Model):
    application = models.ForeignKey(SchoolApplication, null=True, blank=True, on_delete=models.PROTECT)
    approved_details = models.JSONField(default=dict, blank=True)
    school = models.ForeignKey(School, on_delete=models.CASCADE, null=True, blank=True)
    school_name = models.CharField(max_length=150)
    email = models.EmailField()
    token_hash = models.CharField(max_length=64, unique=True)
    expires_at = models.DateTimeField()
    used_at = models.DateTimeField(null=True, blank=True)
    created_by = models.ForeignKey(SinagUser, on_delete=models.PROTECT)
    created_at = models.DateTimeField(auto_now_add=True)


class SchoolSubscription(models.Model):
    TIER_STARTER = 'starter'
    TIER_STANDARD = 'standard'
    TIER_DIVISION = 'division'
    TIER_CHOICES = [
        (TIER_STARTER, 'Tier 1 · Starter Pilot'),
        (TIER_STANDARD, 'Tier 2 · Standard School'),
        (TIER_DIVISION, 'Tier 3 · Campus / Division'),
    ]

    STATUS_ACTIVE = 'active'
    STATUS_GRACE = 'grace'
    STATUS_EXPIRED = 'expired'
    STATUS_SUSPENDED = 'suspended'
    STATUS_CHOICES = [
        (STATUS_ACTIVE, 'Active'),
        (STATUS_GRACE, 'Grace Period'),
        (STATUS_EXPIRED, 'Expired (Read-Only)'),
        (STATUS_SUSPENDED, 'Suspended'),
    ]

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    school = models.OneToOneField(School, on_delete=models.CASCADE, related_name='subscription')
    plan_tier = models.CharField(max_length=24, choices=TIER_CHOICES, default=TIER_STARTER)
    status = models.CharField(max_length=24, choices=STATUS_CHOICES, default=STATUS_ACTIVE)
    max_students = models.PositiveIntegerField(default=150)
    monthly_ai_limit = models.PositiveIntegerField(default=150)
    max_classes = models.PositiveIntegerField(null=True, blank=True, default=10)
    billing_contact_name = models.CharField(max_length=150, blank=True, default='')
    billing_email = models.EmailField(blank=True, default='')
    billing_address = models.CharField(max_length=255, blank=True, default='')
    billing_tin = models.CharField(max_length=64, blank=True, default='')
    payment_method = models.CharField(max_length=40, default='pilot_waiver')
    started_at = models.DateTimeField(default=timezone.now)
    valid_until = models.DateTimeField()
    grace_days = models.PositiveSmallIntegerField(default=30)
    updated_by = models.ForeignKey(
        SinagUser, null=True, blank=True, on_delete=models.SET_NULL, related_name='updated_subscriptions'
    )
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = 'SCHOOL_SUBSCRIPTIONS'

    def __str__(self):
        return f"{self.school.name} — {self.get_plan_tier_display()} ({self.status})"


class BillingInvoice(models.Model):
    TX_ONBOARDING = 'onboarding'
    TX_UPGRADE = 'upgrade'
    TX_RENEWAL = 'renewal'
    TX_ADMIN_GRANT = 'admin_grant'
    TX_CHOICES = [
        (TX_ONBOARDING, 'Initial Onboarding'),
        (TX_UPGRADE, 'Plan Change / Upgrade'),
        (TX_RENEWAL, 'Annual Renewal'),
        (TX_ADMIN_GRANT, 'Platform Admin Allocation'),
    ]

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    invoice_number = models.CharField(max_length=40, unique=True)
    receipt_number = models.CharField(max_length=40, unique=True)
    school = models.ForeignKey(School, on_delete=models.CASCADE, related_name='billing_invoices')
    subscription = models.ForeignKey(SchoolSubscription, on_delete=models.CASCADE, related_name='invoices')
    initiated_by = models.ForeignKey(
        SinagUser, null=True, blank=True, on_delete=models.SET_NULL, related_name='billing_invoices'
    )
    transaction_type = models.CharField(max_length=24, choices=TX_CHOICES, default=TX_ONBOARDING)
    plan_tier = models.CharField(max_length=24)
    plan_name = models.CharField(max_length=80)
    billing_cycle_label = models.CharField(max_length=80, default='1 School Year (12 Months)')
    period_start = models.DateTimeField()
    period_end = models.DateTimeField()
    max_students = models.PositiveIntegerField()
    monthly_ai_limit = models.PositiveIntegerField()
    max_classes = models.PositiveIntegerField(null=True, blank=True)
    currency = models.CharField(max_length=8, default='PHP')
    subtotal_php = models.DecimalField(max_digits=12, decimal_places=2, default=0)
    discount_php = models.DecimalField(max_digits=12, decimal_places=2, default=0)
    total_php = models.DecimalField(max_digits=12, decimal_places=2, default=0)
    pricing_note = models.CharField(
        max_length=160, default='Pilot Evaluation Waiver (Commercial Pricing TBD)'
    )
    payment_method = models.CharField(max_length=40, default='pilot_waiver')
    payment_reference = models.CharField(max_length=80, blank=True, default='')
    status = models.CharField(max_length=24, default='paid')
    billing_contact_name = models.CharField(max_length=150, blank=True, default='')
    billing_email = models.EmailField(blank=True, default='')
    billing_address = models.CharField(max_length=255, blank=True, default='')
    billing_tin = models.CharField(max_length=64, blank=True, default='')
    email_sent = models.BooleanField(default=False)
    email_sent_at = models.DateTimeField(null=True, blank=True)
    issued_at = models.DateTimeField(default=timezone.now)

    class Meta:
        db_table = 'BILLING_INVOICES'
        ordering = ['-issued_at']
        indexes = [
            models.Index(fields=['school', '-issued_at'], name='idx_invoice_school_issued'),
        ]

    def __str__(self):
        return f"{self.invoice_number} — {self.school.name} ({self.plan_name})"


MICRO_SKILL_CODE_PATTERN = r'^g(7|8|9|10)_t[1-3]_[a-z0-9]+(_[a-z0-9]+)+$'


class MicroSkill(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    code = models.SlugField(max_length=96, unique=True, validators=[RegexValidator(MICRO_SKILL_CODE_PATTERN)])
    skill = models.ForeignKey(Skill, on_delete=models.PROTECT, related_name='micro_skills')
    name = models.CharField(max_length=160)
    description = models.TextField(blank=True)
    deped_code = models.CharField(max_length=50, null=True, blank=True)
    sort_order = models.PositiveSmallIntegerField(default=0)
    is_active = models.BooleanField(default=True)

    def clean(self):
        super().clean()
        match = re.fullmatch(MICRO_SKILL_CODE_PATTERN, self.code or '')
        if not match:
            raise ValidationError({'code': 'Use a grade/term-qualified micro-skill code.'})
        if self.skill_id:
            prefix = f'g{self.skill.grade_level}_t{self.skill.term_number}_'
            if not self.code.startswith(prefix):
                raise ValidationError({'code': 'Code grade and term must match the parent skill.'})

    class Meta:
        indexes = [models.Index(fields=['skill', 'sort_order'], name='micro_skill_sort_idx')]
        constraints = [models.CheckConstraint(condition=models.Q(code__regex=MICRO_SKILL_CODE_PATTERN), name='micro_skill_code_format')]


class UserMicroSkillMastery(models.Model):
    """Diagnostic evidence only; never a replacement for topic UserMastery."""
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    user = models.ForeignKey(SinagUser, on_delete=models.CASCADE)
    micro_skill = models.ForeignKey(MicroSkill, on_delete=models.PROTECT)
    p_l = models.FloatField(default=0.3)
    observations = models.PositiveIntegerField(default=0)
    consecutive_errors = models.PositiveSmallIntegerField(default=0)
    recent = models.JSONField(default=list, blank=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        constraints = [
            models.UniqueConstraint(fields=['user', 'micro_skill'], name='unique_user_micro_mastery'),
            models.CheckConstraint(condition=models.Q(p_l__gte=0, p_l__lte=1), name='micro_mastery_probability'),
        ]


class StruggleEvent(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    event_id = models.UUIDField(unique=True, null=True, blank=True)
    student = models.ForeignKey(SinagUser, on_delete=models.CASCADE, related_name='struggle_events')
    class_ref = models.ForeignKey(Class, on_delete=models.CASCADE)
    skill = models.ForeignKey(Skill, on_delete=models.PROTECT)
    micro_skill = models.ForeignKey(MicroSkill, on_delete=models.PROTECT)
    attempt = models.ForeignKey(QuestAttempt, on_delete=models.SET_NULL, null=True, blank=True)
    trigger = models.CharField(max_length=24, choices=[(x, x) for x in ['repeated_error', 'stagnation', 'scaffold_exhausted', 'struggle_handoff']])
    evidence = models.JSONField(default=dict)
    source = models.CharField(max_length=16, choices=[('server_detected', 'Server detected'), ('client_reported', 'Client reported')])
    status = models.CharField(max_length=16, default='open', choices=[(x,x) for x in ['open','seen','drafting','in_review','released','resolved','dismissed']])
    remediation_plan = models.OneToOneField(RemediationPlan, on_delete=models.SET_NULL, null=True, blank=True, related_name='origin_struggle')
    occurred_at = models.DateTimeField(default=timezone.now)
    created_at = models.DateTimeField(auto_now_add=True)
    resolved_at = models.DateTimeField(null=True, blank=True)
    resolved_by = models.ForeignKey(SinagUser, on_delete=models.SET_NULL, null=True, blank=True, related_name='resolved_struggles')

    class Meta:
        constraints = [models.UniqueConstraint(fields=['student', 'micro_skill'], condition=models.Q(status__in=['open','seen','drafting','in_review','released']), name='unique_active_student_struggle')]
        indexes = [models.Index(fields=['class_ref','status','-created_at'], name='struggle_class_status_idx')]


class TopicSession(models.Model):
    """A student's study session can span many approved question deliveries."""
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    student = models.ForeignKey(SinagUser, on_delete=models.CASCADE)
    class_ref = models.ForeignKey(Class, on_delete=models.CASCADE)
    skill = models.ForeignKey(Skill, on_delete=models.PROTECT)
    attempts = models.ManyToManyField(QuestAttempt, blank=True)
    started_at = models.DateTimeField(auto_now_add=True)
    ended_at = models.DateTimeField(null=True, blank=True)
    end_reason = models.CharField(max_length=24, blank=True)

    class Meta:
        constraints = [models.UniqueConstraint(fields=['student', 'class_ref', 'skill'],
            condition=models.Q(ended_at__isnull=True), name='unique_open_topic_session')]


class AIDraftJob(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    kind = models.CharField(max_length=32, choices=[('struggle_remediation','Struggle remediation'),('tiered_pool','Tiered pool'),('mastery_followup','Mastery follow-up'),('quiz_remediation','Quiz remediation')])
    source_attempt = models.ForeignKey(QuestAttempt, on_delete=models.CASCADE, null=True, blank=True, related_name='ai_draft_jobs')
    struggle_event = models.ForeignKey(StruggleEvent, on_delete=models.SET_NULL, null=True, blank=True)
    requested_by = models.ForeignKey(SinagUser, on_delete=models.SET_NULL, null=True, blank=True)
    payload = models.JSONField(default=dict)
    status = models.CharField(max_length=16, default='queued', choices=[(x,x) for x in ['queued','running','succeeded','failed','cancelled']])
    attempts = models.PositiveSmallIntegerField(default=0, validators=[MaxValueValidator(3)])
    run_after = models.DateTimeField(default=timezone.now)
    last_error = models.CharField(max_length=200, blank=True, default='')
    locked_until = models.DateTimeField(null=True, blank=True)

    class Meta:
        constraints = [models.CheckConstraint(condition=models.Q(attempts__lte=3), name='ai_job_attempts_limit'),
            models.UniqueConstraint(fields=['struggle_event','kind'], name='unique_struggle_draft_job'),
            models.UniqueConstraint(fields=['source_attempt','kind'], name='unique_attempt_draft_job')]


class ReleaseQuerySet(models.QuerySet):
    def update(self, **kwargs):
        raise ModelValidationError('Release changes must use the reviewed lifecycle service.')
    def bulk_create(self, objs, **kwargs):
        raise ModelValidationError('Releases must use the export and review lifecycle.')
    def delete(self):
        raise ModelValidationError('Release audit records cannot be deleted.')


class ContentPackRelease(models.Model):
    objects = ReleaseQuerySet.as_manager()
    def delete(self, *args, **kwargs):
        raise ModelValidationError('Release audit records cannot be deleted.')

    content_fingerprints = models.JSONField(default=dict)
    reviewed_by = models.ForeignKey(SinagUser, null=True, blank=True, on_delete=models.PROTECT, related_name='reviewed_core_releases')
    reviewed_at = models.DateTimeField(null=True, blank=True)
    patch = models.JSONField(default=dict, blank=True)

    def save(self, *args, **kwargs):
        from api.core_releases import save_release
        return save_release(self, lambda: super(ContentPackRelease, self).save(*args, **kwargs))

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    version = models.PositiveIntegerField(unique=True)
    channel = models.CharField(max_length=16, default='core_pool')
    manifest_sha256 = models.CharField(max_length=64)
    file_hashes = models.JSONField(default=dict)
    problem_ids = models.JSONField(default=list)
    status = models.CharField(max_length=12, default='building', choices=[(x,x) for x in ('building','active','deprecated','revoked')])
    min_app_version = models.CharField(max_length=20, default='1.0.0')
    kdf_params = models.JSONField(default=dict)
    built_by = models.ForeignKey(SinagUser, null=True, blank=True, on_delete=models.PROTECT)
    built_at = models.DateTimeField(auto_now_add=True)


from contextlib import contextmanager
import threading
from django.db.models.signals import pre_save, pre_delete
from django.dispatch import receiver
from django.core.exceptions import ValidationError as ModelValidationError

_RELEASED_DELETE_GUARD = threading.local()


@contextmanager
def _released_delete_already_guarded():
    depth = getattr(_RELEASED_DELETE_GUARD, 'depth', 0)
    _RELEASED_DELETE_GUARD.depth = depth + 1
    try:
        yield
    finally:
        _RELEASED_DELETE_GUARD.depth = depth


def released_problem_ids():
    return {str(pk) for ids in ContentPackRelease.objects.filter(status__in=['active','deprecated','revoked']).values_list('problem_ids', flat=True) for pk in ids}


@receiver(pre_save, sender=ScaffoldedStep)
@receiver(pre_save, sender=Problem)
@receiver(pre_delete, sender=ScaffoldedStep)
@receiver(pre_delete, sender=Problem)
def guard_released_content(sender, instance, signal, **kwargs):
    if kwargs.get('raw'): return
    if signal is pre_delete and getattr(_RELEASED_DELETE_GUARD, 'depth', 0) > 0:
        return
    if signal is pre_delete:
        from api.core_releases import lock_instance
        lock_instance(instance)
    problem_id = instance.problem_id if sender is ScaffoldedStep else instance.pk
    if str(problem_id) not in released_problem_ids(): return
    old = sender.objects.filter(pk=instance.pk).first()
    if signal is pre_delete or old is None:
        raise ModelValidationError('Released Core Pool content is immutable; create replacement rows.')
    allowed = {'revoked_at','revoked_reason'} if sender is Problem else set()
    for field in sender._meta.concrete_fields:
        if field.name not in allowed and getattr(old, field.attname) != getattr(instance, field.attname):
            raise ModelValidationError('Released Core Pool content is immutable; create replacement rows.')
