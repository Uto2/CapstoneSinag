"""School insights and platform telemetry share explicit period definitions."""
import math
from collections import defaultdict
from datetime import timedelta
from decimal import Decimal
from django.utils import timezone
from sinag_core.models import (UserSession, QuestAttempt, LessonItemProgress, TelemetryLog,
    Skill, UserMastery, SinagUser, CurriculumDocument)
from api.insights import Period, confirmed_runs, run_metrics, csv_response, DEFINITIONS
from api.reporting import observation_metrics
from api.mastery import MASTERY_THRESHOLD, mastery_state


def scoped_runs(user, people):
    runs = QuestAttempt.objects.filter(student__in=people)
    if not user.is_superuser:
        runs = runs.filter(class_ref__teacher__school_id=user.school_id)
    return confirmed_runs(runs)


def dashboard(user, params, people, problems):
    period = Period(params, '7D')
    # Activity charts are deliberately bounded; ALL is not a chart window.
    if period.start is None:
        from rest_framework.exceptions import ValidationError
        raise ValidationError('Choose a bounded dashboard period.')
    activity = defaultdict(set)
    today_active = set()
    def add(uid, timestamp):
        if period.contains(timestamp): activity[str(timezone.localdate(timestamp))].add(str(uid))
        if timestamp and timezone.localdate(timestamp) == timezone.localdate(): today_active.add(str(uid))
    logins = UserSession.objects.filter(user__in=people)
    if not user.is_superuser: logins = logins.filter(school_id=user.school_id)
    today_active.update(str(uid) for uid in logins.filter(login_time__date=timezone.localdate()).values_list('user_id', flat=True))
    for row in period.filter(logins, 'login_time'):
        add(row.user_id, row.login_time)
    confirmed_today = 0
    for run in scoped_runs(user, people.filter(role='student')):
        add(run.student_id, run.started_at)
        rows = observation_metrics(run, list(run.interactions.all()))[1]
        for row in rows:
            add(row.user_id, row.timestamp)
            if timezone.localdate(row.timestamp) == timezone.localdate(): confirmed_today += 1
    items = LessonItemProgress.objects.filter(student__in=people)
    if not user.is_superuser: items = items.filter(item__module__class_ref__teacher__school_id=user.school_id)
    today_active.update(str(uid) for uid in items.filter(completed_at__date=timezone.localdate()).values_list('student_id', flat=True))
    for row in period.filter(items, 'completed_at'): add(row.student_id, row.completed_at)
    day = timezone.localdate(period.start); last = timezone.localdate(period.end-timedelta(microseconds=1))
    history = []
    while day <= last:
        history.append({'date': str(day), 'count': len(activity[str(day)])}); day += timedelta(days=1)
    telemetry = TelemetryLog.objects.all() if user.is_superuser else TelemetryLog.objects.filter(school_id=user.school_id)
    today_logs = telemetry.filter(timestamp__date=timezone.localdate())
    return {'total_students': people.filter(role='student', account_status=SinagUser.STATUS_ACTIVE).count(),
        'total_teachers': people.filter(role='teacher', account_status=SinagUser.STATUS_ACTIVE).count(),
        'total_problems': problems.count(), 'total_curriculum_chunks': CurriculumDocument.objects.count() if user.is_superuser else None,
        'active_today': len(today_active), 'dau_history': history, 'period': period.data(),
        'scope': 'platform' if user.is_superuser else 'school', 'generated_at': timezone.now().isoformat(),
        'confirmed_answers_today': confirmed_today, 'rag_queries_today': today_logs.count(),
        'ai_requests_today': today_logs.count(),
        'ai_avg_latency_today_ms': round(sum(today_logs.values_list('latency_ms', flat=True))/today_logs.count()) if today_logs.exists() else None,
        'definitions': {'activity': 'Distinct users with recorded password login, class attempt start, confirmed answer receipt or item completion on each server-local day. Token refresh is not a login.',
            'history': 'Available append-only source records only; past latest-login dates are not reconstructed.',
            'ai_requests': 'Recorded generation telemetry attributed to this school; historical unattributed telemetry is platform-only.',
            'curriculum': 'Global corpus ownership is unavailable; corpus totals are restricted to app admins.'}}


