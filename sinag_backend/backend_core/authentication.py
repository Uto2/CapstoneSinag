from rest_framework.exceptions import PermissionDenied
from rest_framework_simplejwt.authentication import JWTAuthentication


class FirstLoginJWTAuthentication(JWTAuthentication):
    """Restrict temporary-password sessions to the password-change endpoint."""

    ALLOWED_FIRST_LOGIN_PATHS = {
        '/api/v1/auth/change-password/',
        '/api/v1/auth/profile/',
    }

    def authenticate(self, request):
        result = super().authenticate(request)
        if result is None:
            return None
        user, token = result
        if not user.is_superuser and user.role != 'admin' and user.is_first_login and request.path not in self.ALLOWED_FIRST_LOGIN_PATHS:
            raise PermissionDenied('Password change required before accessing this resource.', code='password_change_required')
        raw_request = getattr(request, '_request', request)
        raw_request._sinag_auth_user = user
        return user, token
