import hashlib
import secrets
from datetime import timedelta
from django.conf import settings
from django.contrib.auth.password_validation import validate_password
from django.core.exceptions import ValidationError
from django.core.mail import send_mail
from django.template.loader import render_to_string
from django.core.validators import validate_email
from django.db import IntegrityError, transaction
from django.utils import timezone
from rest_framework import permissions
from rest_framework.response import Response
from rest_framework.views import APIView
from sinag_core.models import AdminInvitation, School, SinagUser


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
        code = str(data.get('school_code', '')).strip().upper()
        region = str(data.get('region', '')).strip()
        try:
            if len(email) > 254:
                raise ValueError('Email must be at most 254 characters.')
            validate_email(email)
            if not name or len(name) > 150 or not code or len(code) > 10 or not region or len(region) > 100:
                raise ValueError('School name, code (up to 10 characters), and region are required.')
            if data.get('email_confirmed') is not True:
                raise ValueError('Confirm the official school email before sending an invitation.')
            with transaction.atomic():
                school, _ = School.objects.get_or_create(school_code=code, defaults={'name': name, 'region': region})
                School.objects.select_for_update().get(pk=school.pk)
                if school.name != name or school.region != region:
                    raise ValueError('School code already exists with different school details.')
                if SinagUser.objects.filter(email__iexact=email).exists():
                    raise ValueError('An account already uses this email.')
                token = secrets.token_urlsafe(32)
                AdminInvitation.objects.filter(school=school, email=email, used_at=None).update(expires_at=timezone.now())
                AdminInvitation.objects.create(school=school, email=email,
                    token_hash=hashlib.sha256(token.encode()).hexdigest(),
                    expires_at=timezone.now() + timedelta(hours=48), created_by=request.user)
                link = settings.ADMIN_WEB_URL.rstrip('/') + '/accept-invitation#token=' + token
                context = {'school_name': school.name, 'invited_email': email, 'invitation_url': link}
                send_mail(
                    'You are invited to join SINAG as a School Admin',
                    render_to_string('admin_engine/email/school_invitation.txt', context),
                    settings.DEFAULT_FROM_EMAIL, [email], fail_silently=False,
                    html_message=render_to_string('admin_engine/email/school_invitation.html', context),
                )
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
                invitation = AdminInvitation.objects.select_for_update().select_related('school').filter(token_hash=digest).first()
                if not invitation or invitation.used_at or invitation.expires_at <= timezone.now():
                    return Response({'error': 'Invitation is invalid, expired, or already used. Contact your App Admin for a new invitation.'}, status=400)
                if request.data.get('preview') is True:
                    return Response({'school': invitation.school.name, 'email': invitation.email}, headers={'Cache-Control': 'no-store'})
                first = str(request.data.get('first_name', '')).strip()
                last = str(request.data.get('last_name', '')).strip()
                password = request.data.get('password', '')
                if not first or not last or len(first) > 150 or len(last) > 150:
                    raise ValueError('First and last names are required (maximum 150 characters each).')
                if not password or password != request.data.get('confirm_password'):
                    raise ValueError('Passwords must match.')
                if SinagUser.objects.filter(email__iexact=invitation.email).exists():
                    raise ValueError('An account already uses the invited email.')
                user = SinagUser(username='admin-' + secrets.token_hex(12), email=invitation.email,
                    first_name=first, last_name=last, school=invitation.school, role='admin',
                    is_first_login=False, account_status=SinagUser.STATUS_ACTIVE,
                    account_created_by=invitation.created_by)
                validate_password(password, user=user)
                user.set_password(password)
                user.save()
                invitation.used_at = timezone.now()
                invitation.save(update_fields=['used_at'])
        except (ValidationError, ValueError) as exc:
            return Response({'error': ' '.join(exc.messages) if isinstance(exc, ValidationError) else str(exc)}, status=400)
        except IntegrityError:
            return Response({'error': 'An account with these details already exists.'}, status=400)
        return Response({'message': 'Admin account created. Sign in with your email and chosen password.'}, status=201)
