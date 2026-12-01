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
from django.db.models import Case, Count, IntegerField, Q, Value, When
from django.utils import timezone
from rest_framework import permissions
from rest_framework.response import Response
from rest_framework.views import APIView
from sinag_core.models import AdminInvitation, School, SinagUser, SchoolApplication
from .pagination import wants_pagination, paginate_queryset, paginated_envelope
from .school_locations import validate_school_location
from api.serializers import SinagTokenObtainPairSerializer
from api.device_sessions import create_device_session


class IsOnboardingStaff(permissions.BasePermission):
    def has_permission(self, request, view):
        return request.user.is_authenticated and request.user.is_superuser


class InviteAdminView(APIView):
    permission_classes = [IsOnboardingStaff]

    def get(self, request):
        now = timezone.now()
        status_filter = request.query_params.get('status', 'ALL').strip().lower()
        search = request.query_params.get('search', '').strip()
        sort_key = request.query_params.get('sort', 'newest').strip().lower()

        qs = AdminInvitation.objects.select_related('school', 'application', 'created_by')

        summary = None
        if wants_pagination(request):
            agg = qs.aggregate(
                total=Count('id'),
                accepted=Count('id', filter=Q(used_at__isnull=False)),
                expired=Count('id', filter=Q(used_at__isnull=True, expires_at__lte=now)),
                pending=Count('id', filter=Q(used_at__isnull=True, expires_at__gt=now)),
            )
            summary = {
                'ALL': agg['total'] or 0,
                'accepted': agg['accepted'] or 0,
                'expired': agg['expired'] or 0,
                'pending': agg['pending'] or 0,
            }

        if status_filter == 'accepted':
            qs = qs.filter(used_at__isnull=False)
        elif status_filter == 'expired':
            qs = qs.filter(used_at__isnull=True, expires_at__lte=now)
        elif status_filter == 'pending':
            qs = qs.filter(used_at__isnull=True, expires_at__gt=now)

        if search:
            qs = qs.filter(
                Q(school_name__icontains=search) |
                Q(email__icontains=search) |
                Q(school__school_code__icontains=search) |
                Q(application__school_code__icontains=search)
            )

        sort_map = {
            'oldest': ['created_at'],
            'expiring': ['expires_at', '-created_at'],
            'school': ['school_name', '-created_at'],
            'newest': ['-created_at'],
        }
        ordered = qs.order_by(*sort_map.get(sort_key, ['-created_at']))

        if wants_pagination(request):
            invitations, meta = paginate_queryset(ordered, request, default_page_size=15)
        else:
            invitations, meta = list(ordered[:100]), None

        data = []
        for inv in invitations:
            if inv.used_at:
                inv_status = 'accepted'
            elif inv.expires_at <= now:
                inv_status = 'expired'
            else:
                inv_status = 'pending'
            data.append({
                'id': inv.id,
                'school_name': inv.school_name,
                'school_code': inv.school.school_code if inv.school else (inv.application.school_code if inv.application else None),
                'region': inv.school.region if inv.school else None,
                'email': inv.email,
                'created_at': inv.created_at.isoformat() if inv.created_at else None,
                'expires_at': inv.expires_at.isoformat() if inv.expires_at else None,
                'used_at': inv.used_at.isoformat() if inv.used_at else None,
                'created_by': inv.created_by.username if inv.created_by else None,
                'status': inv_status,
            })
        if meta is not None:
            return Response(paginated_envelope(data, meta, summary=summary))
        return Response(data)

    def delete(self, request):
        inv_id = request.query_params.get('id') or request.data.get('id')
        if not inv_id:
            return Response({'error': 'Invitation id is required.'}, status=400)
        invitation = AdminInvitation.objects.filter(pk=inv_id).first()
        if not invitation:
            return Response({'error': 'Invitation not found.'}, status=404)
        if invitation.used_at:
            return Response({'error': 'Accepted invitations cannot be revoked.'}, status=400)
        invitation.expires_at = timezone.now()
        invitation.save(update_fields=['expires_at'])
        return Response({'message': 'Invitation revoked.'})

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
                application = None
                approved_details = {'location_schema': 2}
                reissue = None
                if data.get('reissue_id'):
                    reissue = AdminInvitation.objects.select_for_update().filter(pk=data['reissue_id']).first()
                    if not reissue or reissue.used_at:
                        raise ValueError('Only an unused invitation can be re-issued.')
                    if reissue.school_name != name:
                        raise ValueError('The school name cannot change when re-issuing an invitation.')
                    if reissue.school and reissue.school.school_code != str(data.get('school_code', reissue.school.school_code)).strip().upper():
                        raise ValueError('The DepEd ID cannot change when re-issuing an invitation.')
                    if reissue.application_id:
                        data = {**data, 'application_id': reissue.application_id}
                if data.get('application_id'):
                    application = SchoolApplication.objects.select_for_update().get(pk=data['application_id'])
                    if application.status in ('dismissed', 'onboarded'):
                        raise ValueError('This application is already closed.')
                    if application.school_name != name or (not reissue and application.email != email):
                        raise ValueError('Invitation details must match the selected application.')
                    validate_school_location(application.school_code, application.region, application.division)
                    approved_details.update(school_code=application.school_code, region=application.region, division=application.division)
                if SinagUser.objects.filter(email__iexact=email).exists():
                    raise ValueError('An account already uses this email.')
                token = secrets.token_urlsafe(32)
                AdminInvitation.objects.filter(school_name__iexact=name, used_at=None).update(expires_at=timezone.now())
                AdminInvitation.objects.create(school_name=name, email=email,
                    token_hash=hashlib.sha256(token.encode()).hexdigest(),
                    expires_at=timezone.now() + timedelta(hours=int(getattr(settings, 'ADMIN_INVITATION_EXPIRY_HOURS', 48))), created_by=request.user,
                    application=application, approved_details=approved_details)
                if application:
                    application.status = 'invited'
                    application.save(update_fields=['status'])
                link = settings.ADMIN_WEB_URL.rstrip('/') + '/accept-invitation#token=' + token
                expiry_hours = int(getattr(settings, 'ADMIN_INVITATION_EXPIRY_HOURS', 48))
                expiry_label = f"{expiry_hours} hour" if expiry_hours == 1 else f"{expiry_hours} hours"
                from api.email_branding import attach_brand_logo, get_logo_src
                portal_url = settings.ADMIN_WEB_URL.rstrip('/')
                logo_url = get_logo_src()
                context = {
                    'school_name': name,
                    'invited_email': email,
                    'intended_role': 'School Administrator',
                    'invitation_url': link,
                    'expiry_hours': expiry_hours,
                    'expiry_label': expiry_label,
                    'portal_url': portal_url,
                    'logo_url': logo_url,
                }
                message = EmailMultiAlternatives(
                    'You’re Invited: Set Up Your SINAG School Admin Account',
                    render_to_string('admin_engine/email/school_invitation.txt', context),
                    settings.DEFAULT_FROM_EMAIL, [email],
                )
                message.attach_alternative(render_to_string('admin_engine/email/school_invitation.html', context), 'text/html')
                attach_brand_logo(message)
                message.send(fail_silently=False)
        except (ValidationError, ValueError, SchoolApplication.DoesNotExist) as exc:
            return Response({'error': str(exc)}, status=400)
        except Exception:
            return Response({'error': 'Invitation could not be sent. Check email configuration and retry.'}, status=502)
        return Response({'message': f'Invitation sent to the official school email. It expires in {expiry_label}.'}, status=201)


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
                candidate = AdminInvitation.objects.filter(token_hash=digest).values('application_id').first()
                if candidate and candidate['application_id']:
                    SchoolApplication.objects.select_for_update().get(pk=candidate['application_id'])
                invitation = AdminInvitation.objects.select_for_update().filter(token_hash=digest).first()
                if not invitation or invitation.used_at or invitation.expires_at <= timezone.now():
                    return Response({'error': 'Invitation is invalid, expired, or already used. Contact your App Admin for a new invitation.'}, status=400)
                if request.data.get('preview') is True:
                    from django.contrib.auth.password_validation import password_validators_help_texts
                    from .subscriptions import PAYMENT_METHODS, SUBSCRIPTION_PLANS
                    app = invitation.application
                    return Response({
                        'school': invitation.school_name,
                        'email': invitation.email,
                        'contact_name': app.contact_name if app else '',
                        'contact_role': app.contact_role if app else '',
                        'password_requirements': password_validators_help_texts(),
                        'plans': SUBSCRIPTION_PLANS,
                        'payment_methods': PAYMENT_METHODS,
                        **invitation.approved_details,
                    }, headers={'Cache-Control': 'no-store'})
                code = str(request.data.get('school_code', '')).strip().upper()
                region = str(request.data.get('region', '')).strip()
                division = str(request.data.get('division', '')).strip()
                if invitation.approved_details.get('school_code'):
                    for field, approved in invitation.approved_details.items():
                        if field == 'location_schema':
                            continue
                        if str(request.data.get(field, '')).strip() != approved:
                            raise ValueError('School details differ from the approved application. Contact App Admin for a corrected invitation.')
                if division or invitation.approved_details.get('location_schema') == 2:
                    validate_school_location(code, region, division)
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

                from sinag_core.models import BillingInvoice, SchoolSubscription
                from .subscriptions import (
                    activate_or_change_subscription,
                    dispatch_invoice_email_async,
                    get_plan_spec,
                    school_usage_snapshot,
                    serialize_invoice,
                    serialize_subscription,
                )
                plan_tier = str(request.data.get('plan_tier') or SchoolSubscription.TIER_STARTER).strip().lower()
                get_plan_spec(plan_tier)
                app = invitation.application
                billing_contact_name = str(
                    request.data.get('billing_contact_name') or (app.contact_name if app else '') or invitation.school_name
                ).strip()[:150]
                billing_email = str(request.data.get('billing_email') or invitation.email).strip().lower()
                validate_email(billing_email)
                default_address = ', '.join(part for part in (division, region) if part)
                billing_address = str(request.data.get('billing_address') or default_address).strip()[:255]
                billing_tin = str(request.data.get('billing_tin') or '').strip()[:64]
                payment_method = str(request.data.get('payment_method') or 'pilot_waiver').strip().lower()
                payment_reference = str(request.data.get('payment_reference') or '').strip()[:80]

                school = School.objects.create(name=invitation.school_name, school_code=code, region=region, division=division)
                user = SinagUser(username='admin-' + secrets.token_hex(12), email=invitation.email,
                    school=school, role='admin',
                    is_first_login=False, account_status=SinagUser.STATUS_ACTIVE,
                    account_created_by=invitation.created_by)
                validate_password(password, user=user)
                user.set_password(password)
                user.save()
                sub, invoice = activate_or_change_subscription(
                    school,
                    plan_tier=plan_tier,
                    initiated_by=user,
                    transaction_type=BillingInvoice.TX_ONBOARDING,
                    billing_contact_name=billing_contact_name,
                    billing_email=billing_email,
                    billing_address=billing_address,
                    billing_tin=billing_tin,
                    payment_method=payment_method,
                    payment_reference=payment_reference,
                )
                invitation.used_at = timezone.now()
                invitation.school = school
                invitation.save(update_fields=['used_at', 'school'])
                if invitation.application_id:
                    SchoolApplication.objects.filter(pk=invitation.application_id).update(status='onboarded')
                access = str(SinagTokenObtainPairSerializer.get_access_token(user))
                refresh = create_device_session(user)
        except (ValidationError, ValueError) as exc:
            return Response({'error': ' '.join(exc.messages) if isinstance(exc, ValidationError) else str(exc)}, status=400)
        except IntegrityError:
            return Response({'error': 'An account with these details already exists.'}, status=400)
        receipt_sent, receipt_note = dispatch_invoice_email_async(invoice)
        initial_usage = {
            'active_students': 0,
            'active_teachers': 0,
            'active_classes': 0,
            'ai_requests_mtd': 0,
        }
        return Response({
            'message': 'School Admin account created.',
            'access': access,
            'refresh': refresh,
            'subscription': serialize_subscription(sub, usage=initial_usage),
            'invoice': serialize_invoice(invoice),
            'receipt_email_sent': receipt_sent,
            'receipt_email_note': receipt_note,
        }, status=201)



