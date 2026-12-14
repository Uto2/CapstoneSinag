"""Durable, evidence-based badge awards. Badges never change academic mastery."""
from django.db.models import Q
from sinag_core.models import (Achievement, UserAchievement, LessonItemProgress,
    LessonReadingProgress, QuestAttempt, Interaction, UserMastery, Enrollment,
    LessonItem, RemediationPlan)
from .mastery import mastered_filter


BADGES = {
    'First Steps': ('Complete your first lesson.', 50, 'badge-first-steps'),
    'Bookworm': ('Complete 10 reading lessons.', 100, 'badge-bookworm'),
    'Quest Starter': ('Submit your first independent assessment.', 50, 'badge-quest-starter'),
    'Perfect Week': ('Complete every released activity in one curriculum week.', 150, 'badge-perfect-week'),
    'Streak Master': ('Complete a learning activity on 7 consecutive days.', 150, 'badge-streak-master'),
    'Comeback Kid': ('Complete a remedial review and its independent follow-up assessment.', 150, 'badge-comeback-kid'),
    'Skilled Solver': ('Correctly answer 25 independent-assessment questions.', 150, 'badge-speed-solver'),
    'Flawless Victory': ('Answer every question correctly on the first attempt in an independent assessment with at least 5 questions.', 200, 'badge-flawless-victory'),
    'Algebra Ace': ('Master every released Algebra topic in a term.', 200, 'badge-algebra-ace'),
    'Geometry Guardian': ('Master every released Geometry topic in a term.', 200, 'badge-geometry-guardian'),
    'Math Whiz': ('Master 5 topics.', 200, 'badge-math-whiz'),
    'XP Champion': ('Earn 1,000 lifetime XP.', 200, 'badge-xp-champion'),
}


def ensure_catalog():
    existing = {
        row.badge_name: row
        for row in Achievement.objects.filter(badge_name__in=[*BADGES.keys(), 'Speed Solver'])
    }
    # Preserve awards created under the artwork's former name.
    old = existing.get('Speed Solver')
    if old:
        skilled = existing.get('Skilled Solver')
        if skilled is None:
            skilled, _ = Achievement.objects.get_or_create(badge_name='Skilled Solver', defaults={
                'description': BADGES['Skilled Solver'][0], 'xp_bonus': BADGES['Skilled Solver'][1],
                'icon_asset': BADGES['Skilled Solver'][2],
            })
            existing['Skilled Solver'] = skilled
        for award in UserAchievement.objects.filter(achievement=old):
            UserAchievement.objects.get_or_create(user=award.user, achievement=skilled)
        old.delete()
    for name, (description, xp, icon) in BADGES.items():
        row = existing.get(name)
        if row is not None and row.description == description and row.xp_bonus == xp and row.icon_asset == icon:
            continue
        Achievement.objects.update_or_create(badge_name=name, defaults={
            'description': description, 'xp_bonus': xp, 'icon_asset': icon,
        })


def _award(user, name, *, badge_cache=None):
    description, xp, icon = BADGES[name]
    badge = badge_cache.get(name) if badge_cache is not None else None
    if badge is None:
        badge = Achievement.objects.filter(badge_name=name).first()
        if badge is None:
            badge = Achievement.objects.create(
                badge_name=name,
                description=description,
                xp_bonus=xp,
                icon_asset=icon,
            )
        elif badge.description != description or badge.xp_bonus != xp or badge.icon_asset != icon:
            badge.description = description
            badge.xp_bonus = xp
            badge.icon_asset = icon
            badge.save(update_fields=['description', 'xp_bonus', 'icon_asset'])
        if badge_cache is not None:
            badge_cache[name] = badge
    if UserAchievement.objects.filter(user=user, achievement=badge).exists():
        return False
    award = UserAchievement.objects.create(user=user, achievement=badge)
    if xp:
        from .rewards import post_reward
        post_reward(user, f'achievement:{award.pk}', xp, 'achievement', metadata={
            'new_badge_award_ids': [str(award.pk)], 'badge_name': name,
        }, user_locked=True)
    return True


def _activity_dates(user):
    dates = set(LessonItemProgress.objects.filter(student=user).values_list('completed_at__date', flat=True))
    dates.update(QuestAttempt.objects.filter(student=user, state='finalized', completed_at__isnull=False)
        .values_list('completed_at__date', flat=True))
    return sorted(day for day in dates if day)


def _has_seven_day_streak(user):
    dates = _activity_dates(user)
    run = 1
    for previous, current in zip(dates, dates[1:]):
        run = run + 1 if (current - previous).days == 1 else 1
        if run >= 7:
            return True
    return False


def _attempt_first_rows(attempt, *, prefetched_rows=None):
    if not attempt or attempt.mode != 'assessment' or attempt.state != 'finalized':
        return None
    if prefetched_rows is not None:
        rows = sorted(prefetched_rows, key=lambda r: (r.timestamp, str(r.pk)))
    else:
        rows = list(attempt.interactions.order_by('timestamp', 'pk'))
    first = {}
    for row in rows:
        first.setdefault(str(row.step_id), row)
    return first


def _flawless(attempt, *, first=None):
    if first is None:
        first = _attempt_first_rows(attempt)
    if not first:
        return False
    return (len(first) >= 5 and all(row.is_correct and not row.used_hint and
        row.mastery_eligible is True for row in first.values()))


def _passed_independent(attempt, *, first=None):
    if first is None:
        first = _attempt_first_rows(attempt)
    if not first:
        return False
    return all(row.is_correct and not row.used_hint and
        row.mastery_eligible is True for row in first.values())


