"""Institutional subscription catalog, quota enforcement, and simulated billing/invoicing."""
from datetime import timedelta
from decimal import Decimal
import logging
import secrets
import threading

from django.conf import settings
from django.core.mail import EmailMultiAlternatives
from django.db import close_old_connections, transaction
from django.db.models import Count, Q
from django.template.loader import render_to_string
from django.utils import timezone
from rest_framework import status
from rest_framework.exceptions import APIException

from sinag_core.models import (
    BillingInvoice,
    Class,
    School,
    SchoolSubscription,
    SinagUser,
    TelemetryLog,
)

logger = logging.getLogger(__name__)

_UNSET = object()

SUBSCRIPTION_PLANS = [
    {
        'id': SchoolSubscription.TIER_STARTER,
        'tier_label': 'Tier 1',
        'name': 'Starter',
        'tagline': 'For small campuses and pilot sections.',
        'billing_cycle': '1 School Year',
        'price_php': 0,
        'price_display': '₱0',
        'pricing_badge': 'Pilot Waiver',
        'max_students': 150,
        'monthly_ai_limit': 150,
        'max_classes': 10,
        'teachers_label': 'Unlimited teachers',
        'recommended': False,
        'features': [
            'Up to 150 active students',
            'Up to 10 active classes',
            '150 AI generations / month',
            'Unlimited teachers & admins',
        ],
    },
    {
        'id': SchoolSubscription.TIER_STANDARD,
        'tier_label': 'Tier 2',
        'name': 'Standard',
        'tagline': 'For full Grades 7–10 school rollouts.',
        'billing_cycle': '1 School Year',
        'price_php': 0,
        'price_display': '₱0',
        'pricing_badge': 'Pilot Waiver',
        'max_students': 600,
        'monthly_ai_limit': 1000,
        'max_classes': 40,
        'teachers_label': 'Unlimited teachers',
        'recommended': True,
        'features': [
            'Up to 600 active students',
            'Up to 40 active classes',
            '1,000 AI generations / month',
            'Unlimited teachers & admins',
        ],
    },
    {
        'id': SchoolSubscription.TIER_DIVISION,
        'tier_label': 'Tier 3',
        'name': 'Campus',
        'tagline': 'For large high schools & divisions.',
        'billing_cycle': '1 School Year',
        'price_php': 0,
        'price_display': '₱0',
        'pricing_badge': 'Pilot Waiver',
        'max_students': 2000,
        'monthly_ai_limit': 3500,
        'max_classes': None,
        'teachers_label': 'Unlimited teachers',
        'recommended': False,
        'features': [
            'Up to 2,000 active students',
            'Unlimited active classes',
            '3,500 AI generations / month',
            'Unlimited teachers & admins',
        ],
    },
]

PLAN_BY_ID = {p['id']: p for p in SUBSCRIPTION_PLANS}

PAYMENT_METHODS = [
    {
        'id': 'pilot_waiver',
        'label': 'Pilot Evaluation Waiver',
        'description': 'Free 1-year institutional evaluation',
    },
    {
        'id': 'simulated_gcash',
        'label': 'GCash',
        'description': 'GCash e-wallet · ₱0.00 today',
    },
    {
        'id': 'maya',
        'label': 'Maya',
        'description': 'Maya e-wallet · ₱0.00 today',
    },
    {
        'id': 'card',
        'label': 'Credit / Debit Card',
        'description': 'Visa or Mastercard · ₱0.00 today',
    },
    {
        'id': 'paypal',
        'label': 'PayPal',
        'description': 'PayPal checkout · ₱0.00 today',
    },
    {
        'id': 'bank_transfer',
        'label': 'Bank Transfer',
        'description': 'BDO, BPI, or LandBank · ₱0.00 today',
    },
]

PAYMENT_METHOD_LABELS = {
    **{m['id']: m['label'] for m in PAYMENT_METHODS},
    'deped_po': 'School Invoice / Purchase Order',
}