def mastery_insights(user, people, params):
    from sinag_core.curriculum_sequence import skill_curriculum_sort_key
    from api.school_skills import effective_skill_placement, visible_skills_for_school

    period = Period(params)
    students = list(people.filter(role='student').select_related('school').order_by('username'))
    include_all = bool(user.is_superuser and not user.school_id)
    skills = sorted(
        visible_skills_for_school(user.school_id, include_all_schools=include_all),
        key=lambda s: (int(s.grade_level or 99), skill_curriculum_sort_key(s)),
    )
    skill_bow_map = {s.pk: effective_skill_placement(s) for s in skills}
    runs = list(scoped_runs(user, people.filter(role='student')))
    groups = run_metrics(runs, period)
    current = {(str(row.user_id), str(row.skill_id)): row for row in UserMastery.objects.filter(user__in=students)}
    result = []
    for student in students:
        uid = str(student.pk)
        row = {
            'id': uid,
            'username': student.username,
            'name': student.get_full_name() or student.username,
            'school': student.school.name if student.school else 'Unassigned',
            'mastery': {},
            'mastery_status': {},
            'evidence': {},
        }
        for skill in skills:
            sid = str(skill.pk); group = groups[(uid, sid)]; estimate = current.get((uid, sid))
            # For a bounded period, show the last confirmed saved estimate in
            # that period, rather than leaking today's value into old dates.
            saved = sorted([r for r in group['confirmed'] if r.mastery_after is not None], key=lambda r: (r.timestamp, str(r.pk)))
            p_l = saved[-1].mastery_after if period.start and saved else None if period.start else estimate.p_l if estimate else None
            row['mastery'][sid] = round(p_l*100) if p_l is not None else None
            gate = saved[-1].mastery_parameters.get('topic_mastered', p_l is not None and p_l >= MASTERY_THRESHOLD) if period.start and saved else mastery_state(estimate)['is_mastered']
            row['mastery_status'][sid] = 'not_assessed' if p_l is None else 'mastered' if gate else 'learning'
            from api.reporting import accuracy
            row['evidence'][sid] = {'observation_count': len(group['confirmed']), 'independent_accuracy': accuracy(group['independent']),
                'last_received_at': max((r.timestamp for r in group['confirmed']), default=None)}
        result.append(row)
    return {
        'skills': [
            {
                'id': str(s.pk),
                'name': s.name,
                'display_name': skill_bow_map[s.pk]['display_name'] or s.name,
                'grade_level': s.grade_level,
                'term_number': s.term_number,
                'domain': skill_bow_map[s.pk]['domain'] or s.domain or 'General Mathematics',
                'deped_code': s.deped_code or '',
                'week_start': skill_bow_map[s.pk]['week_start'],
                'week_end': skill_bow_map[s.pk]['week_end'],
                'week_label': skill_bow_map[s.pk]['week_label'],
            }
            for s in skills
        ],
        'students': result,
        'mastery_threshold': MASTERY_THRESHOLD, 'period': period.data(), 'generated_at': timezone.now().isoformat(),
        'scope': 'platform' if user.is_superuser else 'school', 'definitions': {**DEFINITIONS,
            'mastery': 'ALL shows current learner-wide estimate; a bounded period shows last confirmed saved estimate accepted in the authorized period. Neither is an exam grade.'}}


def mastery_csv(data):
    rows = []
    for student in data['students']:
        for skill in data['skills']:
            sid = skill['id']; evidence = student['evidence'][sid]; metric = evidence['independent_accuracy']
            rows.append([student['name'], student['school'], skill['name'], student['mastery'][sid], student['mastery_status'][sid],
                evidence['observation_count'], metric['correct'], metric['denominator'], evidence['last_received_at'], data['period']['range'],
                data['period']['start'], data['period']['end_exclusive']])
    return csv_response('sinag-mastery-insights.csv', ['Student', 'School', 'Skill', 'BKT estimate percent (not grade)', 'Estimate status',
        'Confirmed observations', 'Independent correct', 'Independent denominator', 'Last server receipt', 'Period', 'Start', 'End exclusive'], rows)


def percentile(values, percentile):
    # Nearest-rank percentile, no interpolation or fake zero for empty samples.
    return sorted(values)[max(0, math.ceil(len(values)*percentile)-1)] if values else None


def telemetry_summary(query, period):
    rows = list(period.filter(query, 'timestamp').order_by('timestamp', 'pk'))
    success = sum(row.is_success for row in rows)
    costs = [row for row in rows if row.estimated_cost_usd is not None]
    values = [row.latency_ms for row in rows if row.latency_ms >= 0]
    days = defaultdict(lambda: {'requests': 0, 'successes': 0, 'latency': [], 'tokens': 0})
    for row in rows:
        day = days[str(timezone.localdate(row.timestamp))]
        day['requests'] += 1; day['successes'] += int(row.is_success); day['tokens'] += row.token_count
        if row.latency_ms >= 0: day['latency'].append(row.latency_ms)
    return {'period': period.data(), 'request_count': len(rows), 'success_count': success,
        'success_rate': success/len(rows) if rows else None, 'latency_p50_ms': percentile(values, .50), 'latency_p95_ms': percentile(values, .95),
        'latency_average_ms': sum(values)/len(values) if values else None,
        'estimated_cost_usd': float(sum((row.estimated_cost_usd for row in costs), Decimal(0))) if costs and len(costs) == len(rows) else None,
        'recorded_priced_cost_usd': float(sum((row.estimated_cost_usd for row in costs), Decimal(0))) if costs else None,
        'priced_request_count': len(costs), 'unpriced_request_count': len(rows)-len(costs),
        'pricing_versions': sorted({row.pricing_version for row in costs}),
        'daily': [{'date': day, 'requests': value['requests'], 'successes': value['successes'],
            'latency_p95_ms': percentile(value['latency'], .95), 'tokens': value['tokens']} for day, value in sorted(days.items())],
        'definition': 'Recorded generation requests in selected server period; success = valid parsed output. Nearest-rank p50/p95 include failures with valid latency. Configured usage estimates are not provider bills. Unknown pricing remains unavailable.'}
