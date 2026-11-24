from rest_framework_simplejwt.serializers import TokenObtainPairSerializer, TokenObtainSerializer
from rest_framework_simplejwt.tokens import AccessToken
from rest_framework.exceptions import AuthenticationFailed
from datetime import timedelta
from django.db import transaction
from django.utils import timezone

from .device_sessions import create_device_session

class SinagTokenObtainPairSerializer(TokenObtainPairSerializer):
    """
    Custom JWT Serializer for SINAG.
    Injects custom claims (role, school, name) into the token payload
    so the Expo/React frontend knows who logged in without extra API calls.
    """
    def validate(self, attrs):
        from .turnstile import verify_turnstile
        portal = isinstance(self, (AppAdminTokenSerializer, SchoolAdminTokenSerializer, UnifiedAdminTokenSerializer))
        challenge = self.initial_data.get('turnstile_token')
        if portal:
            verify_turnstile(challenge)
        identifier = attrs.get(self.username_field, '').strip()
        attrs[self.username_field] = identifier
        if identifier.isascii() and identifier.isdigit() and len(identifier) == 6:
            user = SinagUser.objects.filter(teacher_id_number=identifier, role='teacher').first()
            if user:
                attrs[self.username_field] = user.username
        if identifier.lower().startswith('edu-'):
            user = SinagUser.objects.filter(username__iexact=identifier, role='teacher').first()
            if user:
                attrs[self.username_field] = user.username
        if identifier.isascii() and identifier.isdigit() and len(identifier) == 12:
            user = SinagUser.objects.filter(student_id_number=identifier, role='student').first()
            if user:
                attrs[self.username_field] = user.username
        if identifier.lower().startswith('lrn-'):
            user = SinagUser.objects.filter(username__iexact=identifier, role='student').first()
            if user:
                attrs[self.username_field] = user.username
        if '@' in identifier:
            user = SinagUser.objects.filter(email__iexact=identifier).first()
            if user:
                attrs[self.username_field] = user.username
        data = TokenObtainSerializer.validate(self, attrs)
        self.validate_account_type(self.user)
        # Generic/mobile login must not bypass the admin challenge.
        if not portal and (self.user.is_superuser or self.user.role == 'admin'):
            verify_turnstile(challenge)
        
        if self.user.role == SinagUser.ROLE_STUDENT:
            today = timezone.localdate()
            with transaction.atomic():
                student = SinagUser.objects.select_for_update().get(pk=self.user.pk)
                if student.last_login_date != today:
                    student.login_streak = student.login_streak + 1 if student.last_login_date == today - timedelta(days=1) else 1
                    student.last_login_date = today
                    student.save(update_fields=['login_streak', 'last_login_date'])
                        
        data['access'] = str(self.get_access_token(self.user))
        data['refresh'] = create_device_session(self.user)
        from sinag_core.models import UserSession
        UserSession.objects.create(user=self.user, school=self.user.school, device_type='password_login')
        return data

    def validate_account_type(self, user):
        pass

    @classmethod
    def get_token(cls, user):
        token = super().get_token(user)
        return cls.add_claims(token, user)

    @classmethod
    def get_access_token(cls, user):
        return cls.add_claims(AccessToken.for_user(user), user)

    @classmethod
    def add_claims(cls, token, user):

        # Add custom claims
        token['role'] = user.role
        token['is_superuser'] = user.is_superuser
        token['first_name'] = user.first_name
        token['last_name'] = user.last_name
        token['username'] = user.username
        token['account_status'] = user.account_status
        
        if user.school:
            token['school_code'] = user.school.school_code
            token['school_name'] = user.school.name
        else:
            token['school_code'] = None
            token['school_name'] = None

        if user.role == 'student':
            token['has_class'] = Enrollment.objects.filter(student=user).exists()
            
        token['is_first_login'] = user.is_first_login

        return token


from rest_framework import serializers
from sinag_core.models import (
    SinagUser, School, Class, Enrollment,
    Achievement, UserAchievement, ShopItem, UserInventory,
    LessonTemplate, LessonReviewQueue,
    Skill, QuestLine, QuestProgress, Problem, ScaffoldedStep, Hint,
    LessonModule, LessonItem, LessonItemProgress
)

