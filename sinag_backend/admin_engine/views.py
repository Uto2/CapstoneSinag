import uuid
import random
import string
import re
import secrets
import unicodedata

from django.shortcuts import get_object_or_404
from django.utils import timezone
from django.db.models import Count, Exists, Max, OuterRef, Q
from django.contrib.auth.password_validation import validate_password
from django.core.exceptions import ValidationError
from django.core.mail import EmailMultiAlternatives, send_mail
from django.template.loader import render_to_string
from django.conf import settings
from django.db import transaction
from rest_framework.views import APIView
from rest_framework.response import Response
from rest_framework import status, permissions

from sinag_core.models import (
    SinagUser, School, Skill, QuestLine, Problem,
    ScaffoldedStep, Hint, CurriculumDocument, DocumentEmbedding,
    UserMastery, Interaction, Enrollment, Class, TelemetryLog, AdminInvitation,
    SchoolSubscription, BillingInvoice,
)
from rag_engine.utils import get_embedding
from .pagination import wants_pagination, paginate_queryset, paginate_sequence, paginated_envelope
from .subscriptions import (
    PLAN_BY_ID,
    SubscriptionLimitError,
    assert_class_capacity,
    assert_student_seat_capacity,
    assert_subscription_writable,
    effective_subscription_status,
)


# ==============================================================================
# PERMISSION
# ==============================================================================

class IsAdmin(permissions.BasePermission):
    """Only Admins can access these views."""
    def has_permission(self, request, view):
        return request.user.is_authenticated and (request.user.role == 'admin' or request.user.is_superuser)


class IsAppAdmin(permissions.BasePermission):
    def has_permission(self, request, view):
        return request.user.is_authenticated and request.user.is_superuser


class CanViewSystemHealth(IsAppAdmin):
    """Allow platform superadmins (global scope) and school admins (school-scoped telemetry)."""
    def has_permission(self, request, view):
        if super().has_permission(request, view):
            return True
        return bool(
            request.user.is_authenticated
            and request.user.role == 'admin'
            and request.user.school_id
        )


def scoped_classes(user):
    if user.is_superuser:
        return Class.objects.all()
    return Class.objects.filter(teacher__school_id=user.school_id) if user.school_id else Class.objects.none()


def scoped_people(user):
    if user.is_superuser:
        return SinagUser.objects.all()
    return SinagUser.objects.filter(school_id=user.school_id) if user.school_id else SinagUser.objects.none()


def scoped_problems(user):
    if user.is_superuser:
        return Problem.objects.all()
    if not user.school_id:
        return Problem.objects.none()
    # Shared bank content remains accessible; class-linked content is scoped.
    return Problem.objects.filter(
        Q(quest__assignments__class_ref__teacher__school_id=user.school_id, quest__assignments__is_active=True)
        | Q(quest__assigned_class__isnull=True, quest__lesson_items__module__class_ref__teacher__school_id=user.school_id)
        | Q(quest__assigned_class__isnull=True, quest__lesson_items__isnull=True, quest__created_by__isnull=True, quest__is_shared=True)
        | Q(quest__assigned_class__isnull=True, quest__lesson_items__isnull=True, quest__created_by__school_id=user.school_id)
    ).distinct()


# ==============================================================================
# STATS — Dashboard KPI cards
# ==============================================================================

class AdminStatsView(APIView):
    """
    Returns KPI data for the Admin Main Dashboard.
    GET /api/v1/admin/stats/
    """
    permission_classes = [IsAdmin]

    def get(self, request):
        if not request.user.is_superuser and not request.user.school_id:
            return Response({'error': 'Your admin account must be assigned to a school.'}, status=403)
        from .insights import dashboard
        from api.insights import csv_response
        data = dashboard(request.user, request.query_params, scoped_people(request.user), scoped_problems(request.user))
        if request.query_params.get('export') == 'csv':
            return csv_response('sinag-activity.csv', ['Date', 'Distinct recorded active users', 'Scope', 'Period', 'Source'],
                [[row['date'], row['count'], data['scope'], data['period']['range'], data['definitions']['activity']] for row in data['dau_history']])
        return Response(data)


# ==============================================================================
# USER MANAGEMENT
# ==============================================================================

def admin_school(request):
    """Return the administrator's single school scope."""
    return request.user.school


def normalize_identifier(value):
    normalized = unicodedata.normalize('NFKD', value).encode('ascii', 'ignore').decode('ascii')
    return re.sub(r'[^a-z0-9]', '', normalized.lower())


def generate_teacher_identity():
    while True:
        teacher_id = f"{secrets.randbelow(1_000_000):06d}"
        username = f"edu-{teacher_id}"
        if not SinagUser.objects.filter(Q(username__iexact=username) | Q(teacher_id_number=teacher_id)).exists():
            return teacher_id, username


def generate_student_username(lrn):
    return f"LRN-{lrn}"


def generate_temporary_password(last_name):
    surname = normalize_identifier(last_name) or 'sinag'
    return f"{surname}-{secrets.randbelow(10_000):04d}"


def email_credentials(user, temporary_password):
    if not user.email:
        return False
    school_name = user.school.name if getattr(user, 'school', None) else 'SINAG Partner School'
    from api.email_branding import attach_brand_logo, get_logo_src
    portal_url = getattr(settings, 'ADMIN_WEB_URL', '').rstrip('/')
    logo_url = get_logo_src()
    context = {
        'first_name': (user.first_name or user.username or '').strip(),
        'full_name': (user.get_full_name() or user.username or '').strip(),
        'username': user.username,
        'teacher_id_number': getattr(user, 'teacher_id_number', '') or '',
        'temporary_password': temporary_password,
        'school_name': school_name,
        'intended_role': 'Teacher',
        'portal_url': portal_url,
        'logo_url': logo_url,
    }
    message = EmailMultiAlternatives(
        subject='Welcome to SINAG: Activate Your Teacher Account',
        body=render_to_string('admin_engine/email/teacher_welcome.txt', context),
        from_email=settings.DEFAULT_FROM_EMAIL,
        to=[user.email],
    )
    message.attach_alternative(render_to_string('admin_engine/email/teacher_welcome.html', context), 'text/html')
    attach_brand_logo(message)
    message.send(fail_silently=False)
    return True






    if False: (



    )
    return True


from django.core.validators import validate_email
from django.db import IntegrityError
import csv
import io


def validate_account(data):
    role = data.get('role', 'student')
    first = str(data.get('first_name', '')).strip()
    last = str(data.get('last_name', '')).strip()
    email = str(data.get('email', '')).strip().lower()
    lrn = str(data.get('lrn', data.get('id_number', ''))).strip()
    if role not in ('student', 'teacher'):
        raise ValueError('Role must be student or teacher.')
    if not first or not last or len(first) > 150 or len(last) > 150:
        raise ValueError('First and last names are required (maximum 150 characters each).')
    if len(email) > 254:
        raise ValueError('Email must be at most 254 characters.')
    try:
        validate_email(email)
    except ValidationError:
        raise ValueError('A valid email is required.')
    if SinagUser.objects.filter(email__iexact=email).exists():
        raise ValueError('Email already belongs to an account.')
    if role == 'student':
        if not re.fullmatch(r'[0-9]{12}', lrn):
            raise ValueError('LRN must contain exactly 12 digits. Format the spreadsheet column as Text and re-enter the LRN from the original roster. Scientific notation and rounded values cannot be imported.')
        if SinagUser.objects.filter(Q(student_id_number=lrn) | Q(username__iexact=f'LRN-{lrn}')).exists():
            raise ValueError('LRN already belongs to an account.')
    return dict(role=role, first_name=first, last_name=last, email=email, lrn=lrn)


