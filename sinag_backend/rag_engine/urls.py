from django.urls import path
from . import views

urlpatterns = [
    path('retrieval-preview/', views.RetrievalPreviewView.as_view(), name='retrieval-preview'),
    path('generate-lesson/', views.GenerateLessonView.as_view(), name='generate-lesson'),
    path('generate-module-lesson/', views.GenerateModuleLessonDraftView.as_view(), name='generate-module-lesson'),
    path('refine-module-lesson/', views.RefineModuleLessonDraftView.as_view(), name='refine-module-lesson'),
    path('undo-module-lesson/', views.UndoModuleLessonRevisionView.as_view(), name='undo-module-lesson'),
    path('generate-hint/', views.GenerateHintView.as_view(), name='generate-hint'),
    path('generate-quiz/', views.GenerateQuizItemView.as_view(), name='generate-quiz'),
    path('refine-quiz-draft/', views.RefineQuizDraftView.as_view(), name='refine-quiz-draft'),
    path('undo-quiz-draft/', views.UndoQuizDraftView.as_view(), name='undo-quiz-draft'),
    path('evaluate-answer/', views.AIEvaluateAnswerView.as_view(), name='evaluate-answer'),
]
