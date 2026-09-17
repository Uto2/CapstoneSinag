from rest_framework_simplejwt.serializers import TokenObtainPairSerializer, TokenObtainSerializer
from rest_framework_simplejwt.tokens import AccessToken
from rest_framework.exceptions import AuthenticationFailed

from .device_sessions import create_device_session

class SinagTokenObtainPairSerializer(TokenObtainPairSerializer):
    """
    Custom JWT Serializer for SINAG.
    Injects custom claims (role, school, name) into the token payload
    so the Expo/React frontend knows who logged in without extra API calls.
    """
    def validate(self, attrs):
        identifier = attrs.get(self.username_field, '').strip()
        attrs[self.username_field] = identifier
        if identifier.isdigit():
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
        data['access'] = str(self.get_access_token(self.user))
        data['refresh'] = create_device_session(self.user)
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
    Skill, QuestLine, Problem, ScaffoldedStep, Hint
)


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


class AppAdminTokenSerializer(SinagTokenObtainPairSerializer):
    def validate_account_type(self, user):
        if not user.is_superuser:
            raise AuthenticationFailed('An App Admin account is required.')


class SchoolAdminTokenSerializer(SinagTokenObtainPairSerializer):
    def validate_account_type(self, user):
        if user.role != 'admin' or user.is_superuser:
            raise AuthenticationFailed('A School Admin account is required. App Admins use the App Admin portal.')
