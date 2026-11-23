"""Scoped read-only insights. Periods use server acceptance, not client clocks."""
import csv
import io
from collections import defaultdict
from datetime import date, datetime, time, timedelta
from django.http import HttpResponse
from django.utils import timezone
from rest_framework.exceptions import ValidationError
from sinag_core.curriculum_sequence import get_skill_curriculum_placement, skill_curriculum_sort_key
from sinag_core.models import (QuestAttempt, Skill, UserMastery, QuestAssignment,
    UserSession, LessonItemProgress, RemediationPlan, StruggleEvent)
from .reporting import observation_metrics, accuracy
from .mastery import MASTERY_THRESHOLD
from .topic_progression import ordered_topics

DEFINITIONS = {
    'mastery': 'Current learner-wide BKT estimate; not an exam grade. Class evidence counts are separate.',
    'observations': 'Confirmed server observations in this class and selected acceptance period; legacy/unconfirmed rows excluded.',
    'first_accuracy': 'First confirmed response per assessment step, including assisted responses; retries and practice excluded.',
    'independent_accuracy': 'First assessment responses eligible under the independent-first policy; hints/retries/practice excluded.',
    'completion': 'Current active student-assignment pairs, completed by a finalized server attempt matching current content. No assignment means unavailable.',
    'activity': 'Last recorded class attempt, accepted answer or item completion. Login is displayed separately; unuploaded work is unknown.',
    'engagement': 'No recorded activity is unknown. More than 7 days since recorded class activity suggests checking engagement, not mathematical difficulty.',
    'difficulty': 'Review suggested only when selected-period independent assessment answers include an error; no independent evidence means unknown.',
    'remediation': 'Fixed source/practice/follow-up runs. Independent accuracy comparison is descriptive, not causal or an official grade.',
}


class Period:
    def __init__(self, params, default='ALL'):
        today = timezone.localdate()
        self.start = self.end = None
        self.label = params.get('range', default).upper()
        if params.get('start') or params.get('end'):
            try:
                first = date.fromisoformat(params['start']); last = date.fromisoformat(params['end'])
            except (ValueError, KeyError, TypeError):
                raise ValidationError('Provide both start and end as YYYY-MM-DD.')
            if first > last or (last - first).days > 365 or last > today:
                raise ValidationError('Choose an ordered date period of at most 366 days ending no later than today.')
            self.label = 'CUSTOM'
        elif self.label in ['7D', '30D', 'YTD', '1H', '24H']:
            last = today
            first = date(today.year, 1, 1) if self.label == 'YTD' else today - timedelta(days=6 if self.label == '7D' else 29 if self.label == '30D' else 0)
        elif self.label == 'ALL':
            return
        else:
            raise ValidationError('Unsupported date range.')
        zone = timezone.get_current_timezone()
        self.start = timezone.make_aware(datetime.combine(first, time.min), zone)
        self.end = timezone.make_aware(datetime.combine(last + timedelta(days=1), time.min), zone)
        if self.label in ['1H', '24H']:
            self.end = timezone.now(); self.start = self.end - timedelta(hours=1 if self.label == '1H' else 24)

    def contains(self, value):
        return bool(value and (self.start is None or self.start <= value < self.end))

    def filter(self, query, field):
        return query.filter(**{f'{field}__gte': self.start, f'{field}__lt': self.end}) if self.start else query

    def data(self):
        return {'range': self.label, 'start': self.start.isoformat() if self.start else None,
            'end_exclusive': self.end.isoformat() if self.end else None, 'timezone': str(timezone.get_current_timezone()),
            'time_basis': 'server acceptance/receipt time; never client occurred_at'}


def csv_response(filename, headers, rows):
    def cell(value):
        if value is None: return ''
        text = str(value)
        # Spreadsheet formulas can execute even when a CSV value is quoted.
        return "'" + text if text.lstrip().startswith(('=', '+', '-', '@')) else text
    output = io.StringIO(); writer = csv.writer(output)
    writer.writerow(headers)
    for row in rows: writer.writerow([cell(value) for value in row])
    response = HttpResponse('\ufeff' + output.getvalue(), content_type='text/csv; charset=utf-8')
    response['Content-Disposition'] = f'attachment; filename="{filename}"'
    return response


def confirmed_runs(query):
    return query.select_related('student', 'assignment', 'quest').prefetch_related('interactions__step__skill', 'interactions__step__problem')