class SubscriptionLimitError(APIException):
    status_code = status.HTTP_403_FORBIDDEN
    default_code = 'subscription_limit_reached'

    def __init__(self, detail, *, code='subscription_limit_reached', limit_kind='', usage=None):
        payload = {'error': str(detail), 'code': code}
        if limit_kind:
            payload['limit_kind'] = limit_kind
        if usage is not None:
            payload['usage'] = usage
        super().__init__(detail=payload, code=code)


def get_plan_spec(plan_tier: str) -> dict:
    key = str(plan_tier or '').strip().lower()
    if key not in PLAN_BY_ID:
        raise ValueError('Select a valid subscription tier (starter, standard, or division).')
    return PLAN_BY_ID[key]


def get_or_create_school_subscription(school: School) -> SchoolSubscription:
    """Return the school's subscription, creating a default 1-year Starter Pilot for legacy schools."""
    sub = SchoolSubscription.objects.filter(school=school).first()
    if sub:
        return sub
    plan = PLAN_BY_ID[SchoolSubscription.TIER_STARTER]
    now = timezone.now()
    sub, _ = SchoolSubscription.objects.get_or_create(
        school=school,
        defaults={
            'plan_tier': plan['id'],
            'status': SchoolSubscription.STATUS_ACTIVE,
            'max_students': plan['max_students'],
            'monthly_ai_limit': plan['monthly_ai_limit'],
            'max_classes': plan['max_classes'],
            'started_at': now,
            'valid_until': now + timedelta(days=365),
            'grace_days': 30,
            'payment_method': 'pilot_waiver',
        },
    )
    return sub


def effective_subscription_status(sub: SchoolSubscription) -> str:
    if sub.status == SchoolSubscription.STATUS_SUSPENDED:
        return SchoolSubscription.STATUS_SUSPENDED
    now = timezone.now()
    if now <= sub.valid_until:
        return SchoolSubscription.STATUS_ACTIVE
    grace_end = sub.valid_until + timedelta(days=int(sub.grace_days or 30))
    if now <= grace_end:
        return SchoolSubscription.STATUS_GRACE
    return SchoolSubscription.STATUS_EXPIRED


def school_usage_snapshot(school: School) -> dict:
    month_start = timezone.now().replace(day=1, hour=0, minute=0, second=0, microsecond=0)
    seated = [SinagUser.STATUS_ACTIVE, SinagUser.STATUS_PENDING]
    user_counts = SinagUser.objects.filter(
        school=school,
        account_status__in=seated,
    ).aggregate(
        active_students=Count('id', filter=Q(role=SinagUser.ROLE_STUDENT)),
        active_teachers=Count('id', filter=Q(role=SinagUser.ROLE_TEACHER)),
    )
    active_classes = Class.objects.filter(teacher__school=school).count()
    ai_requests_mtd = TelemetryLog.objects.filter(
        school=school,
        is_success=True,
        timestamp__gte=month_start,
    ).count()
    return {
        'active_students': user_counts['active_students'] or 0,
        'active_teachers': user_counts['active_teachers'] or 0,
        'active_classes': active_classes,
        'ai_requests_mtd': ai_requests_mtd,
    }


def _assert_subscription_writable(sub: SchoolSubscription, school_name: str):
    eff = effective_subscription_status(sub)
    if eff == SchoolSubscription.STATUS_SUSPENDED:
        raise SubscriptionLimitError(
            f'The subscription for {school_name} is currently suspended. Contact SINAG Platform Support.',
            code='subscription_suspended',
            limit_kind='status',
        )
    if eff == SchoolSubscription.STATUS_EXPIRED:
        raise SubscriptionLimitError(
            f'The 1-year subscription for {school_name} has expired past its {sub.grace_days}-day grace period '
            '(workspace is read-only). Renew your plan in Subscription & Billing to continue adding users, classes, or AI content.',
            code='subscription_expired',
            limit_kind='status',
        )


def assert_subscription_writable(school: School | None):
    if school is None:
        return
    sub = get_or_create_school_subscription(school)
    _assert_subscription_writable(sub, school.name)


