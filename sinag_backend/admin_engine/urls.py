from django.urls import path
from . import views
from .billing_views import (
    PlatformManageSubscriptionView,
    ResendInvoiceEmailView,
    SchoolBillingCheckoutView,
    SchoolBillingOverviewView,
)
from .onboarding import InviteAdminView, AcceptAdminInvitationView, SchoolApplicationView

urlpatterns = [
    path('invitations/', InviteAdminView.as_view(), name='admin-invite'),
    path('invitations/applications/', SchoolApplicationView.as_view(), name='admin-school-applications'),
    path('invitations/accept/', AcceptAdminInvitationView.as_view(), name='admin-invite-accept'),

    # Institutional Subscription & Simulated Billing
    path('billing/', SchoolBillingOverviewView.as_view(), name='admin-billing-overview'),
    path('billing/checkout/', SchoolBillingCheckoutView.as_view(), name='admin-billing-checkout'),
    path('billing/invoices/<uuid:invoice_id>/resend/', ResendInvoiceEmailView.as_view(), name='admin-billing-invoice-resend'),
    path('billing/schools/<uuid:school_id>/', PlatformManageSubscriptionView.as_view(), name='admin-billing-school-manage'),

    # Stats & Health
    path('stats/', views.AdminStatsView.as_view(), name='admin-stats'),
    path('health/', views.SystemHealthView.as_view(), name='admin-health'),

    # User Management
    path('users/', views.UserListView.as_view(), name='admin-users-list'),
    path('users/create/', views.CreateUserView.as_view(), name='admin-create-user'),
    path('users/bulk-create/', views.BulkCreateUserView.as_view(), name='admin-bulk-create-user'),
    path('users/<uuid:user_id>/', views.UserDetailUpdateView.as_view(), name='admin-user-detail-update'),
    path('users/<uuid:user_id>/status/', views.UserArchiveView.as_view(), name='admin-user-status'),

    # Analytics
    path('analytics/mastery/', views.StudentMasteryView.as_view(), name='admin-analytics-mastery'),

    # Question Bank
    path('problems/', views.QuestionBankListView.as_view(), name='admin-problems-list'),
    path('problems/create/', views.QuestionBankCreateView.as_view(), name='admin-problems-create'),
    path('problems/<uuid:problem_id>/', views.ProblemDetailUpdateView.as_view(), name='admin-problem-detail-update'),
    path('problems/<uuid:problem_id>/delete/', views.QuestionBankDeleteView.as_view(), name='admin-problems-delete'),

    # Curriculum / Skills (DepEd Topics)
    path('skills/', views.AdminSkillListView.as_view(), name='admin-skills-list'),
    path('skills/<uuid:skill_id>/', views.AdminSkillDetailView.as_view(), name='admin-skills-detail'),

    # Curriculum / Documents (RAG)
    path('curriculum/', views.CurriculumListView.as_view(), name='admin-curriculum-list'),
    path('curriculum/upload/', views.CurriculumUploadView.as_view(), name='admin-curriculum-upload'),
    path('curriculum/<str:filename>/', views.CurriculumDetailView.as_view(), name='admin-curriculum-detail'),

    # Schools
    path('schools/', views.SchoolListView.as_view(), name='admin-schools-list'),
    path('schools/create/', views.SchoolCreateView.as_view(), name='admin-schools-create'),
]
