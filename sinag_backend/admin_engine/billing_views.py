"""School Admin & Platform Admin subscription billing, simulated checkout, and receipt endpoints."""
from django.core.exceptions import ValidationError
from django.core.validators import validate_email
from django.db import transaction
from django.shortcuts import get_object_or_404
from rest_framework import status
from rest_framework.response import Response
from rest_framework.views import APIView

from sinag_core.models import BillingInvoice, Class, School, SchoolSubscription, SinagUser
from .onboarding import IsOnboardingStaff
from .subscriptions import (
    PAYMENT_METHODS,
    SUBSCRIPTION_PLANS,
    _UNSET,
    activate_or_change_subscription,
    dispatch_invoice_email_async,
    get_or_create_school_subscription,
    get_plan_spec,
    school_usage_snapshot,
    serialize_invoice,
    serialize_subscription,
)
from .views import IsAdmin, admin_school


def _resolve_school(request):
    if request.user.is_superuser:
        school_id = request.query_params.get('school_id') or request.data.get('school_id')
        if school_id:
            return get_object_or_404(School, pk=school_id)
    return admin_school(request)


class SchoolBillingOverviewView(APIView):
    """GET /api/v1/admin/billing/ — current subscription, live usage meters, tiers, and invoice history."""
    permission_classes = [IsAdmin]

    def get(self, request):
        school = _resolve_school(request)
        if not school:
            return Response(
                {'error': 'Your admin account must be assigned to a school.'},
                status=status.HTTP_403_FORBIDDEN,
            )
        sub = get_or_create_school_subscription(school)
        usage = school_usage_snapshot(school)
        invoices = list(
            BillingInvoice.objects.filter(school=school)
            .select_related('school')
            .order_by('-issued_at')[:50]
        )
        return Response({
            'subscription': serialize_subscription(sub, usage=usage),
            'usage': usage,
            'plans': SUBSCRIPTION_PLANS,
            'payment_methods': PAYMENT_METHODS,
            'invoices': [serialize_invoice(inv) for inv in invoices],
        })


class SchoolBillingCheckoutView(APIView):
    """POST /api/v1/admin/billing/checkout/ — upgrade, change tier, or renew with simulated ₱0.00 billing + receipt."""
    permission_classes = [IsAdmin]

    def post(self, request):
        school = _resolve_school(request)
        if not school:
            return Response(
                {'error': 'Your admin account must be assigned to a school.'},
                status=status.HTTP_403_FORBIDDEN,
            )

        plan_tier = str(request.data.get('plan_tier') or '').strip().lower()
        try:
            plan = get_plan_spec(plan_tier)
        except ValueError as exc:
            return Response({'error': str(exc)}, status=status.HTTP_400_BAD_REQUEST)

        billing_contact_name = str(request.data.get('billing_contact_name') or '').strip()[:150]
        billing_email = str(request.data.get('billing_email') or request.user.email or '').strip().lower()
        billing_address = str(request.data.get('billing_address') or '').strip()[:255]
        billing_tin = str(request.data.get('billing_tin') or '').strip()[:64]
        payment_method = str(request.data.get('payment_method') or 'pilot_waiver').strip().lower()
        payment_reference = str(request.data.get('payment_reference') or '').strip()[:80]
        requested_tx = str(request.data.get('transaction_type') or '').strip().lower()

        if billing_email:
            try:
                validate_email(billing_email)
            except ValidationError:
                return Response({'error': 'Enter a valid billing email address.'}, status=status.HTTP_400_BAD_REQUEST)

        try:
            with transaction.atomic():
                School.objects.select_for_update().get(pk=school.pk)
                current_sub = get_or_create_school_subscription(school)
                if current_sub.status == SchoolSubscription.STATUS_SUSPENDED and not request.user.is_superuser:
                    return Response(
                        {'error': 'This school subscription is suspended. Contact SINAG Platform Support.'},
                        status=status.HTTP_403_FORBIDDEN,
                    )

                active_students = SinagUser.objects.filter(
                    school=school,
                    role=SinagUser.ROLE_STUDENT,
                    account_status__in=[SinagUser.STATUS_ACTIVE, SinagUser.STATUS_PENDING],
                ).count()
                active_classes = Class.objects.filter(teacher__school=school).count()

                if plan['max_students'] < active_students:
                    return Response(
                        {
                            'error': (
                                f"Cannot switch to {plan['name']} (max {plan['max_students']} active students) "
                                f"while {active_students} active/pending students are on your roster. "
                                'Archive inactive students first or choose a higher tier.'
                            )
                        },
                        status=status.HTTP_400_BAD_REQUEST,
                    )
                if plan['max_classes'] is not None and plan['max_classes'] < active_classes:
                    return Response(
                        {
                            'error': (
                                f"Cannot switch to {plan['name']} (max {plan['max_classes']} classes) "
                                f"while {active_classes} active classes exist. Choose a higher tier."
                            )
                        },
                        status=status.HTTP_400_BAD_REQUEST,
                    )

                if requested_tx in (BillingInvoice.TX_UPGRADE, BillingInvoice.TX_RENEWAL):
                    tx_type = requested_tx
                elif plan['id'] == current_sub.plan_tier:
                    tx_type = BillingInvoice.TX_RENEWAL
                else:
                    tx_type = BillingInvoice.TX_UPGRADE

                sub, invoice = activate_or_change_subscription(
                    school,
                    plan_tier=plan['id'],
                    initiated_by=request.user,
                    transaction_type=tx_type,
                    billing_contact_name=billing_contact_name or current_sub.billing_contact_name or school.name,
                    billing_email=billing_email or current_sub.billing_email,
                    billing_address=billing_address or current_sub.billing_address,
                    billing_tin=billing_tin if 'billing_tin' in request.data else current_sub.billing_tin,
                    payment_method=payment_method,
                    payment_reference=payment_reference,
                )
        except ValueError as exc:
            return Response({'error': str(exc)}, status=status.HTTP_400_BAD_REQUEST)

        email_sent, email_note = dispatch_invoice_email_async(invoice)
        return Response(
            {
                'message': f"Subscription updated to {plan['tier_label']} · {plan['name']}. Official receipt issued.",
                'subscription': serialize_subscription(sub, usage=school_usage_snapshot(school)),
                'invoice': serialize_invoice(invoice),
                'receipt_email_sent': email_sent,
                'receipt_email_note': email_note,
            },
            status=status.HTTP_201_CREATED,
        )


