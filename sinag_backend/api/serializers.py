from rest_framework_simplejwt.serializers import TokenObtainPairSerializer
from django.contrib.auth.password_validation import validate_password
from django.core.exceptions import ValidationError as DjangoValidationError
from django.utils.text import slugify

class SinagTokenObtainPairSerializer(TokenObtainPairSerializer):
    """
    Custom JWT Serializer for SINAG.
    Injects custom claims (role, school, name) into the token payload
    so the Expo/React frontend knows who logged in without extra API calls.
    """
    def validate(self, attrs):
        identifier = attrs.get(self.username_field, '').strip()
        if '@' in identifier:
            user = SinagUser.objects.filter(email__iexact=identifier).first()
            if user:
                attrs[self.username_field] = user.username
        return super().validate(attrs)

    @classmethod
    def get_token(cls, user):
        token = super().get_token(user)

        # Add custom claims
        token['role'] = user.role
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
    Skill, QuestLine, Problem, ScaffoldedStep, Hint
)


class StudentRegistrationSerializer(serializers.ModelSerializer):
    """Public self-registration for student accounts; no LRN is collected."""

    first_name = serializers.CharField(required=True, allow_blank=False)
    last_name = serializers.CharField(required=True, allow_blank=False)
    email = serializers.EmailField(required=True, allow_blank=False)
    password = serializers.CharField(write_only=True, trim_whitespace=False)
    confirm_password = serializers.CharField(write_only=True, trim_whitespace=False)

    class Meta:
        model = SinagUser
        fields = ['email', 'first_name', 'last_name', 'password', 'confirm_password']

    def validate_email(self, value):
        value = value.strip().lower()
        if SinagUser.objects.filter(email__iexact=value).exists():
            raise serializers.ValidationError('An account with this email already exists.')
        return value

    def validate(self, attrs):
        if attrs['password'] != attrs.pop('confirm_password'):
            raise serializers.ValidationError({'confirm_password': 'Passwords do not match.'})
        candidate = SinagUser(
            username=self._available_username(attrs.get('first_name', ''), attrs.get('last_name', '')),
            email=attrs.get('email', ''),
            first_name=attrs.get('first_name', ''),
            last_name=attrs.get('last_name', ''),
            role=SinagUser.ROLE_STUDENT,
        )
        try:
            validate_password(attrs['password'], user=candidate)
        except DjangoValidationError as exc:
            raise serializers.ValidationError({'password': list(exc.messages)})
        return attrs

    def create(self, validated_data):
        password = validated_data.pop('password')
        username = self._available_username(
            validated_data.get('first_name', ''), validated_data.get('last_name', '')
        )
        return SinagUser.objects.create_user(
            **validated_data,
            username=username,
            password=password,
            role=SinagUser.ROLE_STUDENT,
            student_id_number=None,
            is_first_login=False,
            account_status=SinagUser.STATUS_ACTIVE,
            is_active=True,
        )

    @staticmethod
    def _available_username(first_name, last_name):
        first = slugify(first_name).replace('-', '')
        last = slugify(last_name).replace('-', '')
        base = '.'.join(part for part in (first, last) if part) or 'student'
        username = base
        suffix = 2
        while SinagUser.objects.filter(username__iexact=username).exists():
            username = f'{base}{suffix}'
            suffix += 1
        return username

class TeacherSerializer(serializers.ModelSerializer):
    class Meta:
        model = SinagUser
        fields = ['id', 'first_name', 'last_name']

class ProfileSerializer(serializers.ModelSerializer):
    school_code = serializers.CharField(source='school.school_code', read_only=True, allow_null=True)

    class Meta:
        model = SinagUser
        fields = ['id', 'username', 'first_name', 'last_name', 'role', 'school_code']
        read_only_fields = ['id', 'role', 'school_code']

    def validate_username(self, value):
        value = value.strip()
        if not value:
            raise serializers.ValidationError('Username cannot be empty.')
        if SinagUser.objects.filter(username__iexact=value).exclude(pk=self.instance.pk).exists():
            raise serializers.ValidationError('This username is already in use.')
        return value

class RosterStudentSerializer(serializers.ModelSerializer):
    school_code = serializers.CharField(source='school.school_code', read_only=True, allow_null=True)

    class Meta:
        model = SinagUser
        fields = ['id', 'username', 'first_name', 'last_name', 'student_id_number', 'school_code']

class ClassSerializer(serializers.ModelSerializer):
    teacher = TeacherSerializer(read_only=True)
    student_count = serializers.IntegerField(source='enrollments.count', read_only=True)
    
    class Meta:
        model = Class
        fields = ['id', 'name', 'invite_code', 'grade_level', 'teacher', 'student_count', 'term1_locked', 'term2_locked', 'term3_locked']
        read_only_fields = ['id', 'invite_code', 'teacher', 'term1_locked', 'term2_locked', 'term3_locked']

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
        fields = ['id', 'skill', 'content_payload', 'tier', 'approved_by', 'approved_at', 'created_at']

class LessonReviewQueueSerializer(serializers.ModelSerializer):
    template = LessonTemplateSerializer(read_only=True)
    skill_name = serializers.CharField(source='skill.name', read_only=True)
    
    class Meta:
        model = LessonReviewQueue
        fields = ['id', 'template', 'skill', 'skill_name', 'tier', 'status', 'created_at', 'escalates_at', 'reviewed_by']

# --- Gameplay Loop Serializers ---

class HintSerializer(serializers.ModelSerializer):
    class Meta:
        model = Hint
        fields = '__all__'

class ScaffoldedStepSerializer(serializers.ModelSerializer):
    hints = HintSerializer(many=True, read_only=True)
    
    class Meta:
        model = ScaffoldedStep
        # expected_regex is deliberately excluded so clients cannot read answers.
        fields = ['id', 'step_order', 'xp_reward', 'hints']

class ProblemSerializer(serializers.ModelSerializer):
    steps = ScaffoldedStepSerializer(many=True, read_only=True)
    
    class Meta:
        model = Problem
        fields = ['id', 'text', 'is_generated', 'steps']

class QuestLineSerializer(serializers.ModelSerializer):
    problems = ProblemSerializer(many=True, read_only=True)
    skill_name = serializers.CharField(source='skill.name', read_only=True)
    assigned_class_name = serializers.CharField(source='assigned_class.name', read_only=True, allow_null=True)
    
    class Meta:
        model = QuestLine
        fields = ['id', 'name', 'skill', 'skill_name', 'assigned_class', 'assigned_class_name', 'due_date', 'xp_multiplier', 'problems']
