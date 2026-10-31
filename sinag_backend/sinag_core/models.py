import uuid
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

    class Meta:
        db_table = 'SKILLS'

    def __str__(self):
        return self.name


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



class QuestLine(models.Model):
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

    class Meta:
        constraints = [models.UniqueConstraint(fields=['quest', 'class_ref'], name='unique_class_quest_assignment')]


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


class ModuleCompletion(models.Model):
    """Durable, once-per-student/module completion reward claim."""
    student = models.ForeignKey(SinagUser, on_delete=models.CASCADE)
    module = models.ForeignKey(LessonModule, on_delete=models.CASCADE)
    xp_awarded = models.PositiveIntegerField(default=0)
    completed_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        constraints = [models.UniqueConstraint(fields=['student', 'module'], name='unique_student_module_reward')]


class Problem(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False, db_column='Problem_ID')
    quest = models.ForeignKey(QuestLine, on_delete=models.CASCADE, related_name='problems', db_column='Problem_QuesId')
    text = models.TextField(db_column='Problem_Text')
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

    def __str__(self):
        return f"Problem: {self.text[:30]}..."


class ScaffoldedStep(models.Model):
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
            ('equation_input', 'Math Equation')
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
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False, db_column='Mastery_ID')
    user = models.ForeignKey(SinagUser, on_delete=models.CASCADE, related_name='masteries', db_column='Mastery_UserId')
    skill = models.ForeignKey(Skill, on_delete=models.CASCADE, related_name='student_masteries', db_column='Mastery_SkilId')
    
    p_l = models.FloatField(default=0.3, db_column='Mastery_PL')  # Prior Knowledge P(L0)
    p_t = models.FloatField(default=0.1, db_column='Mastery_PT')  # Learn Rate P(T)
    p_s = models.FloatField(default=0.1, db_column='Mastery_PS')  # Slip Rate P(S)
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
    evidence_audit = models.JSONField(default=dict, blank=True)
    mastery_eligible = models.BooleanField(null=True, blank=True)
    evidence_exclusion_reason = models.CharField(max_length=40, blank=True)
    normalized_answer = models.CharField(max_length=128, blank=True)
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
        constraints = [models.UniqueConstraint(fields=['source_attempt', 'skill'], name='unique_attempt_skill_remediation')]


class LessonReviewQueue(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False, db_column='Queue_ID')
    template = models.ForeignKey(LessonTemplate, on_delete=models.CASCADE, related_name='queue_items', db_column='Queue_TempId')
    skill = models.ForeignKey(Skill, on_delete=models.CASCADE, db_column='Queue_SkilId')
    tier = models.CharField(max_length=20, choices=LessonTemplate.TIER_CHOICES, db_column='Queue_Tier')
    
    STATUS_CHOICES = [
        ('pending', 'Pending'),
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


class AdminInvitation(models.Model):
    school = models.ForeignKey(School, on_delete=models.CASCADE, null=True, blank=True)
    school_name = models.CharField(max_length=150)
    email = models.EmailField()
    token_hash = models.CharField(max_length=64, unique=True)
    expires_at = models.DateTimeField()
    used_at = models.DateTimeField(null=True, blank=True)
    created_by = models.ForeignKey(SinagUser, on_delete=models.PROTECT)
    created_at = models.DateTimeField(auto_now_add=True)