class LessonItemSerializer(serializers.ModelSerializer):
    quest_id = serializers.UUIDField(source='quest.id', read_only=True, allow_null=True)
    is_completed = serializers.SerializerMethodField()
    availability = serializers.SerializerMethodField()

    def validate(self, data):
        from verification_engine.publication import validated_lesson
        current = self.instance
        generated = bool((current and (current.ai_generated or current.type == 'ai_lesson')) or data.get('ai_generated') or data.get('type') == 'ai_lesson')
        if generated:
            if current and (data.get('ai_generated') is False or ('type' in data and data['type'] != current.type) or ('module' in data and data['module'].pk != current.module_id)):
                raise serializers.ValidationError('Generated lessons cannot bypass review by changing their identity.')
            if data.get('status') == 'published':
                raise serializers.ValidationError('Use the teacher approval action to publish generated lessons.')
            if current and current.status == 'published' and any(key in data for key in ['title', 'content']):
                raise serializers.ValidationError('Unpublish the lesson before editing its reviewed content.')
            if 'title' in data or 'content' in data:
                validated_lesson(data.get('title', current.title if current else ''), data.get('content', current.content if current else {}))
            if 'status' not in data and not current:
                data['status'] = 'pending_review'
        return data

    def get_availability(self, obj):
        request = self.context.get('request')
        if request and request.user.role == 'student':
            from .availability import item_status
            policy = self.context.get('item_availability_contexts', {}).get(obj.module.class_ref_id)
            return item_status(request.user, obj, policy)
        return None

    def to_representation(self, instance):
        data = super().to_representation(instance)
        request = self.context.get('request')
        if request and request.user.role == 'student':
            if instance.type == 'activity':
                data['content'] = {}
            elif isinstance(data.get('content'), dict):
                data['content'] = {
                    k: v for k, v in data['content'].items()
                    if k not in ('answer_key', 'answer_key_pages')
                }
            if isinstance(data.get('generation_metadata'), dict):
                data['generation_metadata'] = {
                    k: v for k, v in data['generation_metadata'].items()
                    if k not in ('answer_key', 'answer_key_pages')
                }
        return data

    has_document = serializers.SerializerMethodField()

    def get_has_document(self, obj):
        return bool(obj.document)

    class Meta:
        model = LessonItem
        fields = ['id', 'module', 'type', 'status', 'ai_generated', 'title', 'content', 'resource_url', 'has_document', 'quest_id', 'order', 'created_at', 'reviewed_at', 'is_completed', 'availability', 'generation_metadata']
        read_only_fields = ['generation_metadata', 'reviewed_at']

    def get_is_completed(self, obj):
        request = self.context.get('request')
        if request and request.user.is_authenticated and request.user.role == 'student':
            policy = self.context.get('item_availability_contexts', {}).get(obj.module.class_ref_id)
            if policy:
                policy.check_scope(request.user, obj.module.class_ref)
                return obj.pk in policy.completed
            return LessonItemProgress.objects.filter(student=request.user, item=obj).exists()
        return False

class LessonModuleSerializer(serializers.ModelSerializer):
    items = serializers.SerializerMethodField()
    availability = serializers.SerializerMethodField()

    def get_availability(self, obj):
        request = self.context.get('request')
        if request and request.user.role == 'student':
            from .availability import module_status
            return module_status(request.user, obj)
        return None
    
    class Meta:
        model = LessonModule
        fields = ['id', 'class_ref', 'skill', 'title', 'description', 'order', 'is_published', 'unlock_at', 'prerequisite', 'created_at', 'items', 'availability']
        
    def get_items(self, obj):
        request = self.context.get('request')
        if request and request.user.role == 'student':
            if not self.get_availability(obj)['available']:
                return []
            filtered_items = obj.items.filter(status='published').exclude(type='poll')
            from .availability import item_status
            filtered_items = [item for item in filtered_items if item_status(request.user, item)['available']]
            return LessonItemSerializer(filtered_items, many=True, context=self.context).data
        return LessonItemSerializer(obj.items.all(), many=True, context=self.context).data


