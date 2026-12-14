from django.urls import path
from . import views

urlpatterns = [
    path('interaction/', views.SubmitInteractionView.as_view(), name='bkt-interaction'),
    path('interactions/batch/', views.SubmitInteractionBatchView.as_view(), name='bkt-interaction-batch'),
]
