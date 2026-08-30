from django.urls import path
from . import views

urlpatterns = [
    path('generate-lesson/', views.GenerateLessonView.as_view(), name='generate-lesson'),
    path('generate-hint/', views.GenerateHintView.as_view(), name='generate-hint'),
]
