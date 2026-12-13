from django.urls import path, include
from rest_framework.routers import DefaultRouter
from . import views
from .remediation_views import RemediationViewSet
from .question_bank_views import TeacherQuestionBankViewSet
from .teacher_quiz_views import TeacherQuizViewSet, ClassTopicProgressionView
from .recommendations import MyRecommendationsView
from .topic_sessions import TopicEntryView, TopicSessionView, TopicDetailView
from .documents import DocumentView, OpenDocumentView
from .views_library import (
    OpenLibraryPdfView,
    StudentLibraryModuleDetailView,
    StudentLibraryPdfLinkView,
    StudentLibraryReadingProgressView,
    StudentLibraryPollsView,
    StudentLibraryQuizzesView,
    StudentModuleLibraryView,
)

# Router for ViewSets
router = DefaultRouter()
router.register(r'remediations', RemediationViewSet, basename='remediations')
router.register(r'classes', views.ClassroomViewSet, basename='classes')
router.register(r'shop', views.ShopViewSet, basename='shop')
router.register(r'inventory', views.InventoryViewSet, basename='inventory')
router.register(r'achievements', views.AchievementViewSet, basename='achievements')
router.register(r'my-achievements', views.UserAchievementViewSet, basename='my-achievements')
router.register(r'quests', views.QuestLineViewSet, basename='quests')
router.register(r'problems', views.ProblemViewSet, basename='problems')
router.register(r'modules', views.LessonModuleViewSet, basename='modules')
router.register(r'items', views.LessonItemViewSet, basename='items')
router.register(r'teacher/review-queue', views.TeacherReviewQueueViewSet, basename='review-queue')
router.register(r'teacher/question-bank', TeacherQuestionBankViewSet, basename='question-bank')
router.register(r'teacher/quizzes', TeacherQuizViewSet, basename='teacher-quizzes')

from .offline_attempts import OfflineAttemptView
from .core_pool_views import CorePoolStatusView, CorePoolPatchView, CorePoolGrantsView

from .struggle_views import StruggleEventsView, StruggleActionView

urlpatterns = [
    path('library/modules/', StudentModuleLibraryView.as_view(), name='student-library-modules'),
    path('library/quizzes/', StudentLibraryQuizzesView.as_view(), name='student-library-quizzes'),
    path('library/polls/', StudentLibraryPollsView.as_view(), name='student-library-polls'),
    path('library/modules/<str:identifier>/', StudentLibraryModuleDetailView.as_view(), name='student-library-module-detail'),
    path('library/modules/<str:identifier>/pdf-link/', StudentLibraryPdfLinkView.as_view(), name='student-library-pdf-link'),
    path('library/modules/<str:identifier>/reading-progress/', StudentLibraryReadingProgressView.as_view(), name='student-library-reading-progress'),
    path('library/pdf/open/', OpenLibraryPdfView.as_view(), name='student-library-pdf-open'),
    path('items/<uuid:item_id>/document/', DocumentView.as_view()),
    path('documents/open/', OpenDocumentView.as_view()),
    path('topics/<uuid:skill_id>/entry/', TopicEntryView.as_view()),
    path('topics/<uuid:skill_id>/detail/', TopicDetailView.as_view(), name='topic-detail'),
    path('classes/<uuid:class_id>/topics/<uuid:skill_id>/progression/', ClassTopicProgressionView.as_view(), name='class-topic-progression'),
    path('topic-sessions/<uuid:session_id>/', TopicSessionView.as_view()),
    path('teacher/tiered-pools/',views.TieredPoolJobsView.as_view()),
    path('teacher/tiered-pools/<uuid:pk>/',views.TieredPoolJobDetailView.as_view()),
    path('struggle-events/',StruggleEventsView.as_view()),
    path('struggle-events/<uuid:pk>/',StruggleActionView.as_view()),
    path('adaptive/offline-attempts/', OfflineAttemptView.as_view()),
    path('content/core-pool/grants/', CorePoolGrantsView.as_view()),
    path('content/core-pool/patch/<int:version>/', CorePoolPatchView.as_view()),
    path('content/core-pool/status/', CorePoolStatusView.as_view()),
    path('auth/app-admin/login/', views.AppAdminLoginView.as_view(), name='app-admin-login'),
    path('auth/school-admin/login/', views.SchoolAdminLoginView.as_view(), name='school-admin-login'),
    path('auth/admin/login/', views.UnifiedAdminLoginView.as_view(), name='unified-admin-login'),
    # Health Check
    path('health/', views.HealthCheckView.as_view(), name='health-check'),
    
    # JWT Authentication (Login & Refresh)
    path('auth/login/', views.SinagTokenObtainPairView.as_view(), name='token_obtain_pair'),
    path('auth/register/student/', views.StudentRegistrationView.as_view(), name='student-register'),
    path('auth/refresh/', views.RememberedDeviceRefreshView.as_view(), name='token_refresh'),
    path('auth/logout/', views.RememberedDeviceLogoutView.as_view(), name='token_blacklist'),
    path('auth/profile/', views.ProfileView.as_view(), name='auth-profile'),
    path('auth/change-password/', views.ChangePasswordView.as_view(), name='change_password'),
    path('auth/request-password-reset/', views.RequestPasswordResetView.as_view(), name='request_password_reset'),
    path('auth/verify-password-reset-code/', views.VerifyPasswordResetCodeView.as_view(), name='verify_password_reset_code'),
    path('auth/confirm-password-reset/', views.ConfirmPasswordResetView.as_view(), name='confirm_password_reset'),

    # APIViews
    path('classes/join/', views.JoinClassView.as_view(), name='classes-join'),
    path('classes/my-leaderboard/', views.MyClassLeaderboardView.as_view(), name='class-leaderboard'),
    path('classes/my-modules/', views.MyClassModulesView.as_view(), name='class-modules'),
    path('classes/my-lesson-modules/', views.MyLessonModulesView.as_view(), name='class-lesson-modules'),
    path('classes/my-recommendations/', MyRecommendationsView.as_view(), name='class-recommendations'),
    path('items/<uuid:item_id>/complete/', views.LessonItemCompleteView.as_view(), name='item-complete'),
    path('items/<uuid:item_id>/poll-response/', views.PollResponseView.as_view(), name='item-poll-response'),
    path('shop/buy/', views.BuyItemView.as_view(), name='shop-buy'),

    # ViewSets (Includes /classes/, /shop/, /inventory/, etc.)
    path('', include(router.urls)),
]
