from rest_framework_simplejwt.serializers import TokenObtainPairSerializer

class SinagTokenObtainPairSerializer(TokenObtainPairSerializer):
    """
    Custom JWT Serializer for SINAG.
    Injects custom claims (role, school, name) into the token payload
    so the Expo/React frontend knows who logged in without extra API calls.
    """
    @classmethod
    def get_token(cls, user):
        token = super().get_token(user)

        # Add custom claims
        token['role'] = user.role
        token['first_name'] = user.first_name
        token['last_name'] = user.last_name
        token['username'] = user.username
        
        if user.school:
            token['school_code'] = user.school.school_code
        else:
            token['school_code'] = None

        if user.role == 'student':
            token['has_class'] = Enrollment.objects.filter(student=user).exists()
            
        token['is_first_login'] = user.is_first_login

        return token

from rest_framework import serializers
from django.contrib.auth.password_validation import validate_password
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
        queryset = SinagUser.objects.filter(username__iexact=value).exclude(pk=self.instance.pk)
        if queryset.exists():
            raise serializers.ValidationError('This username is already in use.')
        return value

class ChangePasswordSerializer(serializers.Serializer):
    current_password = serializers.CharField(write_only=True)
    new_password = serializers.CharField(write_only=True)
    confirm_password = serializers.CharField(write_only=True)

    def validate_current_password(self, value):
        if not self.context['request'].user.check_password(value):
            raise serializers.ValidationError('Your current password is incorrect.')
        return value

    def validate(self, attrs):
        if attrs['new_password'] != attrs['confirm_password']:
            raise serializers.ValidationError({'confirm_password': 'The new passwords do not match.'})
        if attrs['current_password'] == attrs['new_password']:
            raise serializers.ValidationError({'new_password': 'Choose a password different from your current password.'})
        validate_password(attrs['new_password'], self.context['request'].user)
        return attrs

class ClassSerializer(serializers.ModelSerializer):
    teacher = TeacherSerializer(read_only=True)
    student_count = serializers.IntegerField(source='enrollments.count', read_only=True)
    
    class Meta:
        model = Class
        fields = ['id', 'name', 'invite_code', 'grade_level', 'teacher', 'student_count', 'term1_locked', 'term2_locked', 'term3_locked']
        read_only_fields = ['id', 'invite_code', 'teacher', 'term1_locked', 'term2_locked', 'term3_locked']

class RosterStudentSerializer(serializers.ModelSerializer):
    school_code = serializers.CharField(source='school.school_code', read_only=True, allow_null=True)

    class Meta:
        model = SinagUser
        fields = ['id', 'username', 'first_name', 'last_name', 'student_id_number', 'school_code']


class EnrollmentSerializer(serializers.ModelSerializer):
    enrolled_class = ClassSerializer(read_only=True)
    student = RosterStudentSerializer(read_only=True)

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
        fields = ['id', 'step_order', 'expected_regex', 'xp_reward', 'hints']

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
