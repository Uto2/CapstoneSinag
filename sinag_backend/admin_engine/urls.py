from django.urls import path
from . import views

urlpatterns = [
    # Stats & Health
    path('stats/', views.AdminStatsView.as_view(), name='admin-stats'),
    path('health/', views.SystemHealthView.as_view(), name='admin-health'),

    # User Management
    path('users/', views.UserListView.as_view(), name='admin-users-list'),
    path('users/create/', views.CreateUserView.as_view(), name='admin-create-user'),
    path('users/bulk-create/', views.BulkCreateUserView.as_view(), name='admin-bulk-create-user'),
    path('users/<uuid:user_id>/', views.UserDetailUpdateView.as_view(), name='admin-user-detail-update'),
    path('users/<uuid:user_id>/delete/', views.DeleteUserView.as_view(), name='admin-delete-user'),

    # Classes
    path('classes/', views.ClassListView.as_view(), name='admin-classes'),
    path('classes/<uuid:class_id>/', views.ClassDetailUpdateView.as_view(), name='admin-class-detail-update'),
    path('classes/<uuid:class_id>/delete/', views.ClassDeleteView.as_view(), name='admin-class-delete'),
    path('classes/enroll/', views.EnrollStudentView.as_view(), name='admin-classes-enroll'),

    # Analytics
    path('analytics/mastery/', views.StudentMasteryView.as_view(), name='admin-analytics-mastery'),

    # Question Bank
    path('problems/', views.QuestionBankListView.as_view(), name='admin-problems-list'),
    path('problems/create/', views.QuestionBankCreateView.as_view(), name='admin-problems-create'),
    path('problems/<uuid:problem_id>/', views.ProblemDetailUpdateView.as_view(), name='admin-problem-detail-update'),
    path('problems/<uuid:problem_id>/delete/', views.QuestionBankDeleteView.as_view(), name='admin-problems-delete'),

    # Curriculum
    path('curriculum/', views.CurriculumListView.as_view(), name='admin-curriculum-list'),
    path('curriculum/upload/', views.CurriculumUploadView.as_view(), name='admin-curriculum-upload'),
    path('curriculum/<str:filename>/', views.CurriculumDetailView.as_view(), name='admin-curriculum-detail'),

    # Schools
    path('schools/', views.SchoolListView.as_view(), name='admin-schools-list'),
    path('schools/create/', views.SchoolCreateView.as_view(), name='admin-schools-create'),
]
