"""Shared curriculum order for island summaries and direct learning access."""
from django.db.models import Q
from sinag_core.models import Skill
from sinag_core.curriculum_sequence import skill_curriculum_sort_key


def ordered_topics(classroom):
    skills = Skill.objects.filter(grade_level=classroom.grade_level)
    if skills.filter(deped_code__isnull=False).exclude(deped_code='').exists():
        skills = skills.filter(
            (Q(deped_code__isnull=False) & ~Q(deped_code=''))
            | Q(modules__class_ref=classroom)
            | Q(parent_skill__isnull=False)
            | Q(sub_skills__isnull=False)
        ).distinct()
    return sorted(skills, key=skill_curriculum_sort_key)


def previous_topics(topics):
    previous_by_term = {}
    result = {}
    for topic in topics:
        result[str(topic.pk)] = previous_by_term.get(topic.term_number)
        previous_by_term[topic.term_number] = topic
    return result