def assert_student_seat_capacity(school: School | None, *, adding: int = 1):
    if school is None or adding <= 0:
        return
    sub = get_or_create_school_subscription(school)
    _assert_subscription_writable(sub, school.name)
    current = SinagUser.objects.filter(
        school=school,
        role=SinagUser.ROLE_STUDENT,
        account_status__in=[SinagUser.STATUS_ACTIVE, SinagUser.STATUS_PENDING],
    ).count()
    if current + adding > sub.max_students:
        remaining = max(0, sub.max_students - current)
        plan_name = PLAN_BY_ID.get(sub.plan_tier, {}).get('name', sub.plan_tier)
        if adding == 1:
            msg = (
                f'Student seat limit reached for {plan_name} ({current}/{sub.max_students} active students). '
                'Upgrade your school subscription in Subscription & Billing or archive inactive students.'
            )
        else:
            msg = (
                f'Importing {adding} students exceeds your {plan_name} seat limit '
                f'({current}/{sub.max_students} used; {remaining} seats remaining). '
                'Upgrade your school plan in Subscription & Billing before importing.'
            )
        raise SubscriptionLimitError(
            msg,
            code='student_seat_limit_reached',
            limit_kind='students',
            usage={'used': current, 'limit': sub.max_students, 'requested': adding, 'remaining': remaining},
        )


def assert_class_capacity(school: School | None, *, adding: int = 1):
    if school is None or adding <= 0:
        return
    sub = get_or_create_school_subscription(school)
    _assert_subscription_writable(sub, school.name)
    if sub.max_classes is None:
        return
    current = Class.objects.filter(teacher__school=school).count()
    if current + adding > sub.max_classes:
        plan_name = PLAN_BY_ID.get(sub.plan_tier, {}).get('name', sub.plan_tier)
        raise SubscriptionLimitError(
            f'Classroom limit reached for {plan_name} ({current}/{sub.max_classes} active classes). '
            'Ask your School Admin to upgrade the subscription plan for more sections.',
            code='class_limit_reached',
            limit_kind='classes',
            usage={'used': current, 'limit': sub.max_classes, 'requested': adding},
        )


def assert_ai_quota_available(school_id):
    if not school_id:
        return
    school = School.objects.filter(pk=school_id).first()
    if not school:
        return
    sub = get_or_create_school_subscription(school)
    _assert_subscription_writable(sub, school.name)
    month_start = timezone.now().replace(day=1, hour=0, minute=0, second=0, microsecond=0)
    used = TelemetryLog.objects.filter(
        school_id=school_id,
        is_success=True,
        timestamp__gte=month_start,
    ).count()
    if used >= sub.monthly_ai_limit:
        plan_name = PLAN_BY_ID.get(sub.plan_tier, {}).get('name', sub.plan_tier)
        raise SubscriptionLimitError(
            f'Monthly AI generation quota reached for {plan_name} ({used}/{sub.monthly_ai_limit} this month). '
            'Approved Question Bank items and DepEd lessons remain available. Ask your School Admin to upgrade the plan.',
            code='ai_quota_limit_reached',
            limit_kind='ai_monthly',
            usage={'used': used, 'limit': sub.monthly_ai_limit},
        )


def _generate_document_numbers():
    year = timezone.localdate().year
    seq = BillingInvoice.objects.filter(issued_at__year=year).count() + 1
    suffix = secrets.token_hex(2).upper()
    inv = f'SINAG-INV-{year}-{seq:04d}-{suffix}'
    rec = f'OR-SINAG-{year}-{seq:04d}-{suffix}'
    while BillingInvoice.objects.filter(invoice_number=inv).exists() or BillingInvoice.objects.filter(receipt_number=rec).exists():
        suffix = secrets.token_hex(2).upper()
        inv = f'SINAG-INV-{year}-{seq:04d}-{suffix}'
        rec = f'OR-SINAG-{year}-{seq:04d}-{suffix}'
    return inv, rec


