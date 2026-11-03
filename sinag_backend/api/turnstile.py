"""Server-only verification. Never log tokens, secrets or provider bodies."""
import requests
from django.conf import settings
from rest_framework.exceptions import APIException, ValidationError

class VerificationUnavailable(APIException):
    status_code = 503
    default_detail = 'Security verification is unavailable. Please try again shortly.'

def verify_turnstile(token):
    if not settings.TURNSTILE_ENABLED:
        return
    secret = settings.TURNSTILE_SECRET_KEY
    hosts = settings.TURNSTILE_ALLOWED_HOSTNAMES
    if not secret or not hosts:
        raise VerificationUnavailable()
    if not isinstance(token, str) or not token.strip() or len(token) > 2048:
        raise ValidationError({'detail': 'Please complete the security verification.'})
    try:
        response = requests.post('https://challenges.cloudflare.com/turnstile/v0/siteverify',
            data={'secret': secret, 'response': token}, timeout=8)
        response.raise_for_status()
        result = response.json()
    except (requests.RequestException, ValueError):
        raise VerificationUnavailable() from None
    if not isinstance(result, dict):
        raise VerificationUnavailable()
    if (result.get('success') is not True or result.get('hostname') not in hosts
            or result.get('action') != 'admin_login'):
        raise ValidationError({'detail': 'Security verification expired or failed. Please verify again.'})