def run_metrics(runs, period, *, return_confirmed_by_run=False):
    groups = defaultdict(lambda: {'confirmed': [], 'first': [], 'independent': []})
    confirmed_by_run = {}
    for run in runs:
        snapshot = {str(row['id']): row for row in run.content_snapshot}
        _, confirmed, first, independent, _ = observation_metrics(run, list(run.interactions.all()))
        if return_confirmed_by_run:
            confirmed_by_run[run.pk] = confirmed
        for key, rows in [('confirmed', confirmed), ('first', first if run.mode == 'assessment' else []),
                          ('independent', independent if run.mode == 'assessment' else [])]:
            for row in rows:
                if not period.contains(row.timestamp): continue
                skill_id = str(snapshot.get(str(row.step_id), {}).get('skill_id', row.step.skill_id))
                groups[(str(run.student_id), skill_id)][key].append(row)
    return (groups, confirmed_by_run) if return_confirmed_by_run else groups


def _class_roster_and_skills(classroom):
    students = [e.student for e in classroom.enrollments.select_related('student')
        if not e.student.school_id or e.student.school_id == classroom.teacher.school_id]
    students.sort(key=lambda student: (student.last_name, student.username))
    skills = list(ordered_topics(classroom))
    skill_ids = {skill.pk for skill in skills}
    extra_skill_ids = (
        set(UserMastery.objects.filter(user__in=students, skill__grade_level=classroom.grade_level).values_list('skill_id', flat=True))
        | set(StruggleEvent.objects.filter(class_ref=classroom, student__in=students, skill__grade_level=classroom.grade_level).values_list('skill_id', flat=True))
    )
    missing_extra_ids = extra_skill_ids - skill_ids
    if missing_extra_ids:
        skills.extend(Skill.objects.filter(pk__in=missing_extra_ids))
        skills.sort(key=skill_curriculum_sort_key)
    skill_bow_map = {
        skill.pk: get_skill_curriculum_placement(
            skill.deped_code,
            grade_level=skill.grade_level,
            term_number=skill.term_number,
            domain=skill.domain or '',
        )
        for skill in skills
    }
    return students, skills, skill_bow_map


def class_heatmap(classroom, params):
    """Lightweight heatmap view (~6 SQL queries total; skips assignments, logins, remediations, duplicate payload)."""
    from sinag_core.models import Interaction
    from django.db.models import Prefetch

    period = Period(params)
    students, skills, skill_bow_map = _class_roster_and_skills(classroom)
    masteries = {(str(row.user_id), str(row.skill_id)): row for row in UserMastery.objects.filter(user__in=students, skill__in=skills)}
    active_struggles = {}
    for event in StruggleEvent.objects.filter(
        class_ref=classroom, student__in=students, skill__in=skills,
        status__in=['open', 'seen', 'drafting', 'in_review', 'released'],
    ).order_by('created_at'):
        active_struggles[(str(event.student_id), str(event.skill_id))] = event

    # Only assessment runs with independent-eligible answers can affect heatmap difficulty/independent_count.
    runs = list(
        QuestAttempt.objects.filter(class_ref=classroom, student__in=students, mode='assessment')
        .only('id', 'student_id', 'step_ids', 'content_snapshot', 'mode')
        .prefetch_related(
            Prefetch(
                'interactions',
                queryset=Interaction.objects.select_related('step').only(
                    'id', 'attempt_id', 'user_id', 'step_id', 'step__skill_id', 'is_correct',
                    'used_hint', 'submission_index', 'mastery_eligible', 'mastery_after',
                    'evidence_exclusion_reason', 'event_id', 'xp_awarded', 'timestamp', 'response_payload',
                ),
            )
        )
    )
    independent_groups = defaultdict(list)
    for run in runs:
        snapshot = {str(row['id']): row for row in (run.content_snapshot or [])}
        _, _, _, independent, _ = observation_metrics(run, list(run.interactions.all()))
        for row in independent:
            if not period.contains(row.timestamp):
                continue
            skill_id = str(snapshot.get(str(row.step_id), {}).get('skill_id', row.step.skill_id))
            independent_groups[(str(run.student_id), skill_id)].append(row)

    heatmap = []
    for student in students:
        uid = str(student.pk)
        for skill in skills:
            sid = str(skill.pk)
            mastery = masteries.get((uid, sid))
            struggle = active_struggles.get((uid, sid))
            probability = mastery.p_l if mastery else None
            ind_rows = independent_groups[(uid, sid)]
            ind_count = len(ind_rows)
            ind_correct = sum(1 for row in ind_rows if row.is_correct)
            heatmap.append({
                'student_id': uid,
                'skill_id': sid,
                'p_l': probability,
                'is_mastered': bool(mastery and probability >= MASTERY_THRESHOLD),
                'mastery_status': 'not_assessed' if mastery is None else 'mastered' if probability >= MASTERY_THRESHOLD else 'learning',
                'independent_count': ind_count,
                'independent_correct': ind_correct,
                'needs_help': bool(struggle),
                'struggle_trigger': struggle.trigger if struggle else None,
                'struggle_status': struggle.status if struggle else None,
                'difficulty': 'unknown' if not ind_count else 'review_suggested' if ind_correct < ind_count else 'no_error_observed',
            })

    return {
        'class_id': str(classroom.pk),
        'class_name': classroom.name,
        'generated_at': timezone.now().isoformat(),
        'period': period.data(),
        'mastery_threshold': MASTERY_THRESHOLD,
        'students': [
            {'id': str(s.pk), 'first_name': s.first_name, 'last_name': s.last_name, 'username': s.username}
            for s in students
        ],
        'heatmap': heatmap,
        'skills': [
            {
                'id': str(skill.pk),
                'name': skill.name,
                'display_name': skill_bow_map[skill.pk]['display_name'] or skill.name,
                'term_number': skill.term_number,
                'deped_code': skill.deped_code or '',
                'week_start': skill_bow_map[skill.pk]['week_start'],
                'week_end': skill_bow_map[skill.pk]['week_end'],
                'week_label': skill_bow_map[skill.pk]['week_label'],
            }
            for skill in skills
        ],
    }