class SchoolApplicationView(APIView):
    """
    Public POST: Prospective DepEd schools submit an onboarding application.
    Superuser GET / DELETE: App Admin reviews or declines incoming school applications.
    """
    def get_permissions(self):
        if self.request.method == 'POST':
            return [permissions.AllowAny()]
        return [IsOnboardingStaff()]

    def get_authenticators(self):
        if self.request.method == 'POST':
            return []
        return super().get_authenticators()

    def get(self, request):
        status_filter = request.query_params.get('status', 'ALL').strip()
        search = request.query_params.get('search', '').strip()
        sort_key = request.query_params.get('sort', 'newest').strip().lower()
        exclude_onboarded = request.query_params.get('exclude_onboarded', '').strip().lower() in ('1', 'true', 'yes')

        qs = SchoolApplication.objects.exclude(status='dismissed')
        if exclude_onboarded:
            qs = qs.exclude(status='onboarded')

        summary = None
        if wants_pagination(request):
            active_qs = SchoolApplication.objects.exclude(status__in=['dismissed', 'onboarded'])
            agg = active_qs.aggregate(
                total=Count('id'),
                pending_review=Count('id', filter=Q(status='pending_review')),
                invited=Count('id', filter=Q(status='invited')),
            )
            summary = {
                'ALL': agg['total'] or 0,
                'pending_review': agg['pending_review'] or 0,
                'invited': agg['invited'] or 0,
            }

        if status_filter and status_filter.upper() != 'ALL':
            qs = qs.filter(status=status_filter)
        if search:
            qs = qs.filter(
                Q(school_name__icontains=search) |
                Q(school_code__icontains=search) |
                Q(contact_name__icontains=search) |
                Q(email__icontains=search)
            )

        if sort_key == 'oldest':
            ordered = qs.order_by('created_at')
        elif sort_key == 'school':
            ordered = qs.order_by('school_name', '-created_at')
        elif sort_key == 'pending':
            ordered = qs.annotate(
                _priority=Case(
                    When(status='pending_review', then=Value(0)),
                    When(status='invited', then=Value(1)),
                    default=Value(2),
                    output_field=IntegerField(),
                )
            ).order_by('_priority', '-created_at')
        else:
            ordered = qs.order_by('-created_at')

        if wants_pagination(request):
            page_apps, meta = paginate_queryset(ordered.values(), request, default_page_size=15)
            return Response(paginated_envelope(page_apps, meta, summary=summary))

        return Response(list(ordered.values()))

    def post(self, request):
        data = request.data
        school_name = str(data.get('school_name', '')).strip()
        school_code = str(data.get('school_code', '')).strip().upper()
        region = str(data.get('region', '')).strip()
        division = str(data.get('division', '')).strip()
        first_name = str(data.get('contact_first_name', '')).strip()
        last_name = str(data.get('contact_last_name', '')).strip()
        contact_name = f'{first_name} {last_name}'.strip()
        contact_role = str(data.get('contact_role', 'School Administrator')).strip()
        email = str(data.get('email', '')).strip().lower()
        try:
            if not school_name or len(school_name) > 150:
                raise ValueError('Official school name is required (max 150 characters).')
            needs_review = validate_school_location(school_code, region, division)
            if not first_name or not last_name or len(first_name) > 150 or len(last_name) > 150:
                raise ValueError('Representative first and last names are required (up to 150 characters each).')
            if len(email) > 254:
                raise ValueError('Email must be at most 254 characters.')
            validate_email(email)
            if School.objects.filter(school_code__iexact=school_code).exists():
                raise ValueError('That DepEd School ID is already onboarded on SINAG.')
            if SinagUser.objects.filter(email__iexact=email).exists():
                raise ValueError('An account already uses this email address.')
        except (ValidationError, ValueError) as exc:
            return Response({'error': str(exc)}, status=400)

        entry = {
            'id': secrets.token_hex(8),
            'school_name': school_name,
            'school_code': school_code,
            'region': region,
            'division': division,
            'contact_first_name': first_name,
            'contact_last_name': last_name,
            'contact_name': contact_name,
            'contact_role': contact_role[:80],
            'email': email,
            'created_at': timezone.now().isoformat(),
            'status': 'pending_review',
            'location_requires_review': needs_review,
        }
        try:
            SchoolApplication.objects.create(**entry)
        except IntegrityError:
            return Response({'error': 'An application already exists for this email. Contact App Admin to review or correct it.'}, status=400)
        return Response({
            'message': 'Your school onboarding application has been submitted. Our platform team will verify your DepEd school details and send a 48-hour activation link to your official email.',
            'application': entry,
        }, status=201)

    def patch(self, request):
        try:
            with transaction.atomic():
                application = SchoolApplication.objects.select_for_update().get(pk=request.data.get('id'))
                if application.status in ('onboarded', 'dismissed'):
                    raise ValueError('Closed applications cannot be edited.')
                code = str(request.data.get('school_code', application.school_code)).strip()
                region = str(request.data.get('region', application.region)).strip()
                division = str(request.data.get('division', application.division)).strip()
                manual = validate_school_location(code, region, division)
                application.school_code, application.region, application.division = code, region, division
                application.location_requires_review = manual
                application.save(update_fields=['school_code', 'region', 'division', 'location_requires_review'])
                AdminInvitation.objects.filter(application=application, used_at=None).update(expires_at=timezone.now())
            return Response({'message': 'School details saved. Issue a fresh invitation for the updated details.'})
        except (ValueError, SchoolApplication.DoesNotExist) as exc:
            return Response({'error': str(exc)}, status=400)

    def delete(self, request):
        app_id = request.query_params.get('id') or request.data.get('id')
        if not app_id:
            return Response({'error': 'Application id is required.'}, status=400)
        with transaction.atomic():
            application = SchoolApplication.objects.select_for_update().filter(pk=app_id).first()
            if not application:
                return Response({'error': 'Application not found.'}, status=404)
            if application.status == 'onboarded':
                return Response({'error': 'An onboarded application cannot be dismissed.'}, status=400)
            application.status = 'dismissed'
            application.save(update_fields=['status'])
            AdminInvitation.objects.filter(application=application, used_at=None).update(expires_at=timezone.now())
        return Response({'message': 'Application removed.'})
