import hashlib
import secrets
from datetime import timedelta
from django.conf import settings
from django.contrib.auth.password_validation import validate_password
from django.core.exceptions import ValidationError
from django.core.mail import EmailMultiAlternatives
from django.template.loader import render_to_string
from django.core.validators import validate_email
from django.db import IntegrityError, transaction
from django.utils import timezone
from rest_framework import permissions
from rest_framework.response import Response
from rest_framework.views import APIView
from sinag_core.models import AdminInvitation, School, SinagUser
from api.serializers import SinagTokenObtainPairSerializer
from api.device_sessions import create_device_session


class IsOnboardingStaff(permissions.BasePermission):
    def has_permission(self, request, view):
        return request.user.is_authenticated and request.user.is_superuser


class InviteAdminView(APIView):
    permission_classes = [IsOnboardingStaff]

    def post(self, request):
        if settings.EMAIL_BACKEND == 'django.core.mail.backends.smtp.EmailBackend' and (
            not settings.EMAIL_HOST_USER or not settings.EMAIL_HOST_PASSWORD
        ):
            return Response({'error': 'Email delivery is not configured. Set EMAIL_HOST_USER and EMAIL_HOST_PASSWORD in the backend .env file, then restart the backend.'}, status=503)
        data = request.data
        email = str(data.get('email', '')).strip().lower()
        name = str(data.get('school_name', '')).strip()
        try:
            if len(email) > 254:
                raise ValueError('Email must be at most 254 characters.')
            validate_email(email)
            if not name or len(name) > 150:
                raise ValueError('School name is required and must be at most 150 characters.')
            if data.get('email_confirmed') is not True:
                raise ValueError('Confirm the official school email before sending an invitation.')
            with transaction.atomic():
                if SinagUser.objects.filter(email__iexact=email).exists():
                    raise ValueError('An account already uses this email.')
                token = secrets.token_urlsafe(32)
                AdminInvitation.objects.filter(school_name__iexact=name, email=email, used_at=None).update(expires_at=timezone.now())
                AdminInvitation.objects.create(school_name=name, email=email,
                    token_hash=hashlib.sha256(token.encode()).hexdigest(),
                    expires_at=timezone.now() + timedelta(hours=48), created_by=request.user)
                link = settings.ADMIN_WEB_URL.rstrip('/') + '/accept-invitation#token=' + token
                context = {'school_name': name, 'invited_email': email, 'invitation_url': link}
                message = EmailMultiAlternatives(
                    'You’re Invited: Set Up Your SINAG School Admin Account',
                    render_to_string('admin_engine/email/school_invitation.txt', context),
                    settings.DEFAULT_FROM_EMAIL, [email],
                )
                message.attach_alternative(render_to_string('admin_engine/email/school_invitation.html', context), 'text/html')
                message.send(fail_silently=False)
        except (ValidationError, ValueError) as exc:
            return Response({'error': str(exc)}, status=400)
        except Exception:
            return Response({'error': 'Invitation could not be sent. Check email configuration and retry.'}, status=502)
        return Response({'message': 'Invitation sent to the official school email. It expires in 48 hours.'}, status=201)


class AcceptAdminInvitationView(APIView):
    permission_classes = [permissions.AllowAny]
    authentication_classes = []

    def post(self, request):
        token = request.data.get('token', '')
        if not isinstance(token, str) or len(token) > 100:
            return Response({'error': 'Invalid invitation.'}, status=400)
        digest = hashlib.sha256(token.encode()).hexdigest()
        try:
            with transaction.atomic():
                invitation = AdminInvitation.objects.select_for_update().filter(token_hash=digest).first()
                if not invitation or invitation.used_at or invitation.expires_at <= timezone.now():
                    return Response({'error': 'Invitation is invalid, expired, or already used. Contact your App Admin for a new invitation.'}, status=400)
                if request.data.get('preview') is True:
                    return Response({'school': invitation.school_name, 'email': invitation.email}, headers={'Cache-Control': 'no-store'})
                code = str(request.data.get('school_code', '')).strip().upper()
                region = str(request.data.get('region', '')).strip()
                password = request.data.get('password', '')
                if not code or len(code) > 10:
                    raise ValueError('School code is required and must be at most 10 characters.')
                if not region or len(region) > 100:
                    raise ValueError('Region is required and must be at most 100 characters.')
                if not password or password != request.data.get('confirm_password'):
                    raise ValueError('Passwords must match.')
                if SinagUser.objects.filter(email__iexact=invitation.email).exists():
                    raise ValueError('An account already uses the invited email.')
                if School.objects.filter(school_code__iexact=code).exists():
                    raise ValueError('That school code is already registered.')
                school = School.objects.create(name=invitation.school_name, school_code=code, region=region)
                user = SinagUser(username='admin-' + secrets.token_hex(12), email=invitation.email,
                    school=school, role='admin',
                    is_first_login=False, account_status=SinagUser.STATUS_ACTIVE,
                    account_created_by=invitation.created_by)
                validate_password(password, user=user)
                user.set_password(password)
                user.save()
                invitation.used_at = timezone.now()
                invitation.school = school
                invitation.save(update_fields=['used_at', 'school'])
                access = str(SinagTokenObtainPairSerializer.get_access_token(user))
                refresh = create_device_session(user)
        except (ValidationError, ValueError) as exc:
            return Response({'error': ' '.join(exc.messages) if isinstance(exc, ValidationError) else str(exc)}, status=400)
        except IntegrityError:
            return Response({'error': 'An account with these details already exists.'}, status=400)
        return Response({'message': 'School Admin account created.', 'access': access, 'refresh': refresh}, status=201)