def create_account(data, request, *, send_email=True):
    teacher_id, username = generate_teacher_identity() if data['role'] == 'teacher' else (None, f"LRN-{data['lrn']}")
    password = generate_temporary_password(data['last_name']) if teacher_id else f"sinag@{data['lrn'][-4:]}"
    user = SinagUser.objects.create_user(
        username=username, password=password, email=data['email'],
        first_name=data['first_name'], last_name=data['last_name'], role=data['role'],
        school=admin_school(request), student_id_number=data['lrn'] if not teacher_id else None,
        teacher_id_number=teacher_id, account_created_by=request.user,
        is_first_login=True, account_status=SinagUser.STATUS_PENDING, is_active=True,
        assigned_grade_levels=request.data.get('assigned_grades', []) if teacher_id else [],
    )
    delivered = email_credentials(user, password) if (teacher_id and send_email) else False
    result = dict(
        data,
        username=username,
        teacher_id_number=teacher_id,
        full_name=user.get_full_name(),
        school=user.school.name,
        credentials_delivered=delivered,
    )
    if not teacher_id:
        result['temporary_password'] = password
    return (result, user, password) if not send_email else result


def _dispatch_teacher_welcome_emails(batch):
    """Send welcome emails for bulk-provisioned teachers without blocking HTTP on live SMTP."""
    if not batch:
        return
    if settings.EMAIL_BACKEND != 'django.core.mail.backends.smtp.EmailBackend':
        for user_id, pwd in batch:
            user = SinagUser.objects.select_related('school').filter(pk=user_id).first()
            if user:
                try:
                    email_credentials(user, pwd)
                except Exception:
                    pass
        return

    import threading
    from django.db import close_old_connections

    def _worker():
        try:
            for user_id, pwd in batch:
                user = SinagUser.objects.select_related('school').filter(pk=user_id).first()
                if user:
                    try:
                        email_credentials(user, pwd)
                    except Exception:
                        pass
        finally:
            close_old_connections()

    threading.Thread(target=_worker, name='sinag-bulk-teacher-email', daemon=True).start()


class CreateUserView(APIView):
    permission_classes = [IsAdmin]

    def post(self, request):
        school = admin_school(request)
        if not school:
            return Response({'error': 'Your admin account must be assigned to a school.'}, status=403)
        try:
            with transaction.atomic():
                School.objects.select_for_update().get(pk=school.pk)
                data = validate_account(request.data)
                if data['role'] == 'student':
                    assert_student_seat_capacity(school, adding=1)
                else:
                    assert_subscription_writable(school)
                result = create_account(data, request)
        except SubscriptionLimitError:
            raise
        except ValueError as exc:
            return Response({'error': str(exc)}, status=400)
        except IntegrityError:
            return Response({'error': 'An account with these details already exists.'}, status=400)
        except Exception:
            return Response({'error': 'Account creation failed. Check teacher email delivery configuration.'}, status=502)
        return Response(result, status=201, headers={'Cache-Control': 'no-store'})


