from django.urls import path
from . import views

urlpatterns = [
    path('interaction/', views.SubmitInteractionView.as_view(), name='bkt-interaction'),
]