class TeacherSerializer(serializers.ModelSerializer):
    class Meta:
        model = SinagUser
        fields = ['id', 'first_name', 'last_name']

class ProfileSerializer(serializers.ModelSerializer):
    school_code = serializers.CharField(source='school.school_code', read_only=True, allow_null=True)
    login_streak = serializers.SerializerMethodField()

    def get_login_streak(self, obj):
        if obj.last_login_date is None or obj.last_login_date < timezone.localdate() - timedelta(days=1):
            return 0
        return obj.login_streak

    def to_representation(self, instance):
        data = super().to_representation(instance)
        if data.get('profile_banner') in ('cats', 'snack'):
            data['profile_banner'] = 'midnight'
        return data

    class Meta:
        model = SinagUser
        fields = ['id', 'username', 'first_name', 'last_name', 'role', 'school_code', 'avatar_id', 'profile_bio', 'profile_banner', 'login_streak', 'current_xp', 'lifetime_xp', 'lifetime_xp_is_estimate', 'unlimited_xp', 'level']
        read_only_fields = ['id', 'role', 'school_code', 'login_streak', 'current_xp', 'lifetime_xp', 'lifetime_xp_is_estimate', 'unlimited_xp', 'level']

    def validate_username(self, value):
        value = value.strip()
        if not value:
            raise serializers.ValidationError('Username cannot be empty.')
        if SinagUser.objects.filter(username__iexact=value).exclude(pk=self.instance.pk).exists():
            raise serializers.ValidationError('This username is already in use.')
        return value

    def validate_avatar_id(self, value):
        if self.instance.role != SinagUser.ROLE_STUDENT:
            raise serializers.ValidationError('Only students can choose an avatar.')
        if not 0 <= value <= 12:
            raise serializers.ValidationError('Choose an available avatar.')
        return value

    def validate_profile_banner(self, value):
        if value in ('cats', 'snack'):
            raise serializers.ValidationError('This banner is no longer available.')
        if value == 'midnight':
            return value
        if not ShopItem.objects.filter(asset_key=f'profile-banner-{value}', item_type='theme').exists():
            raise serializers.ValidationError('Choose an available banner.')
        if self.instance.role != SinagUser.ROLE_STUDENT or not UserInventory.objects.filter(
            user=self.instance, item__asset_key=f'profile-banner-{value}'
        ).exists():
            raise serializers.ValidationError('Buy this banner in the Shop first.')
        return value

class RosterStudentSerializer(serializers.ModelSerializer):
    school_code = serializers.CharField(source='school.school_code', read_only=True, allow_null=True)

    class Meta:
        model = SinagUser
        fields = ['id', 'username', 'first_name', 'last_name', 'student_id_number', 'school_code']

class ClassSerializer(serializers.ModelSerializer):
    teacher = TeacherSerializer(read_only=True)
    student_count = serializers.SerializerMethodField()

    def get_student_count(self, obj):
        count = getattr(obj, 'enrollment_count', None)
        return count if count is not None else obj.enrollments.count()
    
    class Meta:
        model = Class
        fields = ['id', 'name', 'invite_code', 'grade_level', 'teacher', 'student_count', 'term1_locked', 'term2_locked', 'term3_locked', 'adaptive_engine_enabled', 'struggle_alerts_enabled', 'calculator_enabled']
        read_only_fields = ['id', 'invite_code', 'teacher', 'term1_locked', 'term2_locked', 'term3_locked']

    def validate_grade_level(self, value):
        if value not in (7, 8, 9, 10):
            raise serializers.ValidationError('Grade level must be between 7 and 10.')
        return value

class EnrollmentSerializer(serializers.ModelSerializer):
    enrolled_class = ClassSerializer(read_only=True)
    student = serializers.SerializerMethodField()

    def get_student(self, obj):
        student = obj.student
        return {
            'id': str(student.id), 'username': student.username,
            'first_name': student.first_name, 'last_name': student.last_name,
            'student_id_number': student.student_id_number,
            'school_code': student.school.school_code if student.school else None,
            'level': student.level,
            'last_login_date': student.last_login_date,
        }

    class Meta:
        model = Enrollment
        fields = ['id', 'student', 'enrolled_class', 'enrolled_at']