def _domain_term_mastered(user, word, *, classroom=None, mastered=None):
    if mastered is None:
        mastered = set(UserMastery.objects.filter(mastered_filter(), user=user).values_list('skill_id', flat=True))
    if not mastered:
        return False
    if classroom is None:
        enrollment = Enrollment.objects.filter(student=user).select_related('enrolled_class').order_by('-enrolled_at').first()
        if not enrollment:
            return False
        classroom = enrollment.enrolled_class
    skills = classroom.modules.filter(is_published=True, items__status='published', items__type='activity',
        items__quest__isnull=False).filter(Q(skill__domain__icontains=word) | Q(skill__name__icontains=word))
    by_term = {}
    for skill_id, term in skills.values_list('skill_id', 'skill__term_number').distinct():
        by_term.setdefault(term, set()).add(skill_id)
    if not by_term:
        return False
    return any(targets and targets <= mastered for targets in by_term.values())


def _completed_curriculum_week(user, *, classroom=None):
    if classroom is None:
        enrollment = Enrollment.objects.filter(student=user).select_related('enrolled_class').order_by('-enrolled_at').first()
        if not enrollment:
            return False
        classroom = enrollment.enrolled_class
    completed = set(LessonItemProgress.objects.filter(student=user).values_list('item_id', flat=True))
    if not completed:
        return False
    from sinag_core.curriculum_sequence import get_skill_curriculum_placement
    groups = {}
    items = LessonItem.objects.filter(module__class_ref=classroom,
        module__is_published=True, status='published').exclude(type='poll').select_related('module__skill')
    for item in items:
        skill = item.module.skill
        placement = get_skill_curriculum_placement(skill.deped_code, grade_level=skill.grade_level,
            term_number=skill.term_number, domain=skill.domain or '')
        start, end = placement['week_start'], placement['week_end']
        if start is not None:
            groups.setdefault((skill.term_number, start, end or start), set()).add(item.pk)
    return any(targets and targets <= completed for targets in groups.values())


def evaluate_badges(user, attempt=None, *, prefetched_rows=None):
    """Evaluate from durable records; safe to call repeatedly after learning events."""
    already_earned = set(
        UserAchievement.objects.filter(user=user).values_list('achievement__badge_name', flat=True)
    )
    if len(already_earned) >= len(BADGES) and all(name in already_earned for name in BADGES):
        return []

    earned = []
    badge_cache = {}
    classroom_loaded = False
    classroom = getattr(attempt, 'class_ref', None) if attempt and getattr(attempt, 'class_ref_id', None) else None
    if classroom is not None:
        classroom_loaded = True

    def get_classroom():
        nonlocal classroom_loaded, classroom
        if not classroom_loaded:
            enrollment = Enrollment.objects.filter(student=user).select_related('enrolled_class').order_by('-enrolled_at').first()
            classroom = enrollment.enrolled_class if enrollment else None
            classroom_loaded = True
        return classroom

    mastered_cache = None

    def get_mastered():
        nonlocal mastered_cache
        if mastered_cache is None:
            mastered_cache = set(UserMastery.objects.filter(mastered_filter(), user=user).values_list('skill_id', flat=True))
        return mastered_cache

    attempt_first_loaded = False
    attempt_first = None

    def get_attempt_first():
        nonlocal attempt_first_loaded, attempt_first
        if not attempt_first_loaded:
            attempt_first = _attempt_first_rows(attempt, prefetched_rows=prefetched_rows)
            attempt_first_loaded = True
        return attempt_first

    def check_and_award(name, predicate):
        if name in already_earned:
            return
        if predicate() and _award(user, name, badge_cache=badge_cache):
            earned.append(name)
            already_earned.add(name)

    if not attempt or attempt.item_id:
        check_and_award('First Steps', lambda: LessonItemProgress.objects.filter(student=user).exists())
        check_and_award(
            'Bookworm',
            lambda: (
                LessonReadingProgress.objects.filter(student=user, is_read=True).count()
                + LessonItemProgress.objects.filter(student=user, item__type__in=['note', 'resource']).count()
            ) >= 10,
        )
    check_and_award(
        'Quest Starter',
        lambda: (
            bool(attempt and attempt.mode == 'assessment' and attempt.state == 'finalized')
            or QuestAttempt.objects.filter(student=user, mode='assessment', state='finalized').exists()
        ),
    )
    if not attempt or attempt.item_id:
        check_and_award('Perfect Week', lambda: bool(get_classroom()) and _completed_curriculum_week(user, classroom=get_classroom()))
    check_and_award('Streak Master', lambda: _has_seven_day_streak(user))
    check_and_award(
        'Comeback Kid',
        lambda: bool(
            attempt
            and attempt.quest.content_origin == 'remediation'
            and _passed_independent(attempt, first=get_attempt_first())
            and RemediationPlan.objects.filter(
                practice_attempt__state='finalized',
                followup_attempt=attempt,
                followup_attempt__state='finalized',
            ).exists()
        ),
    )
    check_and_award(
        'Skilled Solver',
        lambda: Interaction.objects.filter(
            user=user, is_correct=True, mastery_eligible=True, attempt__mode='assessment',
        ).values('attempt_id', 'step_id').distinct().count() >= 25,
    )
    check_and_award('Flawless Victory', lambda: _flawless(attempt, first=get_attempt_first()))
    check_and_award(
        'Algebra Ace',
        lambda: bool(get_classroom()) and _domain_term_mastered(user, 'algebra', classroom=get_classroom(), mastered=get_mastered()),
    )
    check_and_award(
        'Geometry Guardian',
        lambda: bool(get_classroom()) and _domain_term_mastered(user, 'geometry', classroom=get_classroom(), mastered=get_mastered()),
    )
    check_and_award('Math Whiz', lambda: len(get_mastered()) >= 5)
    check_and_award('XP Champion', lambda: user.lifetime_xp >= 1000)
    return earned
