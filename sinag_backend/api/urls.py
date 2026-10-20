from django.urls import path, include
from rest_framework.routers import DefaultRouter
from . import views
from .pdf_library import PDFLinkView, PDFView
from .remediation_views import RemediationViewSet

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

urlpatterns = [
    path('library/pdf/', PDFView.as_view(), name='library-pdf'),
    path('library/<uuid:class_id>/<str:file_id>/open/', PDFLinkView.as_view(), name='library-pdf-link'),
    path('auth/app-admin/login/', views.AppAdminLoginView.as_view(), name='app-admin-login'),
    path('auth/school-admin/login/', views.SchoolAdminLoginView.as_view(), name='school-admin-login'),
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
    path('auth/confirm-password-reset/', views.ConfirmPasswordResetView.as_view(), name='confirm_password_reset'),

    # APIViews
    path('classes/join/', views.JoinClassView.as_view(), name='classes-join'),
    path('classes/my-leaderboard/', views.MyClassLeaderboardView.as_view(), name='class-leaderboard'),
    path('classes/my-modules/', views.MyClassModulesView.as_view(), name='class-modules'),
    path('classes/my-lesson-modules/', views.MyLessonModulesView.as_view(), name='class-lesson-modules'),
    path('items/<uuid:item_id>/complete/', views.LessonItemCompleteView.as_view(), name='item-complete'),
    path('items/<uuid:item_id>/poll-response/', views.PollResponseView.as_view(), name='item-poll-response'),
    path('shop/buy/', views.BuyItemView.as_view(), name='shop-buy'),

    # ViewSets (Includes /classes/, /shop/, /inventory/, etc.)
    path('', include(router.urls)),
]