def heatmap_cell_detail(classroom, student_id, skill_id):
    """Lightweight on-demand drill-down for one (student, skill) heatmap cell."""
    from django.shortcuts import get_object_or_404
    from sinag_core.models import Enrollment, MicroSkill, UserMicroSkillMastery

    enrollment = get_object_or_404(
        Enrollment.objects.select_related('student'),
        enrolled_class=classroom,
        student_id=student_id,
    )
    skill = get_object_or_404(Skill, pk=skill_id, grade_level=classroom.grade_level)
    student = enrollment.student

    micro_skills = list(MicroSkill.objects.filter(skill=skill, is_active=True).order_by('sort_order', 'name'))
    micro_masteries = {
        row.micro_skill_id: row
        for row in UserMicroSkillMastery.objects.filter(user=student, micro_skill__in=micro_skills)
    }
    plan = (
        RemediationPlan.objects
        .filter(source_attempt__class_ref=classroom, source_attempt__student=student, skill=skill)
        .select_related('practice_attempt', 'followup_attempt')
        .order_by('-created_at')
        .first()
    )
    if not plan:
        remediation_state = 'none'
    elif plan.followup_attempt and plan.followup_attempt.completed_at:
        remediation_state = 'followup_complete'
    elif plan.practice_attempt and plan.practice_attempt.completed_at:
        remediation_state = 'followup_ready'
    elif plan.released_at:
        remediation_state = 'practice_ready'
    else:
        remediation_state = 'awaiting_teacher'

    return {
        'student_id': str(student.pk),
        'skill_id': str(skill.pk),
        'mastery_threshold': MASTERY_THRESHOLD,
        'remediation_state': remediation_state,
        'micro_skills': [
            {
                'id': str(ms.pk),
                'code': ms.code,
                'name': ms.name,
                'p_l': micro_masteries[ms.pk].p_l if ms.pk in micro_masteries else None,
                'observations': micro_masteries[ms.pk].observations if ms.pk in micro_masteries else 0,
                'is_mastered': bool(ms.pk in micro_masteries and micro_masteries[ms.pk].p_l >= MASTERY_THRESHOLD),
            }
            for ms in micro_skills
        ],
    }