class AchievementSerializer(serializers.ModelSerializer):
    class Meta:
        model = Achievement
        fields = '__all__'

class UserAchievementSerializer(serializers.ModelSerializer):
    achievement = AchievementSerializer(read_only=True)
    
    class Meta:
        model = UserAchievement
        fields = ['id', 'achievement', 'awarded_at']

class ShopItemSerializer(serializers.ModelSerializer):
    class Meta:
        model = ShopItem
        fields = '__all__'

class UserInventorySerializer(serializers.ModelSerializer):
    item = ShopItemSerializer(read_only=True)
    
    class Meta:
        model = UserInventory
        fields = ['id', 'item', 'purchased_at', 'is_equipped']

class LessonTemplateSerializer(serializers.ModelSerializer):
    class Meta:
        model = LessonTemplate
        fields = ['id', 'skill', 'content_payload', 'tier', 'approved_by', 'approved_at', 'created_at', 'target_class', 'published_quest', 'generation_metadata', 'remediation', 'purpose']

class LessonReviewQueueSerializer(serializers.ModelSerializer):
    template = LessonTemplateSerializer(read_only=True)
    skill_name = serializers.CharField(source='skill.name', read_only=True)
    student_info = serializers.SerializerMethodField()

    def get_student_info(self, obj):
        tpl = getattr(obj, 'template', None)
        if not tpl:
            return None
        meta = tpl.generation_metadata if isinstance(tpl.generation_metadata, dict) else {}
        if tpl.remediation_id and tpl.remediation:
            plan = tpl.remediation
            attempt = plan.source_attempt
            student = attempt.student
            from .remediation import remedial_reason_info
            reason = remedial_reason_info(plan)
            return {
                'student_id': str(student.pk),
                'student_name': student.get_full_name() or student.username,
                'student_lrn': student.student_id_number or '',
                'student_username': student.username,
                'class_id': str(attempt.class_ref_id),
                'class_name': attempt.class_ref.name,
                'grade_level': attempt.class_ref.grade_level,
                'remediation_id': str(plan.pk),
                'purpose': tpl.purpose or None,
                'is_remedial': True,
                'reason_label': reason['remedial_reason_label'],
            }
        if meta.get('mastery_followup'):
            student_name = meta.get('student_name') or ''
            student_lrn = meta.get('student_lrn') or ''
            student_username = meta.get('student_username') or ''
            class_name = ''
            grade_level = None
            if (not student_lrn or not class_name) and meta.get('source_attempt_id'):
                from sinag_core.models import QuestAttempt
                att = QuestAttempt.objects.filter(pk=meta['source_attempt_id']).select_related('student', 'class_ref').first()
                if att:
                    student_name = student_name or att.student.get_full_name() or att.student.username
                    student_lrn = student_lrn or (att.student.student_id_number or '')
                    student_username = student_username or att.student.username
                    class_name = att.class_ref.name
                    grade_level = att.class_ref.grade_level
            return {
                'student_name': student_name,
                'student_lrn': student_lrn,
                'student_username': student_username,
                'class_id': str(tpl.target_class_id) if tpl.target_class_id else None,
                'class_name': class_name,
                'grade_level': grade_level,
                'remediation_id': None,
                'purpose': 'mastery_followup',
                'is_remedial': False,
                'reason_label': 'Additional mastery questions',
            }
        return None
    
    class Meta:
        model = LessonReviewQueue
        fields = ['id', 'template', 'skill', 'skill_name', 'student_info', 'tier', 'status', 'created_at', 'escalates_at', 'reviewed_by']

# --- Gameplay Loop Serializers ---

class HintSerializer(serializers.ModelSerializer):
    class Meta:
        model = Hint
        fields = ['id', 'hint_text', 'hint_order', 'xp_cost']