class BulkCreateUserView(APIView):
    permission_classes = [IsAdmin]

    def get(self, request):
        from django.http import HttpResponse
        from .roster import roster_template
        if not admin_school(request):
            return Response({'error': 'Your admin account must be assigned to a school.'}, status=403)
        role = str(request.query_params.get('role') or 'student').strip().lower()
        if role not in ('student', 'teacher'):
            return Response({'error': 'Role must be student or teacher.'}, status=400)
        filename = 'sinag_teacher_template.xlsx' if role == 'teacher' else 'sinag_student_template.xlsx'
        response = HttpResponse(
            roster_template(role=role),
            content_type='application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        )
        response['Content-Disposition'] = f'attachment; filename="{filename}"'
        return response

    def post(self, request):
        school = admin_school(request)
        uploaded = request.FILES.get('file')
        role = str(request.data.get('role') or 'student').strip().lower()
        if role not in ('student', 'teacher'):
            return Response({'error': 'Role must be student or teacher.'}, status=400)
        if not school:
            return Response({'error': 'Your admin account must be assigned to a school.'}, status=403)
        if not uploaded or uploaded.size > 2 * 1024 * 1024:
            return Response({'error': 'Upload an Excel or CSV file no larger than 2 MB.'}, status=400)
        is_teacher = role == 'teacher'
        max_rows = 500 if is_teacher else 1000
        entity = 'teachers' if is_teacher else 'students'
        try:
            from .roster import read_roster
            rows = read_roster(uploaded, role=role)
            if not rows or len(rows) > max_rows:
                raise ValueError(f'The file must contain between 1 and {max_rows} {entity}.')
            email_batch = []
            with transaction.atomic():
                School.objects.select_for_update().get(pk=school.pk)
                preview, errors, seen_lrns, seen_emails = [], [], set(), set()
                for number, row in enumerate(rows, 2):
                    try:
                        if None in row or any(value is None for value in row.values()):
                            col_word = 'three' if is_teacher else 'four'
                            raise ValueError(f'Every row must have exactly {col_word} columns.')
                        data = validate_account({**row, 'role': role})
                        if (not is_teacher and data['lrn'] in seen_lrns) or data['email'] in seen_emails:
                            raise ValueError(
                                'Duplicate email within this file.' if is_teacher else 'Duplicate LRN or email within this file.'
                            )
                        if not is_teacher:
                            seen_lrns.add(data['lrn'])
                        seen_emails.add(data['email'])
                        preview.append(dict(data, row=number))
                    except ValueError as exc:
                        errors.append({'row': number, 'error': str(exc)})
                if errors:
                    return Response({'error': 'Fix the listed rows before creating accounts.', 'errors': errors}, status=400)
                if request.data.get('preview') == 'true':
                    return Response({'students': preview, 'users': preview, 'role': role, 'count': len(preview)})
                if is_teacher:
                    assert_subscription_writable(school)
                    created = []
                    smtp_ready = (
                        settings.EMAIL_BACKEND != 'django.core.mail.backends.smtp.EmailBackend'
                        or bool(settings.EMAIL_HOST_USER and settings.EMAIL_HOST_PASSWORD)
                    )
                    for data in preview:
                        res, user_obj, temp_pwd = create_account(data, request, send_email=False)
                        res['credentials_delivered'] = smtp_ready
                        created.append(res)
                        if smtp_ready:
                            email_batch.append((user_obj.pk, temp_pwd))
                else:
                    assert_student_seat_capacity(school, adding=len(preview))
                    created = [create_account(data, request) for data in preview]
            if email_batch:
                _dispatch_teacher_welcome_emails(email_batch)
            return Response(
                {
                    'created_users': created,
                    'role': role,
                    'message': f'Created {len(created)} {role} account{"s" if len(created) != 1 else ""}.',
                },
                status=201,
                headers={'Cache-Control': 'no-store'},
            )
        except (ValueError, UnicodeDecodeError, csv.Error) as exc:
            return Response({'error': str(exc)}, status=400)
        except IntegrityError:
            return Response({'error': 'Account details changed during import. Preview the file again.'}, status=400)


class UserListView(APIView):
    """
    Lists users for the admin's school.
    Supports ?role=, ?status=, ?search=, ?sort=, ?dir=, and opt-in ?page=&page_size=.
    GET /api/v1/admin/users/
    """
    permission_classes = [IsAdmin]

    def get(self, request):
        role_filter = request.query_params.get('role')
        status_filter = request.query_params.get('status')
        search = request.query_params.get('search', '').strip()
        sort_key = request.query_params.get('sort', '').strip()
        sort_dir = request.query_params.get('dir', 'asc').strip().lower()
        school = admin_school(request)
        if not school:
            return Response({"error": "Your admin account must be assigned to a school."}, status=status.HTTP_403_FORBIDDEN)
        users = SinagUser.objects.filter(school=school).exclude(role='admin')
        if role_filter:
            users = users.filter(role=role_filter)
        if status_filter:
            if status_filter not in dict(SinagUser.STATUS_CHOICES):
                return Response({"error": "Invalid account status."}, status=status.HTTP_400_BAD_REQUEST)
            users = users.filter(account_status=status_filter)

        summary = None
        if wants_pagination(request):
            agg = users.aggregate(
                total=Count('id'),
                students=Count('id', filter=Q(role='student')),
                teachers=Count('id', filter=Q(role='teacher')),
                pending=Count('id', filter=Q(account_status=SinagUser.STATUS_PENDING)),
            )
            summary = {
                "total": agg['total'] or 0,
                "students": agg['students'] or 0,
                "teachers": agg['teachers'] or 0,
                "pending": agg['pending'] or 0,
            }

        if search:
            users = users.filter(
                Q(first_name__icontains=search) |
                Q(last_name__icontains=search) |
                Q(username__icontains=search) |
                Q(student_id_number__icontains=search) |
                Q(teacher_id_number__icontains=search) |
                Q(email__icontains=search)
            )

        prefix = '-' if sort_dir == 'desc' else ''
        sort_map = {
            'full_name': [f'{prefix}first_name', f'{prefix}last_name', '-date_joined'],
            'username': [f'{prefix}username', '-date_joined'],
            'role': [f'{prefix}role', 'first_name', 'last_name'],
            'student_id_number': [f'{prefix}student_id_number', f'{prefix}teacher_id_number'],
            'account_status': [f'{prefix}account_status', 'first_name', 'last_name'],
            'date_joined': [f'{prefix}date_joined'],
        }
        order_fields = sort_map.get(sort_key, ['-date_joined'])
        ordered = users.order_by(*order_fields)

        if wants_pagination(request):
            page_users, meta = paginate_queryset(ordered, request, default_page_size=20)
        else:
            page_users, meta = list(ordered), None

        data = [
            {
                "id": str(u.id),
                "username": u.username,
                "full_name": f"{u.first_name} {u.last_name}".strip(),
                "role": u.role,
                "email": u.email,
                "student_id_number": u.student_id_number,
                "teacher_id_number": u.teacher_id_number,
                "current_xp": u.current_xp,
                "date_joined": u.date_joined,
                "is_first_login": u.is_first_login,
                "is_active": u.is_active,
                "account_status": u.account_status,
            }
            for u in page_users
        ]

        if meta is not None:
            return Response(paginated_envelope(data, meta, summary=summary), status=status.HTTP_200_OK)
        return Response(data, status=status.HTTP_200_OK)


class UserArchiveView(APIView):
    """
    Archive or restore a user without deleting related history.
    """
    permission_classes = [IsAdmin]

    def patch(self, request, user_id):
        school = admin_school(request)
        if not school:
            return Response({"error": "Your admin account must be assigned to a school."}, status=status.HTTP_403_FORBIDDEN)
        user = get_object_or_404(SinagUser, id=user_id, school=school)
        if user.role == 'admin' or user.is_superuser:
            return Response({"error": "Admin accounts cannot be archived here."}, status=status.HTTP_403_FORBIDDEN)
        requested_status = request.data.get('status')
        allowed_statuses = [SinagUser.STATUS_ACTIVE, SinagUser.STATUS_INACTIVE, SinagUser.STATUS_ARCHIVED]
        if user.is_first_login:
            allowed_statuses.append(SinagUser.STATUS_PENDING)
        if requested_status not in allowed_statuses:
            return Response({"error": "Invalid status transition."}, status=status.HTTP_400_BAD_REQUEST)
        with transaction.atomic():
            School.objects.select_for_update().get(pk=school.pk)
            user = get_object_or_404(SinagUser.objects.select_for_update(), id=user_id, school=school)
            seated_statuses = {SinagUser.STATUS_ACTIVE, SinagUser.STATUS_PENDING}
            if (
                user.role == 'student'
                and user.account_status not in seated_statuses
                and requested_status in seated_statuses
            ):
                assert_student_seat_capacity(school, adding=1)
            user.account_status = requested_status
            user.is_active = requested_status in seated_statuses
            user.save(update_fields=['account_status', 'is_active'])
        return Response({"message": f"User status changed to {requested_status}.", "account_status": requested_status})


# ==============================================================================
# QUESTION BANK
# ==============================================================================

class QuestionBankListView(APIView):
    """
    Lists problems in the question bank with their steps.
    Supports ?search=, ?grade=, ?source=MANUAL|AI, ?sort=, and opt-in ?page=&page_size=.
    GET /api/v1/admin/problems/
    """
    permission_classes = [IsAdmin]

    def get(self, request):
        search = request.query_params.get('search', '').strip()
        grade = request.query_params.get('grade', '').strip()
        source = request.query_params.get('source', '').strip().upper()
        sort_key = request.query_params.get('sort', 'grade').strip().lower()

        base_qs = scoped_problems(request.user)
        summary = None
        if wants_pagination(request):
            summary = {"total_all": base_qs.count()}

        problems = base_qs.select_related('quest__skill').prefetch_related('steps__hints')

        if grade and grade.upper() != 'ALL':
            try:
                problems = problems.filter(quest__skill__grade_level=int(grade))
            except ValueError:
                pass
        if source == 'AI':
            problems = problems.filter(is_generated=True)
        elif source == 'MANUAL':
            problems = problems.filter(is_generated=False)
        if search:
            problems = problems.filter(
                Q(text__icontains=search) |
                Q(quest__name__icontains=search) |
                Q(quest__skill__name__icontains=search)
            )

        sort_map = {
            'newest': ['-id'],
            'grade_asc': ['quest__skill__grade_level', 'quest__skill__name', '-id'],
            'skill': ['quest__skill__name', 'quest__skill__grade_level', '-id'],
            'grade': ['-quest__skill__grade_level', 'quest__skill__name', '-id'],
        }
        ordered = problems.order_by(*sort_map.get(sort_key, ['-quest__skill__grade_level', '-id']))

        if wants_pagination(request):
            page_problems, meta = paginate_queryset(ordered, request, default_page_size=20)
        else:
            page_problems, meta = list(ordered), None

        data = [
            {
                "id": str(p.id),
                "text": p.text,
                "is_generated": p.is_generated,
                "quest_name": p.quest.name,
                "skill_name": p.quest.skill.name,
                "grade_level": p.quest.skill.grade_level,
                "steps": [
                    {
                        "id": str(s.id),
                        "order": s.step_order,
                        "expected_regex": s.expected_regex,
                        "xp_reward": s.xp_reward,
                        "hints_count": s.hints.count(),
                    }
                    for s in p.steps.all()
                ]
            }
            for p in page_problems
        ]

        if meta is not None:
            return Response(paginated_envelope(data, meta, summary=summary), status=status.HTTP_200_OK)
        return Response(data, status=status.HTTP_200_OK)


class QuestionBankCreateView(APIView):
    """
    Admin manually adds a new problem to the question bank.
    POST /api/v1/admin/problems/
    """
    permission_classes = [IsAdmin]

    @transaction.atomic
    def post(self, request):
        skill_id = request.data.get('skill_id')
        quest_name = request.data.get('quest_name')
        problem_text = request.data.get('problem_text')
        steps = request.data.get('steps', [])  # [{expected_regex, xp_reward}]

        from api.grading import validated_pattern, InvalidAnswerPattern
        if not isinstance(steps, list) or not steps or len(steps) > 100 or not all(isinstance(step, dict) for step in steps):
            return Response({'error': 'Provide 1 to 100 assessment steps.'}, status=400)
        try:
            for step in steps:
                validated_pattern(step.get('expected_regex', ''))
        except InvalidAnswerPattern as error:
            return Response({'error': str(error)}, status=400)
        if not all([skill_id, problem_text]):
            return Response({"error": "skill_id and problem_text are required."}, status=status.HTTP_400_BAD_REQUEST)

        try:
            skill = Skill.objects.get(id=skill_id)
        except Skill.DoesNotExist:
            return Response({"error": "Skill not found."}, status=status.HTTP_404_NOT_FOUND)
        if not request.user.is_superuser:
            from api.school_skills import is_skill_accessible_to_school
            school = admin_school(request)
            if not school or not is_skill_accessible_to_school(skill, school.pk):
                return Response({"error": "Skill not found."}, status=status.HTTP_404_NOT_FOUND)

        quest, _ = QuestLine.objects.filter(assigned_class__isnull=True, lesson_items__isnull=True, created_by__isnull=True, is_shared=True).get_or_create(
            skill=skill,
            name=quest_name or f"Manual Quest: {skill.name}"
        )

        problem = Problem.objects.create(
            quest=quest,
            text=problem_text,
            is_generated=False,  # Human-authored
            diagram_type=request.data.get('diagram_type', 'none'),
            diagram_data=request.data.get('diagram_data', ''),
            diagram_alt_text=request.data.get('diagram_alt_text', '')
        )

        for i, step_data in enumerate(steps):
            ScaffoldedStep.objects.create(
                problem=problem,
                skill=skill,
                step_order=i + 1,
                expected_regex=step_data.get('expected_regex', '.*'),
                xp_reward=step_data.get('xp_reward', 10),
                instruction=step_data.get('instruction', ''),
                step_type=step_data.get('step_type', 'text_input'),
                options=step_data.get('options', []),
                expected_display=step_data.get('expected_display', '')
            )

        return Response({"message": "Problem added to question bank.", "id": str(problem.id)}, status=status.HTTP_201_CREATED)


class QuestionBankDeleteView(APIView):
    """
    Admin deletes a problem from the question bank.
    DELETE /api/v1/admin/problems/<problem_id>/
    """
    permission_classes = [IsAdmin]

    def delete(self, request, problem_id):
        try:
            problem = scoped_problems(request.user).get(id=problem_id)
            problem.delete()
            return Response({"message": "Problem deleted."}, status=status.HTTP_200_OK)
        except Problem.DoesNotExist:
            return Response({"error": "Problem not found."}, status=status.HTTP_404_NOT_FOUND)


# ==============================================================================
# SKILLS / TOPICS
# ==============================================================================

class AdminSkillListView(APIView):
    """
    Manage DepEd-aligned and school-custom Skills/Topics.
    GET /api/v1/admin/skills/
    POST /api/v1/admin/skills/
    """
    permission_classes = [IsAdmin]

    def get(self, request):
        from sinag_core.curriculum_sequence import skill_curriculum_sort_key
        from api.school_skills import effective_skill_placement, visible_skills_for_school

        school = admin_school(request)
        if not request.user.is_superuser and not school:
            return Response({'error': 'Your admin account must be assigned to a school.'}, status=status.HTTP_403_FORBIDDEN)

        grade_level = request.query_params.get('grade_level')
        term_number = request.query_params.get('term_number')
        include_all = bool(request.user.is_superuser and school is None)

        skills = visible_skills_for_school(
            school.pk if school else None,
            grade_level=int(grade_level) if grade_level else None,
            term_number=int(term_number) if term_number else None,
            include_all_schools=include_all,
        )

        ordered_skills = sorted(
            skills,
            key=lambda s: (int(s.grade_level or 99),) + skill_curriculum_sort_key(s),
        )

        data = []
        for s in ordered_skills:
            bow = effective_skill_placement(s)
            data.append({
                'id': str(s.id),
                'name': s.name,
                'display_name': bow['display_name'] or s.name,
                'deped_code': s.deped_code,
                'domain': bow['domain'] or s.domain,
                'term_number': s.term_number,
                'grade_level': s.grade_level,
                'week_start': bow['week_start'],
                'week_end': bow['week_end'],
                'week_label': bow['week_label'],
                'is_custom': bool(s.school_id),
                'is_overridden': bool(getattr(s, '_school_override', None)),
            })
        return Response(data)

    def post(self, request):
        try:
            school = admin_school(request)
            if not request.user.is_superuser and not school:
                return Response({'error': 'Your admin account must be assigned to a school.'}, status=status.HTTP_403_FORBIDDEN)
            name = str(request.data.get('name') or '').strip()
            if not name:
                return Response({'error': 'Topic name is required.'}, status=status.HTTP_400_BAD_REQUEST)
            grade_level = int(request.data.get('grade_level', 7))
            term_number = int(request.data.get('term_number', 1))
            if grade_level not in (7, 8, 9, 10):
                return Response({'error': 'Grade level must be between 7 and 10.'}, status=status.HTTP_400_BAD_REQUEST)
            if term_number not in (1, 2, 3):
                return Response({'error': 'Trimester must be 1, 2, or 3.'}, status=status.HTTP_400_BAD_REQUEST)
            skill = Skill.objects.create(
                name=name[:100],
                deped_code=str(request.data.get('deped_code') or '').strip()[:50],
                domain=str(request.data.get('domain') or '').strip()[:80],
                term_number=term_number,
                grade_level=grade_level,
                school=school,
            )
            return Response(
                {
                    'id': str(skill.id),
                    'name': skill.name,
                    'deped_code': skill.deped_code,
                    'domain': skill.domain,
                    'term_number': skill.term_number,
                    'grade_level': skill.grade_level,
                    'is_custom': bool(skill.school_id),
                    'message': 'Topic created',
                },
                status=status.HTTP_201_CREATED,
            )
        except Exception as e:
            return Response({'error': str(e)}, status=status.HTTP_400_BAD_REQUEST)


class AdminSkillDetailView(APIView):
    """
    Update or delete a Skill/Topic.
    - School-custom topics are edited/deleted directly (only by their owning school).
    - Built-in DepEd topics (`school=None`) are editable/deletable per school via
      SchoolSkillOverride so one school's changes never leak to other schools.
    PATCH /api/v1/admin/skills/<id>/
    DELETE /api/v1/admin/skills/<id>/
    """
    permission_classes = [IsAdmin]

    def patch(self, request, skill_id):
        from sinag_core.models import SchoolSkillOverride
        school = admin_school(request)
        if not request.user.is_superuser and not school:
            return Response({'error': 'Your admin account must be assigned to a school.'}, status=status.HTTP_403_FORBIDDEN)
        skill = get_object_or_404(Skill, id=skill_id)
        if skill.school_id is not None and not (request.user.is_superuser and school is None):
            if school is None or skill.school_id != school.pk:
                return Response({'error': 'Topic not found.'}, status=status.HTTP_404_NOT_FOUND)

        updates = {}
        if 'name' in request.data:
            name = str(request.data.get('name') or '').strip()
            if not name:
                return Response({'error': 'Topic name cannot be empty.'}, status=status.HTTP_400_BAD_REQUEST)
            updates['name'] = name[:100]
        if 'deped_code' in request.data:
            updates['deped_code'] = str(request.data.get('deped_code') or '').strip()[:50]
        if 'domain' in request.data:
            from rest_framework import serializers
            updates['domain'] = serializers.CharField(max_length=80, allow_blank=True).run_validation(request.data['domain']).strip()
        if 'term_number' in request.data:
            term_number = int(request.data['term_number'])
            if term_number not in (1, 2, 3):
                return Response({'error': 'Trimester must be 1, 2, or 3.'}, status=status.HTTP_400_BAD_REQUEST)
            updates['term_number'] = term_number
        if 'grade_level' in request.data:
            grade_level = int(request.data['grade_level'])
            if grade_level not in (7, 8, 9, 10):
                return Response({'error': 'Grade level must be between 7 and 10.'}, status=status.HTTP_400_BAD_REQUEST)
            updates['grade_level'] = grade_level

        # Global DepEd topic edited by a school admin -> save a school-scoped override
        if skill.school_id is None and school is not None:
            ov, _ = SchoolSkillOverride.objects.get_or_create(school=school, skill=skill)
            for field, val in updates.items():
                setattr(ov, field, val)
            ov.is_hidden = False
            ov.save()
            return Response({'message': 'Topic updated successfully'})

        for field, val in updates.items():
            setattr(skill, field, val)
        skill.save()
        return Response({'message': 'Topic updated successfully'})

    def delete(self, request, skill_id):
        from sinag_core.models import ClassSkillPrerequisite, SchoolSkillOverride
        school = admin_school(request)
        if not request.user.is_superuser and not school:
            return Response({'error': 'Your admin account must be assigned to a school.'}, status=status.HTTP_403_FORBIDDEN)
        skill = get_object_or_404(Skill, id=skill_id)
        if skill.school_id is not None and not (request.user.is_superuser and school is None):
            if school is None or skill.school_id != school.pk:
                return Response({'error': 'Topic not found.'}, status=status.HTTP_404_NOT_FOUND)

        # Global DepEd topic deleted by a school admin -> hide ONLY for this school
        if skill.school_id is None and school is not None:
            in_use = ClassSkillPrerequisite.objects.filter(
                class_ref__teacher__school_id=school.pk,
            ).filter(Q(skill=skill) | Q(required_skill=skill)).exists()
            if in_use:
                return Response(
                    {'error': 'This skill is used by protected learning records or prerequisite rules. Update the dependencies before deleting it.'},
                    status=409,
                )
            SchoolSkillOverride.objects.update_or_create(
                school=school,
                skill=skill,
                defaults={'is_hidden': True},
            )
            return Response({'message': 'Topic deleted successfully'})

        from django.db.models.deletion import ProtectedError
        try:
            skill.delete()
        except ProtectedError:
            return Response({'error': 'This skill is used by protected learning records or prerequisite rules. Update the dependencies before deleting it.'}, status=409)
        return Response({'message': 'Topic deleted successfully'})


# ==============================================================================
# CURRICULUM MANAGEMENT
# ==============================================================================

class CurriculumListView(APIView):
    """
    Lists curriculum documents loaded into the RAG system using SQL GROUP BY.
    Supports ?search=, ?grade=, ?domain=, ?sort= (newest|oldest|grade|filename|chunks),
    and opt-in ?page=&page_size=.
    GET /api/v1/admin/curriculum/
    """
    permission_classes = [IsAdmin]

    def get(self, request):
        search = request.query_params.get('search', '').strip().lower()
        grade_filter = request.query_params.get('grade', '').strip()
        domain_filter = request.query_params.get('domain', '').strip()
        sort_key = request.query_params.get('sort', 'newest').strip().lower()

        grouped_rows = list(
            CurriculumDocument.objects
            .values('source_filename', 'grade_level', 'domain')
            .annotate(chunks=Count('id'), uploaded_at=Max('uploaded_at'))
            .order_by('grade_level', 'source_filename')
        )

        # Merge any filename that appears across rows cleanly (one entry per source_filename)
        merged = {}
        for row in grouped_rows:
            key = row['source_filename']
            if key not in merged:
                merged[key] = {
                    "filename": key,
                    "grade_level": row['grade_level'],
                    "domain": row['domain'] or '',
                    "chunks": row['chunks'],
                    "uploaded_at": row['uploaded_at'],
                }
            else:
                merged[key]["chunks"] += row['chunks']
                if row['uploaded_at'] and (
                    not merged[key]["uploaded_at"] or row['uploaded_at'] > merged[key]["uploaded_at"]
                ):
                    merged[key]["uploaded_at"] = row['uploaded_at']

        all_docs = list(merged.values())

        def _grade_num(doc):
            cleaned = str(doc['grade_level']).removeprefix('Grade ').strip()
            return int(cleaned) if cleaned.isdigit() else 99

        def _uploaded_ts(doc):
            dt = doc.get('uploaded_at')
            return dt.timestamp() if dt else 0.0

        if sort_key == 'oldest':
            all_docs.sort(key=lambda d: (_uploaded_ts(d), d['filename'].lower()))
        elif sort_key == 'grade':
            all_docs.sort(key=lambda d: (_grade_num(d), d['domain'].lower(), d['filename'].lower()))
        elif sort_key == 'filename':
            all_docs.sort(key=lambda d: d['filename'].lower())
        elif sort_key == 'chunks':
            all_docs.sort(key=lambda d: (-d['chunks'], d['filename'].lower()))
        else:
            # Default: newest uploaded first
            all_docs.sort(key=lambda d: (-_uploaded_ts(d), d['filename'].lower()))

        summary = {
            "total_docs": len(all_docs),
            "total_chunks": sum(d["chunks"] for d in all_docs),
            "grade_count": len({str(d["grade_level"]).removeprefix("Grade ").strip() for d in all_docs if d["grade_level"]}),
            "domains": sorted({d["domain"] for d in all_docs if d["domain"]}),
        }

        filtered = all_docs
        if grade_filter and grade_filter.upper() != 'ALL':
            clean_g = grade_filter.removeprefix('Grade ').strip()
            filtered = [d for d in filtered if str(d['grade_level']).removeprefix('Grade ').strip() == clean_g]
        if domain_filter and domain_filter.upper() != 'ALL':
            filtered = [d for d in filtered if d['domain'].lower() == domain_filter.lower()]
        if search:
            filtered = [
                d for d in filtered
                if search in d['filename'].lower() or search in d['domain'].lower()
            ]

        if wants_pagination(request):
            page_docs, meta = paginate_sequence(filtered, request, default_page_size=10)
            return Response(paginated_envelope(page_docs, meta, summary=summary), status=status.HTTP_200_OK)

        return Response(filtered, status=status.HTTP_200_OK)


class CurriculumUploadView(APIView):
    """
    Admin uploads a PDF/text curriculum document to the RAG knowledge base.
    POST /api/v1/admin/curriculum/upload/
    Accepts: multipart/form-data with 'file' and 'grade_level'
    """
    permission_classes = [IsAdmin]

    def post(self, request):
        uploaded_file = request.FILES.get('file')
        grade_level = request.data.get('grade_level')

        if not uploaded_file or not grade_level:
            return Response({"error": "file and grade_level are required."}, status=status.HTTP_400_BAD_REQUEST)

        # Read and chunk the content
        filename = uploaded_file.name
        content = ""
        
        if filename.lower().endswith('.pdf'):
            try:
                import PyPDF2
                pdf_reader = PyPDF2.PdfReader(uploaded_file)
                for page in pdf_reader.pages:
                    text = page.extract_text()
                    if text:
                        content += text + "\n"
            except ImportError:
                return Response({"error": "PyPDF2 is not installed on the server. Please install it to parse PDFs."}, status=status.HTTP_500_INTERNAL_SERVER_ERROR)
            except Exception as e:
                return Response({"error": f"Failed to parse PDF: {str(e)}"}, status=status.HTTP_400_BAD_REQUEST)
        else:
            content = uploaded_file.read().decode('utf-8', errors='ignore')

        from rag_engine.utils import ingest_text_to_db
        try:
            saved_chunks = ingest_text_to_db(
                filename=filename,
                grade_level=str(grade_level),
                text_content=content,
                domain=request.data.get('domain', '')
            )
        except Exception:
            return Response({"error": "Curriculum indexing failed. Check the grade/domain and embedding provider configuration, then retry. Existing indexed content was retained."}, status=status.HTTP_503_SERVICE_UNAVAILABLE)

        return Response({
            "message": f"Curriculum uploaded successfully. {saved_chunks} chunks indexed.",
            "filename": filename,
            "grade_level": grade_level,
            "chunks": saved_chunks,
        }, status=status.HTTP_201_CREATED)

class CurriculumDetailView(APIView):
    """
    CRUD for a specific curriculum document by filename.
    GET /api/v1/admin/curriculum/<filename>/
    PUT /api/v1/admin/curriculum/<filename>/
    DELETE /api/v1/admin/curriculum/<filename>/
    """
    permission_classes = [IsAdmin]

    def get(self, request, filename):
        chunks = CurriculumDocument.objects.filter(source_filename=filename).order_by('chunk_index')
        if not chunks.exists():
            return Response({"error": "Document not found"}, status=status.HTTP_404_NOT_FOUND)
        
        # Reconstruct the full text
        full_text = "\n".join(chunk.content for chunk in chunks)
        grade_level = chunks.first().grade_level
        
        return Response({
            "filename": filename,
            "grade_level": grade_level,
            "domain": chunks.first().domain,
            "content": full_text
        })

    def put(self, request, filename):
        content = request.data.get('content')
        grade_level = request.data.get('grade_level')
        
        if content is None or grade_level is None:
            return Response({"error": "content and grade_level are required."}, status=status.HTTP_400_BAD_REQUEST)
            
        from rag_engine.utils import ingest_text_to_db
        try:
            saved_chunks = ingest_text_to_db(
                filename=filename,
                grade_level=str(grade_level),
                text_content=content,
                domain=request.data.get('domain', CurriculumDocument.objects.filter(source_filename=filename).values_list('domain', flat=True).first() or '')
            )
        except Exception:
            return Response({"error": "Curriculum re-indexing failed. Check the grade/domain and embedding provider configuration, then retry. Existing indexed content was retained."}, status=status.HTTP_503_SERVICE_UNAVAILABLE)

        return Response({
            "message": f"Document updated successfully. {saved_chunks} chunks re-indexed.",
            "filename": filename
        }, status=status.HTTP_200_OK)

    def delete(self, request, filename):
        deleted, _ = CurriculumDocument.objects.filter(source_filename=filename).delete()
        if deleted == 0:
            return Response({"error": "Document not found"}, status=status.HTTP_404_NOT_FOUND)
        return Response({"message": f"Deleted {filename} successfully."}, status=status.HTTP_200_OK)
# ==============================================================================
# SCHOOLS
# ==============================================================================

class SchoolListView(APIView):
    def _app_admin_schools(self, request):
        search = request.query_params.get('search', '').strip()
        sort_key = request.query_params.get('sort', 'name').strip().lower()
        onboarded_only = request.query_params.get('onboarded_only', '').strip().lower() in ('1', 'true', 'yes')

        accepted_invite_subq = AdminInvitation.objects.filter(school=OuterRef('pk'), used_at__isnull=False)
        schools_qs = School.objects.annotate(
            admin_count=Count('users', filter=Q(users__role='admin', users__is_active=True), distinct=True),
            teacher_count=Count('users', filter=Q(users__role='teacher', users__account_status=SinagUser.STATUS_ACTIVE), distinct=True),
            student_count=Count('users', filter=Q(users__role='student', users__account_status=SinagUser.STATUS_ACTIVE), distinct=True),
            class_count=Count('users__classes_taught', distinct=True),
            has_accepted_invite=Exists(accepted_invite_subq),
        )

        summary = None
        if wants_pagination(request):
            onboarded_total = schools_qs.filter(admin_count__gt=0, has_accepted_invite=True).count()
            summary = {
                "onboarded_schools": onboarded_total,
                "total_schools": School.objects.count(),
            }

        if onboarded_only:
            schools_qs = schools_qs.filter(admin_count__gt=0, has_accepted_invite=True)
        if search:
            schools_qs = schools_qs.filter(
                Q(name__icontains=search) |
                Q(school_code__icontains=search) |
                Q(region__icontains=search)
            )

        sort_map = {
            'newest': ['-created_at', 'name'],
            'students': ['-student_count', 'name'],
            'name': ['name'],
        }
        ordered = schools_qs.order_by(*sort_map.get(sort_key, ['name']))

        if wants_pagination(request):
            page_schools, meta = paginate_queryset(ordered, request, default_page_size=15)
        else:
            page_schools, meta = list(ordered), None

        school_ids = [s.id for s in page_schools]
        emails_by_school = {}
        subs_by_school = {}
        ai_mtd_by_school = {}
        seated_students_by_school = {}
        invoices_by_school = {}
        if school_ids:
            for sid, email in SinagUser.objects.filter(
                school_id__in=school_ids, role='admin', is_active=True
            ).values_list('school_id', 'email'):
                if email:
                    emails_by_school.setdefault(sid, []).append(email)
            for sub in SchoolSubscription.objects.filter(school_id__in=school_ids):
                subs_by_school[sub.school_id] = sub
            month_start = timezone.now().replace(day=1, hour=0, minute=0, second=0, microsecond=0)
            for row in TelemetryLog.objects.filter(
                school_id__in=school_ids, is_success=True, timestamp__gte=month_start
            ).values('school_id').annotate(c=Count('id')):
                ai_mtd_by_school[row['school_id']] = row['c']
            for row in SinagUser.objects.filter(
                school_id__in=school_ids,
                role=SinagUser.ROLE_STUDENT,
                account_status__in=[SinagUser.STATUS_ACTIVE, SinagUser.STATUS_PENDING],
            ).values('school_id').annotate(c=Count('id')):
                seated_students_by_school[row['school_id']] = row['c']
            for row in BillingInvoice.objects.filter(school_id__in=school_ids).values('school_id').annotate(c=Count('id')):
                invoices_by_school[row['school_id']] = row['c']

        def _sub_summary(school_obj):
            sub = subs_by_school.get(school_obj.id)
            if not sub:
                starter = PLAN_BY_ID[SchoolSubscription.TIER_STARTER]
                return {
                    'plan_tier': starter['id'],
                    'plan_display': f"{starter['tier_label']} · {starter['name']}",
                    'status': SchoolSubscription.STATUS_ACTIVE,
                    'max_students': starter['max_students'],
                    'monthly_ai_limit': starter['monthly_ai_limit'],
                    'max_classes': starter['max_classes'],
                    'active_students': seated_students_by_school.get(school_obj.id, 0),
                    'ai_requests_mtd': ai_mtd_by_school.get(school_obj.id, 0),
                    'valid_until': None,
                    'invoice_count': invoices_by_school.get(school_obj.id, 0),
                }
            plan = PLAN_BY_ID.get(sub.plan_tier, PLAN_BY_ID[SchoolSubscription.TIER_STARTER])
            return {
                'plan_tier': sub.plan_tier,
                'plan_display': f"{plan['tier_label']} · {plan['name']}",
                'status': effective_subscription_status(sub),
                'raw_status': sub.status,
                'max_students': sub.max_students,
                'monthly_ai_limit': sub.monthly_ai_limit,
                'max_classes': sub.max_classes,
                'active_students': seated_students_by_school.get(school_obj.id, 0),
                'ai_requests_mtd': ai_mtd_by_school.get(school_obj.id, 0),
                'valid_until': sub.valid_until.isoformat() if sub.valid_until else None,
                'invoice_count': invoices_by_school.get(school_obj.id, 0),
            }

        data = [
            {
                "id": str(s.id),
                "name": s.name,
                "school_code": s.school_code,
                "region": s.region,
                "division": s.division,
                "created_at": s.created_at.isoformat() if s.created_at else None,
                "admin_count": s.admin_count,
                "invitation_accepted": bool(s.admin_count > 0 and s.has_accepted_invite),
                "admin_emails": emails_by_school.get(s.id, []),
                "teacher_count": s.teacher_count,
                "student_count": s.student_count,
                "class_count": s.class_count,
                "subscription": _sub_summary(s),
            }
            for s in page_schools
        ]

        if meta is not None:
            return Response(paginated_envelope(data, meta, summary=summary), status=status.HTTP_200_OK)
        return Response(data, status=status.HTTP_200_OK)

    def dispatch(self, request, *args, **kwargs):
        self.args = args
        self.kwargs = kwargs
        request = self.initialize_request(request, *args, **kwargs)
        self.request = request
        self.headers = self.default_response_headers
        try:
            self.initial(request, *args, **kwargs)
            if request.method.lower() == 'get' and request.user.is_authenticated and request.user.is_superuser:
                response = self._app_admin_schools(request)
            else:
                handler = getattr(self, request.method.lower(), self.http_method_not_allowed)
                response = handler(request, *args, **kwargs)
        except Exception as exc:
            response = self.handle_exception(exc)
        self.response = self.finalize_response(request, response, *args, **kwargs)
        return self.response
    """
    Lists all schools (for the Create User dropdown or App Admin directory).
    GET /api/v1/admin/schools/
    """
    permission_classes = [IsAdmin]

    def get(self, request):
        school = admin_school(request)
        if not school:
            return Response({"error": "Your admin account must be assigned to a school."}, status=status.HTTP_403_FORBIDDEN)
        return Response([{
            "id": str(school.id), "name": school.name,
            "school_code": school.school_code, "region": school.region,
        }], status=status.HTTP_200_OK)


class SchoolCreateView(APIView):
    """
    Admin adds a new school.
    POST /api/v1/admin/schools/
    """
    permission_classes = [IsAdmin]

    def post(self, request):
        name = request.data.get('name', '').strip()
        school_code = request.data.get('school_code', '').strip().upper()
        region = request.data.get('region', '').strip()

        if not all([name, school_code, region]):
            return Response({"error": "name, school_code, and region are required."}, status=status.HTTP_400_BAD_REQUEST)

        if School.objects.filter(school_code=school_code).exists():
            return Response({"error": f"School code '{school_code}' already exists."}, status=status.HTTP_400_BAD_REQUEST)

        school = School.objects.create(name=name, school_code=school_code, region=region)
        return Response({"message": "School created.", "id": str(school.id), "school_code": school_code}, status=status.HTTP_201_CREATED)


# ==============================================================================
# SYSTEM HEALTH
# ==============================================================================

class SystemHealthView(APIView):
    """
    Observed backend/database access and historical telemetry, not live AI probes.
    GET /api/v1/admin/health/
    """
    permission_classes = [CanViewSystemHealth]

    def get(self, request):
        from api.insights import Period
        from .insights import telemetry_summary
        is_platform = bool(request.user.is_superuser)
        access_scope = 'platform_admin' if is_platform else 'school_admin'
        telemetry_qs = TelemetryLog.objects.all() if is_platform else TelemetryLog.objects.filter(school_id=request.user.school_id)
        interaction_qs = Interaction.objects.all() if is_platform else Interaction.objects.filter(user__school_id=request.user.school_id)

        period = Period(request.query_params, '24H')
        telemetry = telemetry_summary(telemetry_qs, period)
        month = Period({'start': timezone.localdate().replace(day=1).isoformat(), 'end': timezone.localdate().isoformat()})
        month_telemetry = telemetry_summary(telemetry_qs, month)
        if request.query_params.get('export') == 'csv':
            from api.insights import csv_response
            return csv_response('sinag-ai-telemetry.csv', ['Date', 'Recorded requests', 'Successful parsed outputs', 'p95 latency ms', 'Recorded tokens', 'Scope', 'Period'],
                [[row['date'], row['requests'], row['successes'], row['latency_p95_ms'], row['tokens'],
                  access_scope, period.label] for row in telemetry['daily']])
        today = timezone.localdate()
        total_interactions_today = interaction_qs.filter(timestamp__date=today).count()
        total_interactions = interaction_qs.count()
        total_embeddings = DocumentEmbedding.objects.count()

        # Aggregate Telemetry Logs
        # Fetch up to 100 recent logs to build a timeseries (e.g. grouped by hour or just a sequence)
        recent_logs = list(period.filter(telemetry_qs, 'timestamp').order_by('-timestamp')[:100])
        avg_latency = None
        latency_history = []
        throughput_history = []
        
        if recent_logs:
            avg_latency = sum(log.latency_ms for log in recent_logs) / len(recent_logs)
            
            # Simple grouping by 10 logs per data point for chart
            chunk_size = 10
            for i in range(0, len(recent_logs), chunk_size):
                chunk = recent_logs[i:i+chunk_size]
                chunk_avg_lat = sum(l.latency_ms for l in chunk) / len(chunk)
                chunk_tokens = sum(l.token_count for l in chunk)
                latency_history.insert(0, round(chunk_avg_lat))
                throughput_history.insert(0, chunk_tokens)

        avg_latency_ms = telemetry['latency_average_ms']
        if avg_latency_ms is None:
            avg_latency_ms = month_telemetry['latency_average_ms']
        if avg_latency_ms is None:
            fallback_latencies = list(
                telemetry_qs.filter(latency_ms__gte=0).order_by('-timestamp').values_list('latency_ms', flat=True)[:50]
            )
            if fallback_latencies:
                avg_latency_ms = sum(fallback_latencies) / len(fallback_latencies)

        return Response({
            "status": "healthy",
            "checked_at": timezone.now().isoformat(),
            "access_scope": access_scope,
            "services": {
                "django": {"status": "online", "detail": "This authenticated backend request succeeded."},
                "database": {"status": "online", "detail": "Database queries for this request succeeded."},
                "gemini": {"status": "unavailable", "detail": "Live provider connectivity is not measured by this endpoint."},
                "rag": {"status": "unavailable", "detail": "Document counts do not verify retrieval or generation readiness."},
                "bkt": {"status": "unavailable", "detail": "No runtime engine health check is configured."},
            },
            "interactions_today": total_interactions_today,
            "total_interactions": total_interactions,
            "total_embeddings": total_embeddings,
            "total_curriculum_chunks": CurriculumDocument.objects.count(),
            
            "gemini_avg_latency_ms": round(avg_latency_ms) if avg_latency_ms is not None else None,
            "rag_requests_per_min": None,
            "db_cpu_load_pct": None,
            "estimated_api_cost_mtd": month_telemetry['estimated_cost_usd'],
            "telemetry": telemetry, "month_telemetry": month_telemetry,
            "telemetry_samples": [{"timestamp": log.timestamp.isoformat(), "latency_ms": log.latency_ms,
                "token_count": log.token_count, "is_success": log.is_success} for log in reversed(recent_logs)],
            "latency_history": latency_history[-7:],
            "throughput_history": throughput_history[-7:],
        })


# ==============================================================================
# CLASS & SECTION MANAGEMENT
# ==============================================================================

class ClassListView(APIView):
    """
    GET /api/v1/admin/classes/  — supports ?search= filtering
    POST /api/v1/admin/classes/
    """
    permission_classes = [IsAdmin]

    def get(self, request):
        search = request.query_params.get('search', '').strip()
        classes = scoped_classes(request.user).select_related('teacher')
        if search:
            classes = classes.filter(
                Q(name__icontains=search) |
                Q(invite_code__icontains=search) |
                Q(teacher__first_name__icontains=search) |
                Q(teacher__last_name__icontains=search)
            )
        data = []
        for c in classes:
            student_count = c.enrollments.count()
            data.append({
                "id": str(c.id),
                "name": c.name,
                "grade_level": c.grade_level,
                "teacher_name": c.teacher.first_name + " " + c.teacher.last_name if c.teacher else "No Teacher",
                "invite_code": c.invite_code,
                "student_count": student_count
            })
        return Response(data)

    def post(self, request):
        name = request.data.get('name')
        grade_level = request.data.get('grade_level')
        teacher_id = request.data.get('teacher_id')

        if not all([name, grade_level, teacher_id]):
            return Response({"error": "name, grade_level, and teacher_id are required"}, status=status.HTTP_400_BAD_REQUEST)
        
        teacher = get_object_or_404(scoped_people(request.user), id=teacher_id, role='teacher')

        import random, string
        with transaction.atomic():
            if teacher.school_id:
                School.objects.select_for_update().get(pk=teacher.school_id)
                assert_class_capacity(teacher.school, adding=1)
            invite_code = ''.join(random.choices(string.ascii_uppercase + string.digits, k=6))
            new_class = Class.objects.create(
                name=name,
                grade_level=grade_level,
                teacher=teacher,
                invite_code=invite_code
            )
        return Response({"message": "Class created", "id": str(new_class.id)}, status=status.HTTP_201_CREATED)


class EnrollStudentView(APIView):
    """
    POST /api/v1/admin/classes/enroll/
    """
    permission_classes = [IsAdmin]
    
    @transaction.atomic
    def post(self, request):
        class_id = request.data.get('class_id')
        student_ids = request.data.get('student_ids', [])
        
        if not class_id or not isinstance(student_ids, list) or not student_ids:
            return Response({"error": "class_id and student_ids are required"}, status=status.HTTP_400_BAD_REQUEST)
            
        target_class = get_object_or_404(scoped_classes(request.user), id=class_id)
        students = list(scoped_people(request.user).select_for_update().filter(id__in=student_ids, role='student').order_by('pk'))
        if {str(student.pk) for student in students} != {str(pk) for pk in student_ids}:
            return Response({'error': 'One or more students are invalid or belong to another school.'}, status=400)
        if Enrollment.objects.filter(student__in=students).exclude(enrolled_class=target_class).exists():
            return Response({'error': 'A selected student is already enrolled in another class. Remove them from their current class before enrolling them here.'}, status=400)
        
        enrolled_count = 0
        for student in students:
            # Check if already enrolled
            if not Enrollment.objects.filter(enrolled_class=target_class, student=student).exists():
                Enrollment.objects.create(enrolled_class=target_class, student=student)
                enrolled_count += 1
                
        return Response({"message": f"Successfully enrolled {enrolled_count} students."}, status=status.HTTP_200_OK)


# ==============================================================================
# ANALYTICS & MASTERY
# ==============================================================================

class StudentMasteryView(APIView):
    """
    GET /api/v1/admin/analytics/mastery/
    Returns a pivot-ready dataset of all students and their mastery of skills.
    """
    permission_classes = [IsAdmin]

    def get(self, request):
        if not request.user.is_superuser and not request.user.school_id:
            return Response({'error': 'Your admin account must be assigned to a school.'}, status=403)
        from .insights import mastery_insights, mastery_csv
        data = mastery_insights(request.user, scoped_people(request.user), request.query_params)
        return mastery_csv(data) if request.query_params.get('export') == 'csv' else Response(data)


# ==============================================================================
# CRUD DETAIL/UPDATE VIEWS
# ==============================================================================

class UserDetailUpdateView(APIView):
    """
    GET /api/v1/admin/users/<uuid>/
    PUT /api/v1/admin/users/<uuid>/
    """
    permission_classes = [IsAdmin]

    def get(self, request, user_id):
        school = admin_school(request)
        if not school:
            return Response({"error": "Your admin account must be assigned to a school."}, status=status.HTTP_403_FORBIDDEN)
        user = get_object_or_404(SinagUser, id=user_id, school=school)
        data = {
            "id": str(user.id),
            "username": user.username,
            "first_name": user.first_name,
            "last_name": user.last_name,
            "role": user.role,
            "email": user.email,
            "student_id_number": user.student_id_number,
            "teacher_id_number": user.teacher_id_number,
            "school_name": user.school.name if user.school else "Unassigned",
            "current_xp": user.current_xp,
            "login_streak": user.login_streak,
            "date_joined": user.date_joined,
            "is_active": user.is_active,
            "account_status": user.account_status,
        }
        return Response(data)

    def put(self, request, user_id):
        school = admin_school(request)
        if not school:
            return Response({"error": "Your admin account must be assigned to a school."}, status=status.HTTP_403_FORBIDDEN)
        user = get_object_or_404(SinagUser, id=user_id, school=school)
        seated_statuses = {SinagUser.STATUS_ACTIVE, SinagUser.STATUS_PENDING}
        was_seated_student = user.role == 'student' and user.account_status in seated_statuses
        user.first_name = request.data.get('first_name', user.first_name)
        user.last_name = request.data.get('last_name', user.last_name)
        requested_role = request.data.get('role', user.role)
        if requested_role not in ['student', 'teacher']:
            return Response({"error": "role must be student or teacher."}, status=status.HTTP_400_BAD_REQUEST)
        user.role = requested_role
        user.student_id_number = request.data.get('student_id_number', user.student_id_number)
        email = request.data.get('email', user.email).strip()
        if 'email' in request.data or requested_role == 'teacher':
            try:
                validate_email(email)
            except ValidationError:
                return Response({'error': 'A valid email is required.'}, status=400)
        if email and SinagUser.objects.filter(email__iexact=email).exclude(pk=user.pk).exists():
            return Response({"error": "An account with this email already exists."}, status=status.HTTP_400_BAD_REQUEST)
        if requested_role == 'student' and user.student_id_number and SinagUser.objects.filter(
            school=school, role='student', student_id_number__iexact=user.student_id_number
        ).exclude(pk=user.pk).exists():
            return Response({"error": "This LRN / Student ID already exists in your school."}, status=status.HTTP_400_BAD_REQUEST)
        user.email = email

        requested_status = request.data.get('account_status')
        if requested_status is not None:
            allowed_statuses = {
                SinagUser.STATUS_ACTIVE,
                SinagUser.STATUS_PENDING,
                SinagUser.STATUS_INACTIVE,
                SinagUser.STATUS_ARCHIVED,
            }
            if requested_status not in allowed_statuses:
                return Response({"error": "Invalid account status."}, status=status.HTTP_400_BAD_REQUEST)
            if requested_status == SinagUser.STATUS_PENDING and not user.is_first_login:
                return Response({"error": "Pending is only valid for accounts awaiting their first password change."}, status=status.HTTP_400_BAD_REQUEST)
            user.account_status = requested_status
            user.is_active = requested_status in {SinagUser.STATUS_ACTIVE, SinagUser.STATUS_PENDING}

        new_password = request.data.get('new_password', '')
        if new_password:
            try:
                validate_password(new_password, user=user)
            except ValidationError as exc:
                return Response({"new_password": list(exc.messages)}, status=status.HTTP_400_BAD_REQUEST)
            user.set_password(new_password)
            user.is_first_login = True
            user.account_status = SinagUser.STATUS_PENDING
            user.is_active = True

        will_be_seated_student = user.role == 'student' and user.account_status in seated_statuses
        with transaction.atomic():
            if will_be_seated_student and not was_seated_student:
                School.objects.select_for_update().get(pk=school.pk)
                assert_student_seat_capacity(school, adding=1)
            user.save()
        return Response({"message": "User updated successfully"})


class ProblemDetailUpdateView(APIView):
    """
    GET /api/v1/admin/problems/<uuid>/
    PUT /api/v1/admin/problems/<uuid>/
    """
    permission_classes = [IsAdmin]

    def get(self, request, problem_id):
        problem = get_object_or_404(scoped_problems(request.user), id=problem_id)
        steps = ScaffoldedStep.objects.filter(problem=problem).order_by('step_order')
        
        data = {
            "id": str(problem.id),
            "text": problem.text,
            "quest_name": problem.quest.name if problem.quest else "N/A",
            "skill_name": problem.quest.skill.name if problem.quest and problem.quest.skill else "N/A",
            "is_generated": problem.is_generated,
            "steps": [{
                "id": str(s.id),
                "step_order": s.step_order,
                "expected_regex": s.expected_regex,
                "xp_reward": s.xp_reward
            } for s in steps]
        }
        return Response(data)

    @transaction.atomic
    def put(self, request, problem_id):
        problem = get_object_or_404(scoped_problems(request.user), id=problem_id)
        
        from api.grading import validated_pattern, InvalidAnswerPattern
        from rest_framework import serializers as drf_serializers
        steps_data = request.data.get('steps', [])
        if not isinstance(steps_data, list) or len(steps_data) > 100 or not all(isinstance(step, dict) for step in steps_data):
            return Response({'error': 'Provide a list of up to 100 steps.'}, status=400)
        try:
            for data in steps_data:
                if 'expected_regex' in data:
                    validated_pattern(data['expected_regex'])
                if 'id' in data:
                    step_id = drf_serializers.UUIDField().run_validation(data['id'])
                    if not problem.steps.filter(pk=step_id).exists():
                        return Response({'error': 'A step does not belong to this problem.'}, status=400)
        except InvalidAnswerPattern as error:
            return Response({'error': str(error)}, status=400)
        problem.text = request.data.get('text', problem.text)
        problem.save()
        
        # Update steps
        steps_data = request.data.get('steps', [])
        for s_data in steps_data:
            if 'id' in s_data:
                step = ScaffoldedStep.objects.filter(id=s_data['id'], problem=problem).first()
                if step:
                    step.expected_regex = s_data.get('expected_regex', step.expected_regex)
                    if 'xp_reward' in s_data:
                        step.xp_reward = s_data.get('xp_reward')
                    step.save()
                    
        return Response({"message": "Problem updated successfully"})


class ClassDetailUpdateView(APIView):
    """
    GET /api/v1/admin/classes/<uuid>/
    PUT /api/v1/admin/classes/<uuid>/
    """
    permission_classes = [IsAdmin]

    def get(self, request, class_id):
        c = get_object_or_404(scoped_classes(request.user), id=class_id)
        data = {
            "id": str(c.id),
            "name": c.name,
            "grade_level": c.grade_level,
            "teacher_id": str(c.teacher.id) if c.teacher else None,
            "invite_code": c.invite_code
        }
        return Response(data)

    def put(self, request, class_id):
        c = get_object_or_404(scoped_classes(request.user), id=class_id)
        c.name = request.data.get('name', c.name)
        c.grade_level = request.data.get('grade_level', c.grade_level)
        
        teacher_id = request.data.get('teacher_id')
        if teacher_id:
            c.teacher = get_object_or_404(scoped_people(request.user), id=teacher_id, role='teacher')
            
        c.save()
        return Response({"message": "Class updated successfully"})


class ClassDeleteView(APIView):
    """
    DELETE /api/v1/admin/classes/<uuid>/delete/
    """
    permission_classes = [IsAdmin]

    def delete(self, request, class_id):
        c = get_object_or_404(scoped_classes(request.user), id=class_id)
        c.delete()
        return Response({"message": "Class deleted successfully"}, status=status.HTTP_204_NO_CONTENT)