def class_insights(classroom, params):
    period = Period(params)
    students, skills, skill_bow_map = _class_roster_and_skills(classroom)
    runs = list(confirmed_runs(QuestAttempt.objects.filter(class_ref=classroom, student__in=students)))
    run_map = {run.pk: run for run in runs}
    groups, confirmed_by_run = run_metrics(runs, period, return_confirmed_by_run=True)
    masteries = {(str(row.user_id), str(row.skill_id)): row for row in UserMastery.objects.filter(user__in=students, skill__in=skills)}
    active_struggles = {}
    for event in StruggleEvent.objects.filter(
        class_ref=classroom, student__in=students, skill__in=skills,
        status__in=['open', 'seen', 'drafting', 'in_review', 'released'],
    ).order_by('created_at'):
        active_struggles[(str(event.student_id), str(event.skill_id))] = event
    assignments = list(QuestAssignment.objects.filter(class_ref=classroom, is_active=True).select_related('quest__skill'))
    from .completion import bulk_quest_snapshots, content_version
    snapshots_by_quest = bulk_quest_snapshots([row.quest for row in assignments])
    versions = {row.pk: content_version(snapshots_by_quest.get(row.quest_id, [])) for row in assignments}
    progress = defaultdict(list)
    for row in LessonItemProgress.objects.filter(student__in=students, item__module__class_ref=classroom):
        progress[str(row.student_id)].append(row.completed_at)
    login_times = defaultdict(list)
    for row in UserSession.objects.filter(user__in=students, school_id=classroom.teacher.school_id): login_times[str(row.user_id)].append(row.login_time)
    plans = list(RemediationPlan.objects.filter(source_attempt__class_ref=classroom, source_attempt__student__in=students)
        .select_related('source_attempt__student', 'source_attempt__class_ref__teacher', 'skill',
            'practice_attempt', 'followup_attempt', 'practice_assignment__quest', 'followup_assignment__quest'))
    for plan in plans:
        if plan.source_attempt_id in run_map: plan.source_attempt = run_map[plan.source_attempt_id]
        if plan.followup_attempt_id in run_map: plan.followup_attempt = run_map[plan.followup_attempt_id]
    heatmap, result = [], []
    now = timezone.now()
    for student in students:
        uid = str(student.pk); owned = [run for run in runs if run.student_id == student.pk]
        skill_rows = []
        for skill in skills:
            sid = str(skill.pk); evidence = groups[(uid, sid)]; mastery = masteries.get((uid, sid))
            struggle = active_struggles.get((uid, sid))
            probability = mastery.p_l if mastery else None
            independent = accuracy(evidence['independent'])
            bow = skill_bow_map[skill.pk]
            data = {'student_id': uid, 'skill_id': sid, 'skill_name': skill.name,
                'skill_display_name': bow['display_name'] or skill.name,
                'term_number': skill.term_number, 'week_label': bow['week_label'],
                'p_l': probability,
                'is_mastered': bool(mastery and probability >= MASTERY_THRESHOLD),
                'mastery_status': 'not_assessed' if mastery is None else 'mastered' if probability >= MASTERY_THRESHOLD else 'learning',
                'observation_count': len(evidence['confirmed']), 'independent_count': independent['denominator'],
                'first_accuracy': accuracy(evidence['first']), 'independent_accuracy': independent,
                'last_observation_at': max((row.timestamp for row in evidence['confirmed']), default=None),
                'needs_help': bool(struggle),
                'struggle_trigger': struggle.trigger if struggle else None,
                'struggle_status': struggle.status if struggle else None,
                'difficulty': 'unknown' if not independent['denominator'] else 'review_suggested' if independent['correct'] < independent['denominator'] else 'no_error_observed'}
            skill_rows.append(data); heatmap.append(data)
        first = [row for skill in skills for row in groups[(uid, str(skill.pk))]['first']]
        independent = [row for skill in skills for row in groups[(uid, str(skill.pk))]['independent']]
        confirmed = [row for skill in skills for row in groups[(uid, str(skill.pk))]['confirmed']]
        all_confirmed = [row for run in owned for row in confirmed_by_run.get(run.pk, ())]
        received = max((row.timestamp for row in all_confirmed), default=None)
        last_activity = max([run.started_at for run in owned] + [row.timestamp for row in all_confirmed] + progress[uid], default=None)
        days = (now - last_activity).days if last_activity else None
        status = 'unknown' if days is None else 'check_engagement' if days > 7 else 'recent_activity'
        current = []
        for assignment in assignments:
            if assignment.target_student_id and assignment.target_student_id != student.pk: continue
            matched = [run for run in owned if run.assignment_id == assignment.pk and run.content_version == versions[assignment.pk]
                and run.completed_at and run.state == 'finalized']
            complete = bool(matched)
            current.append({'id': str(assignment.pk), 'name': assignment.quest.name, 'mode': assignment.mode,
                'targeted': bool(assignment.target_student_id), 'due_date': assignment.due_date, 'completed': complete,
                'completed_at': min((run.completed_at for run in matched), default=None)})
        remediation = []
        from .remediation import skill_evidence
        for plan in plans:
            if plan.source_attempt.student_id != student.pk: continue
            baseline = skill_evidence(plan.source_attempt, plan.skill_id)['independent']
            after = skill_evidence(plan.followup_attempt, plan.skill_id)['independent'] if plan.followup_attempt else accuracy([])
            comparable = bool(plan.followup_attempt and plan.followup_attempt.state == 'finalized' and plan.followup_attempt.completed_at
                and after['denominator'] == len(plan.followup_attempt.step_ids) and after['denominator'] and baseline['denominator'])
            remediation.append({'id': str(plan.pk), 'skill_name': plan.skill.name, 'source_attempt_id': str(plan.source_attempt_id),
                'state': 'followup_complete' if plan.followup_attempt and plan.followup_attempt.completed_at else 'followup_ready' if plan.practice_attempt and plan.practice_attempt.completed_at else 'practice_ready' if plan.released_at else 'awaiting_teacher',
                'baseline_independent': baseline, 'followup_independent': after,
                'comparison_status': 'recorded' if comparable else 'insufficient_independent_evidence' if plan.followup_attempt and plan.followup_attempt.completed_at else 'pending',
                'independent_accuracy_change': after['value'] - baseline['value'] if comparable else None})
        result.append({'id': uid, 'first_name': student.first_name, 'last_name': student.last_name, 'username': student.username,
            'current_xp': student.current_xp, 'lifetime_xp': student.lifetime_xp, 'lifetime_xp_is_estimate': student.lifetime_xp_is_estimate,
            'level': student.level, 'last_login_date': student.last_login_date, 'login_streak': student.login_streak,
            'last_login_at': max(login_times[uid], default=None), 'last_activity_at': last_activity, 'last_received_at': received,
            'unuploaded_work': 'unknown', 'engagement': {'status': status, 'days_since_activity': days,
                'reason': 'No recorded class activity.' if days is None else f'{days} days since recorded class activity.'},
            'difficulty': 'unknown' if not independent else 'review_suggested' if any(not row.is_correct for row in independent) else 'no_error_observed',
            'first_accuracy': accuracy(first), 'independent_accuracy': accuracy(independent), 'observation_count': len(confirmed),
            'finalized_attempts': sum(bool(run.completed_at and run.state == 'finalized' and period.contains(run.completed_at)) for run in owned),
            'total_assigned': len(current), 'homeworks_completed': sum(row['completed'] for row in current),
            'assignments': current, 'skill_insights': skill_rows, 'remediations': remediation})
    assigned = sum(row['total_assigned'] for row in result); completed = sum(row['homeworks_completed'] for row in result)
    return {'class_id': str(classroom.pk), 'class_name': classroom.name, 'generated_at': now.isoformat(), 'period': period.data(),
        'definitions': DEFINITIONS, 'mastery_threshold': MASTERY_THRESHOLD,
        'class_stats': {'avg_xp': int(sum(row.lifetime_xp for row in students) / len(students)) if students else None,
            'homework_completion': completed / assigned * 100 if assigned else None,
            'assignment_denominator': assigned, 'completed_assignment_pairs': completed,
            'at_risk_count': sum(row['engagement']['status'] == 'check_engagement' for row in result),
            'engagement_unknown_count': sum(row['engagement']['status'] == 'unknown' for row in result),
            'review_suggested_count': sum(row['difficulty'] == 'review_suggested' for row in result)},
        'students': result, 'heatmap': heatmap, 'skills': [
            {
                'id': str(skill.pk),
                'name': skill.name,
                'display_name': skill_bow_map[skill.pk]['display_name'] or skill.name,
                'term_number': skill.term_number,
                'deped_code': skill.deped_code or '',
                'week_start': skill_bow_map[skill.pk]['week_start'],
                'week_end': skill_bow_map[skill.pk]['week_end'],
                'week_label': skill_bow_map[skill.pk]['week_label'],
            }
            for skill in skills
        ]}


def class_csv(data):
    headers = ['Class', 'Student', 'Skill', 'Current BKT probability (not grade)', 'Period', 'Server period start', 'Server period end exclusive',
        'Confirmed observations', 'Independent correct', 'Independent denominator', 'First response correct', 'First response denominator',
        'Current completed assignments', 'Current assigned denominator', 'Last class activity', 'Last server answer receipt', 'Engagement', 'Difficulty']
    rows = []
    for student in data['students']:
        for skill in student['skill_insights']:
            rows.append([data['class_name'], student['username'], skill['skill_name'], skill['p_l'], data['period']['range'], data['period']['start'], data['period']['end_exclusive'],
                skill['observation_count'], skill['independent_accuracy']['correct'], skill['independent_accuracy']['denominator'],
                skill['first_accuracy']['correct'], skill['first_accuracy']['denominator'], student['homeworks_completed'], student['total_assigned'],
                student['last_activity_at'], student['last_received_at'], student['engagement']['status'], skill['difficulty']])
    return csv_response('sinag-class-insights.csv', headers, rows)