class ScaffoldedStepSerializer(serializers.ModelSerializer):
    hints = serializers.SerializerMethodField()

    def to_representation(self, instance):
        data = super().to_representation(instance)
        request = self.context.get('request')
        if request and request.user.role == 'student':
            data.pop('expected_display', None)
        return data

    def get_hints(self, obj):
        # Personalized hints are fetched by their owned run, never in shared content.
        request = self.context.get('request')
        if request and request.user.role == 'student':
            return []
        return HintSerializer(obj.hints.filter(student__isnull=True, attempt__isnull=True), many=True).data
    
    class Meta:
        model = ScaffoldedStep
        # expected_regex is deliberately excluded so clients cannot read answers.
        fields = ['id', 'step_order', 'xp_reward', 'hints', 'instruction', 'step_type', 'options', 'expected_display']

class ProblemSerializer(serializers.ModelSerializer):
    visual_widget_config = serializers.SerializerMethodField()
    def get_visual_widget_config(self,obj):
        if not obj.visual_widget_config:return {}
        from .widget_schema import validate_widget
        return validate_widget(obj.visual_widget_config)
    steps = serializers.SerializerMethodField()

    def get_steps(self, obj):
        return ScaffoldedStepSerializer(obj.steps.order_by('step_order', 'pk'), many=True, context=self.context).data
    
    class Meta:
        model = Problem
        fields = ['id', 'text', 'is_generated', 'steps', 'diagram_type', 'diagram_data', 'diagram_alt_text','visual_widget_config']

class QuestProgressSerializer(serializers.ModelSerializer):
    status = serializers.SerializerMethodField()
    student_name = serializers.SerializerMethodField()
    student_username = serializers.CharField(source='student.username', read_only=True)

    class Meta:
        model = QuestProgress
        fields = ['id', 'student', 'student_name', 'student_username', 'status', 'completed_at']

    def get_student_name(self, obj):
        if obj.student.first_name:
            return f"{obj.student.first_name} {obj.student.last_name}".strip()
        return obj.student.username

    def get_status(self, obj):
        if obj.status == 'completed':
            return 'completed'
        from django.utils import timezone
        from django.db.models import Q
        if 'prefetched_assignment' in self.context:
            assignment = self.context['prefetched_assignment']
        else:
            assignment = obj.quest.assignments.filter(class_ref=obj.class_ref, is_active=True).filter(
                Q(target_student=obj.student) | Q(target_student__isnull=True)).order_by('target_student_id').first()
        if assignment and assignment.due_date and assignment.due_date < timezone.now():
            return 'overdue'
        return obj.status