@transaction.atomic
def activate_or_change_subscription(
    school: School,
    *,
    plan_tier: str,
    initiated_by: SinagUser | None = None,
    transaction_type: str = BillingInvoice.TX_ONBOARDING,
    billing_contact_name: str = '',
    billing_email: str = '',
    billing_address: str = '',
    billing_tin: str = '',
    payment_method: str = 'pilot_waiver',
    payment_reference: str = '',
    custom_max_students=None,
    custom_monthly_ai_limit=None,
    custom_max_classes=_UNSET,
    valid_days: int = 365,
    status_override: str | None = None,
) -> tuple[SchoolSubscription, BillingInvoice]:
    School.objects.select_for_update().get(pk=school.pk)
    plan = get_plan_spec(plan_tier)
    method = str(payment_method or 'pilot_waiver').strip().lower()
    if method not in PAYMENT_METHOD_LABELS:
        method = 'pilot_waiver'

    now = timezone.now()
    valid_days_int = max(1, min(int(valid_days or 365), 1825))
    period_start = now
    period_end = now + timedelta(days=valid_days_int)

    max_students = int(custom_max_students) if custom_max_students is not None else int(plan['max_students'])
    monthly_ai_limit = int(custom_monthly_ai_limit) if custom_monthly_ai_limit is not None else int(plan['monthly_ai_limit'])
    max_classes = plan['max_classes'] if custom_max_classes is _UNSET else custom_max_classes
    if max_classes is not None:
        max_classes = int(max_classes)

    if max_students < 1 or monthly_ai_limit < 0 or (max_classes is not None and max_classes < 1):
        raise ValueError('Subscription limits must be positive numbers.')

    sub = SchoolSubscription.objects.select_for_update().filter(school=school).first()
    next_status = status_override if status_override in dict(SchoolSubscription.STATUS_CHOICES) else SchoolSubscription.STATUS_ACTIVE
    if sub is None:
        sub = SchoolSubscription.objects.create(
            school=school,
            plan_tier=plan['id'],
            status=next_status,
            max_students=max_students,
            monthly_ai_limit=monthly_ai_limit,
            max_classes=max_classes,
            billing_contact_name=str(billing_contact_name or '')[:150],
            billing_email=str(billing_email or '')[:254],
            billing_address=str(billing_address or '')[:255],
            billing_tin=str(billing_tin or '')[:64],
            payment_method=method,
            started_at=period_start,
            valid_until=period_end,
            updated_by=initiated_by,
        )
    else:
        sub.plan_tier = plan['id']
        sub.status = next_status
        sub.max_students = max_students
        sub.monthly_ai_limit = monthly_ai_limit
        sub.max_classes = max_classes
        if billing_contact_name:
            sub.billing_contact_name = str(billing_contact_name)[:150]
        if billing_email:
            sub.billing_email = str(billing_email)[:254]
        if billing_address:
            sub.billing_address = str(billing_address)[:255]
        if billing_tin is not None:
            sub.billing_tin = str(billing_tin)[:64]
        sub.payment_method = method
        sub.started_at = period_start
        sub.valid_until = period_end
        sub.updated_by = initiated_by
        sub.save()

    inv_no, rec_no = _generate_document_numbers()
    ref_code = str(payment_reference or '').strip()[:80] or f'SNG-{secrets.token_hex(4).upper()}'
    amount = Decimal(str(plan['price_php']))

    invoice = BillingInvoice.objects.create(
        invoice_number=inv_no,
        receipt_number=rec_no,
        school=school,
        subscription=sub,
        initiated_by=initiated_by,
        transaction_type=transaction_type,
        plan_tier=plan['id'],
        plan_name=f"{plan['tier_label']} · {plan['name']}",
        billing_cycle_label=plan['billing_cycle'],
        period_start=period_start,
        period_end=period_end,
        max_students=max_students,
        monthly_ai_limit=monthly_ai_limit,
        max_classes=max_classes,
        currency='PHP',
        subtotal_php=amount,
        discount_php=Decimal('0.00'),
        total_php=amount,
        pricing_note=f"{plan['pricing_badge']} — Institutional Pilot Subscription",
        payment_method=method,
        payment_reference=ref_code,
        status='paid',
        billing_contact_name=sub.billing_contact_name,
        billing_email=sub.billing_email,
        billing_address=sub.billing_address,
        billing_tin=sub.billing_tin,
        issued_at=now,
    )
    return sub, invoice