class ResendInvoiceEmailView(APIView):
    """POST /api/v1/admin/billing/invoices/<uuid:invoice_id>/resend/ — email a copy of an existing receipt."""
    permission_classes = [IsAdmin]

    def post(self, request, invoice_id):
        if request.user.is_superuser:
            invoice = get_object_or_404(BillingInvoice.objects.select_related('school'), pk=invoice_id)
        else:
            school = admin_school(request)
            if not school:
                return Response({'error': 'Your admin account must be assigned to a school.'}, status=403)
            invoice = get_object_or_404(BillingInvoice.objects.select_related('school'), pk=invoice_id, school=school)

        recipient = str(request.data.get('email') or invoice.billing_email or request.user.email or '').strip().lower()
        if not recipient:
            return Response({'error': 'Provide a recipient email address.'}, status=status.HTTP_400_BAD_REQUEST)
        try:
            validate_email(recipient)
        except ValidationError:
            return Response({'error': 'Enter a valid email address.'}, status=status.HTTP_400_BAD_REQUEST)

        email_sent, email_note = dispatch_invoice_email_async(invoice, recipient_override=recipient)
        return Response({
            'email_sent': email_sent,
            'note': email_note,
            'invoice': serialize_invoice(invoice),
        })


class PlatformManageSubscriptionView(APIView):
    """GET / PATCH /api/v1/admin/billing/schools/<uuid:school_id>/ — App Admin subscription inspection & overrides."""
    permission_classes = [IsOnboardingStaff]

    def get(self, request, school_id):
        school = get_object_or_404(School, pk=school_id)
        sub = get_or_create_school_subscription(school)
        usage = school_usage_snapshot(school)
        invoices = list(
            BillingInvoice.objects.filter(school=school)
            .select_related('school')
            .order_by('-issued_at')[:30]
        )
        return Response({
            'school': {
                'id': str(school.id),
                'name': school.name,
                'school_code': school.school_code,
                'region': school.region,
                'division': school.division,
            },
            'subscription': serialize_subscription(sub, usage=usage),
            'usage': usage,
            'plans': SUBSCRIPTION_PLANS,
            'invoices': [serialize_invoice(inv) for inv in invoices],
        })

    def patch(self, request, school_id):
        school = get_object_or_404(School, pk=school_id)
        current_sub = get_or_create_school_subscription(school)
        plan_tier = str(request.data.get('plan_tier') or current_sub.plan_tier).strip().lower()

        raw_status = request.data.get('status')
        if raw_status is not None and raw_status not in (
            SchoolSubscription.STATUS_ACTIVE,
            SchoolSubscription.STATUS_SUSPENDED,
        ):
            return Response({'error': 'Status must be active or suspended.'}, status=status.HTTP_400_BAD_REQUEST)

        def _parse_int(key, *, allow_none=False, default=_UNSET):
            if key not in request.data:
                return default
            val = request.data.get(key)
            if val is None or val == '':
                if allow_none:
                    return None
                return default
            try:
                return int(val)
            except (TypeError, ValueError):
                raise ValueError(f'{key} must be a whole number.')

        try:
            custom_max_students = _parse_int('max_students', allow_none=False, default=None)
            custom_monthly_ai = _parse_int('monthly_ai_limit', allow_none=False, default=None)
            custom_max_classes = _parse_int('max_classes', allow_none=True, default=_UNSET)
            valid_days = _parse_int('valid_days', allow_none=False, default=365)
            payment_ref = str(request.data.get('payment_reference') or 'PLATFORM-ADMIN-GRANT').strip()[:80]

            sub, invoice = activate_or_change_subscription(
                school,
                plan_tier=plan_tier,
                initiated_by=request.user,
                transaction_type=BillingInvoice.TX_ADMIN_GRANT,
                billing_contact_name=current_sub.billing_contact_name or school.name,
                billing_email=current_sub.billing_email,
                billing_address=current_sub.billing_address,
                billing_tin=current_sub.billing_tin,
                payment_method=current_sub.payment_method or 'pilot_waiver',
                payment_reference=payment_ref,
                custom_max_students=custom_max_students,
                custom_monthly_ai_limit=custom_monthly_ai,
                custom_max_classes=custom_max_classes,
                valid_days=valid_days,
                status_override=raw_status,
            )
        except ValueError as exc:
            return Response({'error': str(exc)}, status=status.HTTP_400_BAD_REQUEST)

        email_sent = False
        email_note = ''
        if request.data.get('send_email') is True and invoice.billing_email:
            email_sent, email_note = dispatch_invoice_email_async(invoice)

        return Response({
            'message': f'Updated subscription for {school.name}.',
            'subscription': serialize_subscription(sub, usage=school_usage_snapshot(school)),
            'invoice': serialize_invoice(invoice),
            'receipt_email_sent': email_sent,
            'receipt_email_note': email_note,
        })
