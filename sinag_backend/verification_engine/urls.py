from django.urls import path, include
from rest_framework.routers import DefaultRouter
from . import views

router = DefaultRouter()
router.register(r'queue', views.LessonReviewViewSet, basename='verification-queue')

urlpatterns = [
    # AI Submission API
    path('submit/', views.AISubmitView.as_view(), name='verification-submit'),
    
    # Teacher Review Action API
    path('review/<uuid:queue_id>/', views.ReviewActionView.as_view(), name='verification-review'),
    
    # Queue ViewSet
    path('', include(router.urls)),
]