def serialize_subscription(sub: SchoolSubscription, usage: dict | None = None) -> dict:
    plan = PLAN_BY_ID.get(sub.plan_tier, PLAN_BY_ID[SchoolSubscription.TIER_STARTER])
    eff = effective_subscription_status(sub)
    now = timezone.now()
    days_remaining = max(0, (sub.valid_until - now).days) if sub.valid_until else 0
    grace_until = sub.valid_until + timedelta(days=int(sub.grace_days or 30)) if sub.valid_until else None
    payload = {
        'id': str(sub.id),
        'school_id': str(sub.school_id),
        'school_name': sub.school.name,
        'school_code': sub.school.school_code,
        'plan_tier': sub.plan_tier,
        'tier_label': plan['tier_label'],
        'plan_name': plan['name'],
        'plan_display': f"{plan['tier_label']} · {plan['name']}",
        'price_php': float(plan['price_php']),
        'price_display': plan['price_display'],
        'pricing_badge': plan['pricing_badge'],
        'billing_cycle': plan['billing_cycle'],
        'status': eff,
        'raw_status': sub.status,
        'is_writable': eff in (SchoolSubscription.STATUS_ACTIVE, SchoolSubscription.STATUS_GRACE),
        'max_students': sub.max_students,
        'monthly_ai_limit': sub.monthly_ai_limit,
        'max_classes': sub.max_classes,
        'billing_contact_name': sub.billing_contact_name,
        'billing_email': sub.billing_email,
        'billing_address': sub.billing_address,
        'billing_tin': sub.billing_tin,
        'payment_method': sub.payment_method,
        'payment_method_label': PAYMENT_METHOD_LABELS.get(sub.payment_method, sub.payment_method),
        'started_at': sub.started_at.isoformat() if sub.started_at else None,
        'valid_until': sub.valid_until.isoformat() if sub.valid_until else None,
        'grace_days': sub.grace_days,
        'grace_until': grace_until.isoformat() if grace_until else None,
        'days_remaining': days_remaining,
    }
    if usage is not None:
        payload['usage'] = usage
    return payload


def serialize_invoice(invoice: BillingInvoice) -> dict:
    return {
        'id': str(invoice.id),
        'invoice_number': invoice.invoice_number,
        'receipt_number': invoice.receipt_number,
        'school_id': str(invoice.school_id),
        'school_name': invoice.school.name,
        'school_code': invoice.school.school_code,
        'school_region': invoice.school.region,
        'school_division': invoice.school.division,
        'transaction_type': invoice.transaction_type,
        'transaction_type_label': invoice.get_transaction_type_display(),
        'plan_tier': invoice.plan_tier,
        'plan_name': invoice.plan_name,
        'billing_cycle_label': invoice.billing_cycle_label,
        'period_start': invoice.period_start.isoformat() if invoice.period_start else None,
        'period_end': invoice.period_end.isoformat() if invoice.period_end else None,
        'max_students': invoice.max_students,
        'monthly_ai_limit': invoice.monthly_ai_limit,
        'max_classes': invoice.max_classes,
        'currency': invoice.currency,
        'subtotal_php': f'{invoice.subtotal_php:.2f}',
        'discount_php': f'{invoice.discount_php:.2f}',
        'total_php': f'{invoice.total_php:.2f}',
        'pricing_note': invoice.pricing_note,
        'payment_method': invoice.payment_method,
        'payment_method_label': PAYMENT_METHOD_LABELS.get(invoice.payment_method, invoice.payment_method),
        'payment_reference': invoice.payment_reference,
        'status': invoice.status,
        'billing_contact_name': invoice.billing_contact_name,
        'billing_email': invoice.billing_email,
        'billing_address': invoice.billing_address,
        'billing_tin': invoice.billing_tin,
        'email_sent': invoice.email_sent,
        'email_sent_at': invoice.email_sent_at.isoformat() if invoice.email_sent_at else None,
        'issued_at': invoice.issued_at.isoformat() if invoice.issued_at else None,
    }


