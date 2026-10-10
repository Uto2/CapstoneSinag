"""Operator-only read-only inventory. Content coverage is not a correctness review."""
import json
from collections import Counter
from django.core.management.base import BaseCommand
from sinag_core.models import Skill, CurriculumDocument
from api.grading import validated_pattern, InvalidAnswerPattern


class Command(BaseCommand):
    help = 'Inventory curriculum gaps without changing content or printing answer keys/student records.'

    def add_arguments(self, parser):
        parser.add_argument('--grade', type=int)
        parser.add_argument('--term', type=int)

    def handle(self, *args, **options):
        skills = Skill.objects.order_by('grade_level', 'term_number', 'name').prefetch_related(
            'modules__items', 'quests__problems__steps')
        if options['grade'] is not None:
            skills = skills.filter(grade_level=options['grade'])
        if options['term'] is not None:
            skills = skills.filter(term_number=options['term'])
        inventory = []
        for skill in skills:
            modules = list(skill.modules.all())
            quests = list(skill.quests.all())
            steps = [step for quest in quests for problem in quest.problems.all() for step in problem.steps.all()]
            items = [item for module in modules for item in module.items.all()]
            published = [item for item in items if item.status == 'published' and item.module.is_published]
            bad_patterns = 0
            for step in steps:
                try:
                    validated_pattern(step.expected_regex)
                except InvalidAnswerPattern:
                    bad_patterns += 1
            grade = str(skill.grade_level)
            docs = CurriculumDocument.objects.filter(grade_level__in=[grade, f'Grade {grade}', f'grade {grade}'])
            if skill.domain:
                docs = docs.filter(domain__iexact=skill.domain)
            row = {'skill_id': str(skill.pk), 'skill': skill.name, 'grade': skill.grade_level,
                'term': skill.term_number, 'domain': skill.domain, 'deped_code': skill.deped_code,
                'parent_skill_id': str(skill.parent_skill_id) if skill.parent_skill_id else None,
                'modules': len(modules), 'published_modules': sum(module.is_published for module in modules),
                'published_items_by_type': dict(Counter(item.type for item in published)),
                'empty_published_modules': sum(module.is_published and not any(item.status == 'published' for item in module.items.all()) for module in modules),
                'quests': len(quests), 'empty_quests': sum(not quest.problems.all() or any(not problem.steps.all() for problem in quest.problems.all()) for quest in quests),
                'steps': len(steps), 'invalid_answer_patterns': bad_patterns,
                'mismatched_step_skills': sum(step.skill_id != skill.pk for step in steps),
                'missing_answer_review_texts': sum(not step.expected_display.strip() for step in steps),
                'diagrams_without_alt_text': sum(problem.diagram_type != 'none' and not problem.diagram_alt_text.strip() for quest in quests for problem in quest.problems.all()),
                'grade_domain_source_chunks': docs.count(),
                'grade_domain_indexed_chunks': docs.filter(embedding__isnull=False).count(),
                'math_review': 'teacher_review_required', 'source_relevance': 'not_verified'}
            row['coverage_gaps'] = []
            if not any(item.type in ['note', 'ai_lesson'] for item in published):
                row['coverage_gaps'].append('no_published_lesson')
            if not steps:
                row['coverage_gaps'].append('no_assessment_steps')
            if row['missing_answer_review_texts']:
                row['coverage_gaps'].append('missing_answer_review_texts')
            if not row['grade_domain_indexed_chunks']:
                row['coverage_gaps'].append('no_indexed_grade_domain_sources')
            inventory.append(row)
        self.stdout.write(json.dumps({'read_only': True, 'scope': 'operator inventory across schools; no student records',
            'limitations': 'Counts do not prove math correctness, competency coverage, release eligibility or topic relevance. Classes must be audited individually before a pilot.',
            'skills': inventory}, indent=2))
