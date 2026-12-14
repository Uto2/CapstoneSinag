"""School-scoped curriculum topic (Skill) visibility and per-school DepEd override helpers."""
from django.db.models import Q
from rest_framework.exceptions import PermissionDenied

from sinag_core.curriculum_sequence import get_skill_curriculum_placement
from sinag_core.models import SchoolSkillOverride, Skill


def apply_school_override(skill, override):
    """Apply a SchoolSkillOverride onto an in-memory Skill instance for read/display use.

    Callers must NEVER `.save()` an overridden global Skill instance back to the SKILLS table.
    """
    if override is None:
        return skill
    if override.name is not None:
        skill.name = override.name
    if override.deped_code is not None:
        skill.deped_code = override.deped_code
    if override.domain is not None:
        skill.domain = override.domain
    if override.term_number is not None:
        skill.term_number = override.term_number
    if override.grade_level is not None:
        skill.grade_level = override.grade_level
    skill._school_override = override
    return skill


def effective_skill_placement(skill):
    """Return curriculum placement metadata, respecting any school-level rename/domain override."""
    bow = get_skill_curriculum_placement(
        skill.deped_code,
        grade_level=skill.grade_level,
        term_number=skill.term_number,
        domain=skill.domain or '',
    )
    override = getattr(skill, '_school_override', None)
    display_name = bow['display_name'] or skill.name
    domain = bow['domain'] or skill.domain or ''
    if override is not None:
        if override.name is not None:
            display_name = skill.name
        if override.domain is not None:
            domain = skill.domain or ''
    elif skill.school_id is not None:
        display_name = skill.name
        domain = skill.domain or domain
    return {
        **bow,
        'display_name': display_name,
        'domain': domain,
    }


def visible_skills_for_school(
    school_id,
    *,
    grade_level=None,
    term_number=None,
    include_all_schools=False,
    extra_filter=None,
):
    """Return effective Skill instances visible to a school (shared DepEd + school-private).

    - Global DepEd topics (`school_id is None`) are visible to every school unless hidden
      via `SchoolSkillOverride(is_hidden=True)` for that school.
    - School-custom topics (`school_id == X`) are ONLY visible to school `X`.
    - Per-school edits on global DepEd topics (`SchoolSkillOverride`) are applied in memory
      so only that school sees the edited name, code, domain, term, or grade.
    """
    if include_all_schools:
        qs = Skill.objects.all()
        if grade_level is not None:
            qs = qs.filter(grade_level=grade_level)
        if term_number is not None:
            qs = qs.filter(term_number=term_number)
        if extra_filter is not None:
            qs = qs.filter(extra_filter)
        return list(qs.distinct())

    if school_id is None:
        # Unassigned test/legacy classes see only global DepEd topics (never another school's custom topics).
        qs = Skill.objects.filter(school__isnull=True)
        if grade_level is not None:
            qs = qs.filter(grade_level=grade_level)
        if term_number is not None:
            qs = qs.filter(term_number=term_number)
        if extra_filter is not None:
            qs = qs.filter(extra_filter)
        return list(qs.distinct())

    overrides = {
        ov.skill_id: ov
        for ov in SchoolSkillOverride.objects.filter(school_id=school_id)
    }
    hidden_ids = {sid for sid, ov in overrides.items() if ov.is_hidden}

    qs = Skill.objects.filter(Q(school__isnull=True) | Q(school_id=school_id))
    if hidden_ids:
        qs = qs.exclude(pk__in=hidden_ids)

    if grade_level is not None:
        grade_int = int(grade_level)
        overridden_grade_ids = [
            sid for sid, ov in overrides.items()
            if not ov.is_hidden and ov.grade_level == grade_int
        ]
        if overridden_grade_ids:
            qs = qs.filter(Q(grade_level=grade_int) | Q(pk__in=overridden_grade_ids))
        else:
            qs = qs.filter(grade_level=grade_int)

    if term_number is not None:
        term_int = int(term_number)
        overridden_term_ids = [
            sid for sid, ov in overrides.items()
            if not ov.is_hidden and ov.term_number == term_int
        ]
        if overridden_term_ids:
            qs = qs.filter(Q(term_number=term_int) | Q(pk__in=overridden_term_ids))
        else:
            qs = qs.filter(term_number=term_int)

    if extra_filter is not None:
        qs = qs.filter(extra_filter)

    skills = list(qs.distinct())
    result = []
    for sk in skills:
        ov = overrides.get(sk.pk)
        if ov is not None:
            apply_school_override(sk, ov)
        if grade_level is not None and int(sk.grade_level) != int(grade_level):
            continue
        if term_number is not None and int(sk.term_number) != int(term_number):
            continue
        result.append(sk)
    return result


def get_school_override(skill, school_id):
    """Fetch any SchoolSkillOverride for a global skill in the given school."""
    if skill is None or school_id is None or skill.school_id is not None:
        return None
    cached = getattr(skill, '_school_override', None)
    if cached is not None and cached.school_id == school_id:
        return cached
    return SchoolSkillOverride.objects.filter(school_id=school_id, skill_id=skill.pk).first()


def is_skill_accessible_to_school(skill, school_id):
    """Return True if a school can use/see this Skill (its own custom skill or non-hidden global skill)."""
    if skill is None:
        return False
    if skill.school_id is not None:
        return school_id is not None and skill.school_id == school_id
    if school_id is not None:
        ov = get_school_override(skill, school_id)
        if ov is not None and ov.is_hidden:
            return False
    return True


def resolve_skill_for_school(skill, school_id, *, require_accessible=False):
    """Apply any per-school override to `skill` in memory; optionally enforce school access."""
    if skill is None:
        return None
    if skill.school_id is not None:
        if require_accessible and (school_id is None or skill.school_id != school_id):
            raise PermissionDenied('This curriculum topic belongs to another school.')
        return skill
    if school_id is not None:
        ov = get_school_override(skill, school_id)
        if ov is not None:
            if ov.is_hidden:
                if require_accessible:
                    raise PermissionDenied('This curriculum topic is not available in your school.')
                return skill
            apply_school_override(skill, ov)
    return skill