def send_invoice_email(invoice: BillingInvoice, *, recipient_override: str = '') -> tuple[bool, str]:
    """Send a branded HTML + plain-text SINAG Subscription Invoice & Official Receipt email.

    Non-fatal by design: returns (delivered_bool, note) so onboarding/billing never
    rolls back if SMTP is temporarily unavailable.
    """
    recipient = (recipient_override or invoice.billing_email or '').strip().lower()
    if not recipient:
        return False, 'No billing email address was provided.'
    if settings.EMAIL_BACKEND == 'django.core.mail.backends.smtp.EmailBackend' and (
        not settings.EMAIL_HOST_USER or not settings.EMAIL_HOST_PASSWORD
    ):
        return False, 'SMTP email credentials are not configured; receipt saved in portal.'
    try:
        from api.email_branding import attach_brand_logo, get_logo_src

        portal_url = getattr(settings, 'ADMIN_WEB_URL', '').rstrip('/')
        logo_url = get_logo_src()
        context = {
            'invoice': serialize_invoice(invoice),
            'portal_url': portal_url,
            'logo_url': logo_url,
            'issued_date': timezone.localtime(invoice.issued_at).strftime('%B %d, %Y %I:%M %p') if invoice.issued_at else '',
            'period_start_date': timezone.localtime(invoice.period_start).strftime('%B %d, %Y') if invoice.period_start else '',
            'period_end_date': timezone.localtime(invoice.period_end).strftime('%B %d, %Y') if invoice.period_end else '',
        }
        subject = f"SINAG Subscription Receipt ({invoice.receipt_number}) — {invoice.school.name}"
        message = EmailMultiAlternatives(
            subject=subject,
            body=render_to_string('admin_engine/email/subscription_receipt.txt', context),
            from_email=settings.DEFAULT_FROM_EMAIL,
            to=[recipient],
        )
        message.attach_alternative(
            render_to_string('admin_engine/email/subscription_receipt.html', context),
            'text/html',
        )
        attach_brand_logo(message)
        message.send(fail_silently=False)
        invoice.email_sent = True
        invoice.email_sent_at = timezone.now()
        invoice.save(update_fields=['email_sent', 'email_sent_at'])
        return True, f'Receipt emailed to {recipient}.'
    except Exception as exc:
        logger.warning('Failed to email subscription receipt %s: %s', invoice.receipt_number, type(exc).__name__)
        return False, 'Receipt saved in portal (email copy could not be delivered right now).'


def dispatch_invoice_email_async(invoice: BillingInvoice, *, recipient_override: str = '') -> tuple[bool, str]:
    """Send invoice receipt without blocking HTTP response during live SMTP calls.

    In non-SMTP backends (Django test locmem/console), executes synchronously so
    automated tests can inspect mail.outbox deterministically.
    """
    recipient = (recipient_override or invoice.billing_email or '').strip().lower()
    if not recipient:
        return False, 'No billing email address was provided.'
    if settings.EMAIL_BACKEND != 'django.core.mail.backends.smtp.EmailBackend':
        return send_invoice_email(invoice, recipient_override=recipient)
    if not settings.EMAIL_HOST_USER or not settings.EMAIL_HOST_PASSWORD:
        return False, 'SMTP email credentials are not configured; receipt saved in portal.'

    invoice_id = invoice.pk

    def _worker():
        try:
            inv = BillingInvoice.objects.select_related('school').filter(pk=invoice_id).first()
            if inv:
                send_invoice_email(inv, recipient_override=recipient)
        except Exception as exc:
            logger.warning('Background invoice email failed for %s: %s', invoice_id, type(exc).__name__)
        finally:
            close_old_connections()

    threading.Thread(target=_worker, name=f'sinag-receipt-{invoice_id}', daemon=True).start()
    return True, f'Receipt copy is on its way to {recipient}.'