class QuestLineSerializer(serializers.ModelSerializer):
    problems = ProblemSerializer(many=True, read_only=True)
    problem_count = serializers.SerializerMethodField()
    skill_name = serializers.CharField(source='skill.name', read_only=True)
    skill_display_name = serializers.SerializerMethodField()
    skill_term_number = serializers.IntegerField(source='skill.term_number', read_only=True)
    skill_deped_code = serializers.CharField(source='skill.deped_code', read_only=True)
    skill_week_label = serializers.SerializerMethodField()
    skill_week_start = serializers.SerializerMethodField()
    source_kind = serializers.SerializerMethodField()
    assigned_class_name = serializers.SerializerMethodField()
    assigned_class = serializers.SerializerMethodField()
    assignment_id = serializers.SerializerMethodField()
    due_date = serializers.SerializerMethodField()
    progress = serializers.SerializerMethodField()

    def _skill_bow(self, obj):
        cache = getattr(self, '_bow_cache', None)
        if cache is None:
            cache = self._bow_cache = {}
        sid = obj.skill_id
        if sid not in cache:
            from sinag_core.curriculum_sequence import get_skill_curriculum_placement
            s = obj.skill
            cache[sid] = get_skill_curriculum_placement(
                s.deped_code,
                grade_level=s.grade_level,
                term_number=s.term_number,
                domain=s.domain or '',
            )
        return cache[sid]

    def get_skill_display_name(self, obj):
        return self._skill_bow(obj).get('display_name') or obj.skill.name

    def get_skill_week_label(self, obj):
        return self._skill_bow(obj).get('week_label') or ''

    def get_skill_week_start(self, obj):
        return self._skill_bow(obj).get('week_start')

    def get_source_kind(self, obj):
        return 'teacher_ai' if obj.created_by_id else 'deped_starter'

    def assignment(self, obj):
        cache = getattr(self, '_assignment_cache', None)
        if cache is None:
            cache = self._assignment_cache = {}
        if obj.pk not in cache:
            cache[obj.pk] = self._find_assignment(obj)
        return cache[obj.pk]

    def _find_assignment(self, obj):
        if 'assignments_by_quest' in self.context:
            return self.context['assignments_by_quest'].get(obj.pk)
        classroom = self.context.get('classroom')
        assignments = obj.assignments.filter(is_active=True).select_related('class_ref')
        request = self.context.get('request')
        if request and request.user.role == 'student':
            from django.db.models import Q
            if self.context.get('class_wide_only'):
                assignments = assignments.filter(target_student__isnull=True)
            else:
                assignments = assignments.filter(Q(target_student__isnull=True) | Q(target_student=request.user))
        if classroom:
            return assignments.filter(class_ref=classroom).first()
        if request and request.user.role == 'student':
            assignments = assignments.filter(class_ref__enrollments__student=request.user)
        elif request and request.user.role == 'teacher':
            assignments = assignments.filter(class_ref__teacher=request.user)
        elif request and not request.user.is_superuser:
            assignments = assignments.filter(class_ref__teacher__school_id=request.user.school_id) if request.user.school_id else assignments.none()
        return assignments.first()

    def get_assignment_id(self, obj):
        assignment = self.assignment(obj)
        return str(assignment.pk) if assignment else None

    def get_assigned_class(self, obj):
        assignment = self.assignment(obj)
        return str(assignment.class_ref_id) if assignment else None

    def get_assigned_class_name(self, obj):
        assignment = self.assignment(obj)
        return assignment.class_ref.name if assignment else None

    def get_due_date(self, obj):
        assignment = self.assignment(obj)
        return assignment.due_date.isoformat() if assignment and assignment.due_date else None

    def get_progress(self, obj):
        request = self.context.get('request')
        if not request or not request.user.is_authenticated:
            return []
        if 'progress_by_quest' in self.context:
            rows = self.context['progress_by_quest'].get(obj.pk, [])
            if not rows:
                return []
            ctx = {**self.context, 'prefetched_assignment': self.assignment(obj)}
            return QuestProgressSerializer(rows, many=True, context=ctx).data
        user = request.user
        progress = obj.progress.select_related('student')
        if self.context.get('classroom'):
            progress = progress.filter(class_ref=self.context['classroom'])
        if user.role == 'student':
            progress = progress.filter(student=user)
        elif user.role == 'teacher':
            progress = progress.filter(class_ref__teacher=user)
        elif not user.is_superuser:
            progress = progress.filter(class_ref__teacher__school_id=user.school_id) if user.school_id else progress.none()
        return QuestProgressSerializer(progress, many=True).data

    def get_problem_count(self, obj):
        annotated = getattr(obj, 'problem_count', None)
        return annotated if annotated is not None else obj.problems.count()
    
    class Meta:
        model = QuestLine
        fields = [
            'id', 'name', 'delivery_mode', 'skill', 'skill_name', 'skill_display_name',
            'skill_term_number', 'skill_deped_code', 'skill_week_label', 'skill_week_start',
            'source_kind', 'assigned_class', 'assigned_class_name', 'assignment_id',
            'due_date', 'xp_multiplier', 'problem_count', 'problems', 'progress',
        ]


class HomeworkSummarySerializer(QuestLineSerializer):
    """Listing metadata only; detail/start endpoints retain content validation."""
    class Meta(QuestLineSerializer.Meta):
        fields = [field for field in QuestLineSerializer.Meta.fields if field != 'problems']


class AppAdminTokenSerializer(SinagTokenObtainPairSerializer):
    def validate_account_type(self, user):
        if not user.is_superuser:
            raise AuthenticationFailed('An App Admin account is required.')


class SchoolAdminTokenSerializer(SinagTokenObtainPairSerializer):
    def validate_account_type(self, user):
        if user.role != 'admin' or user.is_superuser:
            raise AuthenticationFailed('A School Admin account is required. App Admins use the App Admin portal.')


class UnifiedAdminTokenSerializer(SinagTokenObtainPairSerializer):
    def validate_account_type(self, user):
        if not user.is_superuser and user.role != 'admin':
            raise AuthenticationFailed('An administrator account is required.')
