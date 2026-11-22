from django.contrib import admin
from django.http import JsonResponse
from django.urls import path, include


def health_check(_request):
    return JsonResponse({'status': 'ok', 'service': 'sinag-backend'})


urlpatterns = [
    path('', health_check, name='root-health'),
    path('health/', health_check, name='health-check'),
    path('admin/', admin.site.urls),
    
    # Main Endpoints (Classroom & Gamification & Auth)
    path('api/v1/', include('api.urls')),

    # BKT Engine Endpoints
    path('api/v1/bkt/', include('bkt_engine.urls')),
    
    # AI Verification Queue
    path('api/v1/verification/', include('verification_engine.urls')),
    
    # RAG Engine Endpoints
    path('rag/', include('rag_engine.urls')),
    path('api/v1/rag/', include('rag_engine.urls')),

    # Admin Engine Endpoints
    path('api/v1/admin/', include('admin_engine.urls')),
]
