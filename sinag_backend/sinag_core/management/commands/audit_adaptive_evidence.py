"""Aggregate-only, read-only audit for selecting a pilot evidence policy."""
import json
from collections import defaultdict
from django.core.management.base import BaseCommand, CommandError
from django.core.exceptions import ValidationError
from sinag_core.models import Class, Interaction, ScaffoldedStep, UserMastery, Enrollment
from api.evidence import summarize_evidence


class Command(BaseCommand):
    help = 'Audit a specific class without changing mastery, access or curriculum. Outputs aggregate counts only.'

    def add_arguments(self, parser):
        parser.add_argument('--class-id', required=True)
        parser.add_argument('--minimum-problems', type=int, help='Hypothetical distinct-problem count; never enforced.')

    def handle(self, *args, **options):
        minimum = options['minimum_problems']
        if minimum is not None and minimum < 1:
            raise CommandError('minimum-problems must be positive.')
        try:
            classroom = Class.objects.get(pk=options['class_id'])
        except (Class.DoesNotExist, ValueError, ValidationError):
            raise CommandError('Class not found.')
        student_ids = Enrollment.objects.filter(enrolled_class=classroom).values_list('student_id', flat=True)
        probabilities = {(str(student), str(skill)): value for student, skill, value in
            UserMastery.objects.filter(user_id__in=student_ids, skill__grade_level=classroom.grade_level)
            .values_list('user_id', 'skill_id', 'p_l')}
        evidence = defaultdict(list)
        # Use frozen skill/problem identity; missing snapshots remain unverified.
        for row in Interaction.objects.filter(user_id__in=student_ids, attempt__class_ref=classroom,
                mastery_eligible=True).select_related('attempt').iterator(chunk_size=500):
            snapshot = next((item for item in row.attempt.content_snapshot
                if str(item.get('id')) == str(row.step_id)), {})
            key = (str(row.user_id), str(snapshot.get('skill_id', 'unknown')))
            evidence[key].append({'mastery_eligible': True, 'step_id': row.step_id,
                'problem_id': snapshot.get('problem_id')})
        states = defaultdict(int)
        candidate_ready = 0
        for key in probabilities.keys() | evidence.keys():
            summary = summarize_evidence(evidence[key], probabilities.get(key), minimum_problems=minimum)
            states[summary['evidence_status']] += 1
            candidate_ready += summary['candidate_progression_ready'] is True
        # Structural inventory only: publication is not proof of review, availability or novelty.
        inventory = defaultdict(lambda: {'problems': set()})
        for skill, problem in ScaffoldedStep.objects.filter(problem__quest__lesson_items__module__class_ref=classroom,
                problem__quest__lesson_items__status='published',
                problem__quest__lesson_items__module__is_published=True).values_list('skill_id', 'problem_id').distinct():
            inventory[str(skill)]['problems'].add(str(problem))
        self.stdout.write(json.dumps({'read_only': True, 'enforced': False,
            'scope': 'enrolled students; evidence from this class; mastery records are global per skill',
            'minimum_problems': minimum, 'student_skill_records': sum(states.values()),
            'evidence_states': dict(states), 'candidate_ready_records': candidate_ready if minimum else None,
            'published_problem_counts_by_skill': {key: len(value['problems']) for key, value in inventory.items()},
            'limitations': ['Distinct problems do not establish family diversity or subskill coverage.',
                'Inventory is not a guarantee of student access, teacher review or unseen content.',
                'Students without either evidence or a mastery record are not included in record counts.']}, indent=2))
