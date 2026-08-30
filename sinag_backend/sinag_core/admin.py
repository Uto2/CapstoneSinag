from django.contrib import admin
from django.contrib.auth.admin import UserAdmin
from .models import (
    School, SinagUser, UserSession,
    Class, Enrollment,
    CurriculumDocument, DocumentEmbedding, Skill,
    QuestLine, Problem, ScaffoldedStep, Hint,
    UserMastery, Interaction,
    LessonTemplate, LessonReviewQueue,
    Achievement, UserAchievement,
    ShopItem, UserInventory,
)

@admin.register(School)
class SchoolAdmin(admin.ModelAdmin):
    list_display = ('name', 'school_code', 'region', 'created_at')
    search_fields = ('name', 'school_code', 'region')

@admin.register(SinagUser)
class SinagUserAdmin(UserAdmin):
    list_display = ('username', 'first_name', 'last_name', 'role', 'school', 'current_xp', 'login_streak', 'is_first_login')
    list_filter = ('role', 'school', 'is_first_login')
    search_fields = ('username', 'first_name', 'last_name', 'email')
    fieldsets = UserAdmin.fieldsets + (
        ('SINAG Fields', {'fields': ('role', 'school', 'student_id_number', 'account_created_by', 'is_first_login', 'current_xp', 'login_streak', 'last_login_date', 'assigned_grade_levels')}),
    )

@admin.register(UserSession)
class UserSessionAdmin(admin.ModelAdmin):
    list_display = ('user', 'login_time', 'logout_time', 'device_type')
    list_filter = ('device_type',)

@admin.register(Class)
class ClassAdmin(admin.ModelAdmin):
    list_display = ('name', 'grade_level', 'teacher', 'invite_code', 'term1_locked', 'term2_locked', 'term3_locked')
    list_filter = ('grade_level', 'term1_locked', 'term2_locked', 'term3_locked')
    search_fields = ('name', 'invite_code', 'teacher__username')

@admin.register(Enrollment)
class EnrollmentAdmin(admin.ModelAdmin):
    list_display = ('student', 'enrolled_class', 'enrolled_at')
    search_fields = ('student__username', 'enrolled_class__name')

@admin.register(CurriculumDocument)
class CurriculumDocumentAdmin(admin.ModelAdmin):
    list_display = ('grade_level', 'source_filename', 'chunk_index', 'uploaded_at')
    list_filter = ('grade_level',)

@admin.register(Skill)
class SkillAdmin(admin.ModelAdmin):
    list_display = ('name', 'grade_level', 'term_number', 'deped_code', 'parent_skill')
    list_filter = ('grade_level', 'term_number')
    search_fields = ('name', 'deped_code')

@admin.register(QuestLine)
class QuestLineAdmin(admin.ModelAdmin):
    list_display = ('name', 'skill', 'assigned_class', 'due_date', 'xp_multiplier')
    list_filter = ('skill__grade_level',)

@admin.register(Problem)
class ProblemAdmin(admin.ModelAdmin):
    list_display = ('quest', 'is_generated', 'text')
    list_filter = ('is_generated',)

@admin.register(ScaffoldedStep)
class ScaffoldedStepAdmin(admin.ModelAdmin):
    list_display = ('problem', 'skill', 'step_order', 'xp_reward')
    ordering = ('problem', 'step_order')

@admin.register(Hint)
class HintAdmin(admin.ModelAdmin):
    list_display = ('step', 'hint_order', 'xp_cost')

@admin.register(UserMastery)
class UserMasteryAdmin(admin.ModelAdmin):
    list_display = ('user', 'skill', 'p_l', 'is_mastered', 'last_updated')
    list_filter = ('is_mastered', 'skill__grade_level')
    search_fields = ('user__username', 'skill__name')

@admin.register(Interaction)
class InteractionAdmin(admin.ModelAdmin):
    list_display = ('user', 'step', 'is_correct', 'used_hint', 'timestamp', 'last_synced')
    list_filter = ('is_correct', 'used_hint')
    search_fields = ('user__username',)

@admin.register(LessonTemplate)
class LessonTemplateAdmin(admin.ModelAdmin):
    list_display = ('skill', 'tier', 'approved_by', 'approved_at')
    list_filter = ('tier',)

@admin.register(LessonReviewQueue)
class LessonReviewQueueAdmin(admin.ModelAdmin):
    list_display = ('skill', 'tier', 'status', 'created_at', 'escalates_at', 'reviewed_by')
    list_filter = ('status', 'tier')

@admin.register(Achievement)
class AchievementAdmin(admin.ModelAdmin):
    list_display = ('badge_name', 'xp_bonus')

@admin.register(UserAchievement)
class UserAchievementAdmin(admin.ModelAdmin):
    list_display = ('user', 'achievement', 'awarded_at')

@admin.register(ShopItem)
class ShopItemAdmin(admin.ModelAdmin):
    list_display = ('name', 'item_type', 'xp_cost', 'asset_key')
    list_filter = ('item_type',)

@admin.register(UserInventory)
class UserInventoryAdmin(admin.ModelAdmin):
    list_display = ('user', 'item', 'purchased_at', 'is_equipped')
    list_filter = ('is_equipped',)
