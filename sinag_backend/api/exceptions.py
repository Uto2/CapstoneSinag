from django.core.exceptions import ValidationError as ModelValidationError
from rest_framework.exceptions import ValidationError
from rest_framework.views import exception_handler as drf_handler

def exception_handler(exc, context):
    if isinstance(exc, ModelValidationError):
        exc=ValidationError({'detail':exc.messages,'code':'content_validation_failed'})
    return drf_handler(exc,context)
