"""Safe curriculum remediation & official DepEd Three-Term Budget of Work (BOW) alignment.

All skill placements, domains, and competencies in OFFICIAL_BOW_EXISTING_SKILLS and
OFFICIAL_BOW_NEW_SKILLS are sourced directly from DepEd's official Three-Term Budget of Work
for Mathematics Grades 7-10 (Updated April 17, 2026) and FINAL MATATAG Mathematics CG (August 2023).
"""
import json
import re
from django.core.management.base import BaseCommand
from django.db import transaction
from django.db.models.deletion import ProtectedError
from api.grading import grade_answer, literal_target, normalize_answer, validated_pattern, InvalidAnswerPattern
from sinag_core.models import (
    LessonModule, Problem, QuestAssignment, QuestAttempt, QuestLine, ScaffoldedStep, Skill,
)

KNOWN_TEST_SKILL_NAMES = ('Master Test Skill', 'test 3rd', 'Verify Test Skill')

EXISTING_SKILL_DOMAINS = {
    'Fractions': 'Number and Algebra',
    'Isolating Variables': 'Number and Algebra',
    'Angles & Parallel Lines': 'Measurement and Geometry',
    'Factoring Quadratics': 'Number and Algebra',
}

# Exact placements from DepEd Official Three-Term Budget of Work (BOW), Updated April 17, 2026
OFFICIAL_BOW_EXISTING_SKILLS = {
    'Fractions': {
        'grade_level': 7,
        'term_number': 1,
        'domain': 'Number and Algebra',
        'deped_code': 'MAT7-T1-NA-W7',
    },
    'Angles & Parallel Lines': {
        'grade_level': 7,
        'term_number': 1,
        'domain': 'Measurement and Geometry',
        'deped_code': 'MAT7-T1-MG-W2',
    },
    'Isolating Variables': {
        'grade_level': 7,
        'term_number': 3,
        'domain': 'Number and Algebra',
        'deped_code': 'MAT7-T3-NA-W3',
    },
    'Factoring Quadratics': {
        'grade_level': 8,
        'term_number': 1,
        'domain': 'Number and Algebra',
        'deped_code': 'MAT8-T1-NA-W3',
    },
}

OFFICIAL_BOW_NEW_SKILLS = [
    {
        'name': 'Data Collection and Frequency Distribution Tables',
        'grade_level': 7,
        'term_number': 2,
        'domain': 'Data and Probability',
        'deped_code': 'MAT7-T2-DP-W7',
        'quest_name': 'Data Gathering & Frequency Tables Quiz',
        'problem_text': (
            'Twenty Grade 7 learners recorded the number of math practice sets completed in a week: '
            '1, 2, 2, 3, 3, 3, 3, 3, 4, 4, 4, 4, 4, 4, 5, 5, 5, 5, 6, 6.'
        ),
        'steps': [
            {
                'instruction': 'Count the frequency of the score 4 in the dataset.',
                'expected_regex': '6',
                'expected_display': '6',
            },
            {
                'instruction': 'What is the total number of learners (sum of all frequencies) in the table?',
                'expected_regex': '20',
                'expected_display': '20',
            },
        ],
    },
    {
        'name': 'Linear Equations in One and Two Variables',
        'grade_level': 8,
        'term_number': 2,
        'domain': 'Number and Algebra',
        'deped_code': 'MAT8-T2-NA-W8',
        'quest_name': 'Linear Equations & Slope Quiz',
        'problem_text': 'A straight line on the Cartesian coordinate plane passes through the points (1, 3) and (3, 7).',
        'steps': [
            {
                'instruction': 'Compute the slope m of the line using m = (y2 - y1) / (x2 - x1).',
                'expected_regex': '2',
                'expected_display': '2',
            },
            {
                'instruction': 'Substitute m = 2 and the point (1, 3) into y = mx + b to find the y-intercept b.',
                'expected_regex': '1',
                'expected_display': '1',
            },
        ],
    },
    {
        'name': 'Systems of Linear Equations in Two Variables',
        'grade_level': 8,
        'term_number': 3,
        'domain': 'Number and Algebra',
        'deped_code': 'MAT8-T3-NA-W2',
        'quest_name': 'Systems of Linear Equations Quiz',
        'problem_text': 'Solve the system of linear equations in two variables: x + y = 10 and x - y = 4.',
        'steps': [
            {
                'instruction': 'Add the two equations to eliminate y and find the value of x.',
                'expected_regex': '7',
                'expected_display': '7',
            },
            {
                'instruction': 'Substitute x = 7 into x + y = 10 to find the value of y.',
                'expected_regex': '3',
                'expected_display': '3',
            },
        ],
    },
    {
        'name': 'Parallel Lines, Transversals, and Parallelograms',
        'grade_level': 9,
        'term_number': 1,
        'domain': 'Measurement and Geometry',
        'deped_code': 'MAT9-T1-MG-W2',
        'quest_name': 'Parallelograms & Transversals Quiz',
        'problem_text': (
            'In parallelogram ABCD, angle A measures 65 degrees, and sides AB and DC are parallel lines cut by transversal AD.'
        ),
        'steps': [
            {
                'instruction': 'Consecutive angles of a parallelogram are supplementary. Find angle D in degrees.',
                'expected_regex': '115',
                'expected_display': '115',
            },
            {
                'instruction': 'Opposite angles of a parallelogram are congruent. Find angle C in degrees.',
                'expected_regex': '65',
                'expected_display': '65',
            },
        ],
    },
    {
        'name': 'Quadratic Functions and Solving Quadratic Equations',
        'grade_level': 9,
        'term_number': 2,
        'domain': 'Number and Algebra',
        'deped_code': 'MAT9-T2-NA-W9',
        'quest_name': 'Solving Quadratic Equations Quiz',
        'problem_text': 'Find the positive roots of the quadratic equation x^2 - 7x + 12 = 0.',
        'steps': [
            {
                'instruction': 'Factor x^2 - 7x + 12 = (x - 3)(x - 4) = 0 and enter the smaller root.',
                'expected_regex': '3',
                'expected_display': '3',
            },
            {
                'instruction': 'Enter the larger positive root of the quadratic equation.',
                'expected_regex': '4',
                'expected_display': '4',
            },
        ],
    },
    {
        'name': 'Trigonometric Ratios of Right Triangles',
        'grade_level': 9,
        'term_number': 3,
        'domain': 'Measurement and Geometry',
        'deped_code': 'MAT9-T3-MG-W6',
        'quest_name': 'Right Triangle Trigonometric Ratios Quiz',
        'problem_text': (
            'Right triangle ABC has a right angle at C, side opposite angle A of length 6, '
            'side adjacent to angle A of length 8, and hypotenuse of length 10.'
        ),
        'steps': [
            {
                'instruction': 'Express sin(A) = opposite / hypotenuse in lowest fraction form.',
                'expected_regex': '3/5',
                'expected_display': '3/5',
            },
            {
                'instruction': 'Express tan(A) = opposite / adjacent in lowest fraction form.',
                'expected_regex': '3/4',
                'expected_display': '3/4',
            },
        ],
    },
    {
        'name': 'Measures of Position (Quartiles, Deciles, and Percentiles)',
        'grade_level': 10,
        'term_number': 1,
        'domain': 'Data and Probability',
        'deped_code': 'MAT10-T1-DP-W8',
        'quest_name': 'Measures of Position Quiz',
        'problem_text': 'Consider the ordered quiz scores of 7 Grade 10 learners: 12, 15, 18, 20, 22, 25, 28.',
        'steps': [
            {
                'instruction': 'Find the first quartile Q1 (the 2nd ordered observation) of the dataset.',
                'expected_regex': '15',
                'expected_display': '15',
            },
            {
                'instruction': 'Given Q3 = 25 (the 6th ordered observation), calculate the interquartile range IQR = Q3 - Q1.',
                'expected_regex': '10',
                'expected_display': '10',
            },
        ],
    },
    {
        'name': 'Discriminant, Nature of Roots, and Radical Equations',
        'grade_level': 10,
        'term_number': 2,
        'domain': 'Number and Algebra',
        'deped_code': 'MAT10-T2-NA-W3',
        'quest_name': 'Discriminant & Radical Equations Quiz',
        'problem_text': (
            'Analyze the discriminant b^2 - 4ac of 2x^2 - 5x + 2 = 0, then solve the radical equation sqrt(x + 3) = 4.'
        ),
        'steps': [
            {
                'instruction': 'Compute the discriminant D = (-5)^2 - 4(2)(2).',
                'expected_regex': '9',
                'expected_display': '9',
            },
            {
                'instruction': 'Square both sides of sqrt(x + 3) = 4 and solve for x.',
                'expected_regex': '13',
                'expected_display': '13',
            },
        ],
    },
    {
        'name': 'Probability of Mutually Exclusive and Independent Events',
        'grade_level': 10,
        'term_number': 3,
        'domain': 'Data and Probability',
        'deped_code': 'MAT10-T3-DP-W2',
        'quest_name': 'Mutually Exclusive & Independent Events Quiz',
        'problem_text': (
            'A fair six-sided die numbered 1 to 6 is rolled once. Let Event A be rolling a 2, '
            'and Event B be rolling an odd prime number (3 or 5).'
        ),
        'steps': [
            {
                'instruction': 'How many outcomes are favorable to the mutually exclusive union A or B?',
                'expected_regex': '3',
                'expected_display': '3',
            },
            {
                'instruction': 'Find the probability P(A or B) = P(A) + P(B) in simplest fraction form.',
                'expected_regex': '1/2',
                'expected_display': '1/2',
            },
        ],
    },
]


class Command(BaseCommand):
    help = (
        'Prepare SINAG curriculum readiness: backfill missing expected_display review texts, '
        'isolate test-only skills, align existing skill domains, and optionally align/seed '
        'the official DepEd Three-Term Budget of Work (BOW) skills (--seed-official-bow). '
        'Runs in dry-run mode unless --apply is passed.'
    )

    def add_arguments(self, parser):
        parser.add_argument(
            '--apply',
            action='store_true',
            help='Persist changes to the database. Without --apply, runs as a read-only dry run.',
        )
        parser.add_argument(
            '--backfill-review-text',
            action='store_true',
            help='Backfill missing ScaffoldedStep.expected_display values from deterministic answer patterns.',
        )
        parser.add_argument(
            '--isolate-test-skills',
            action='store_true',
            help='Unshare and unassign known test-only skills so they do not appear in classroom libraries.',
        )
        parser.add_argument(
            '--purge-unused-test-skills',
            action='store_true',
            help='Delete known test-only skills if they have zero protected attempts or interactions.',
        )
        parser.add_argument(
            '--align-existing-domains',
            action='store_true',
            help='Populate missing domain labels on the existing verified skills without creating new skills.',
        )
        parser.add_argument(
            '--seed-official-bow',
            action='store_true',
            help=(
                'Align existing skills to DepEd Official Three-Term BOW terms/codes and seed '
                'the 9 official DepEd Three-Term BOW skills across Grades 7-10 (Terms 1-3).'
            ),
        )
        parser.add_argument(
            '--json',
            action='store_true',
            help='Print structured JSON report.',
        )

    def handle(self, *args, **options):
        apply_changes = bool(options['apply'])
        run_all = not any([
            options['backfill_review_text'],
            options['isolate_test_skills'],
            options['purge_unused_test_skills'],
            options['align_existing_domains'],
            options['seed_official_bow'],
        ])
        do_backfill = run_all or options['backfill_review_text']
        do_isolate = run_all or options['isolate_test_skills'] or options['purge_unused_test_skills']
        do_domains = run_all or options['align_existing_domains']
        do_official_bow = bool(options['seed_official_bow'])

        report = {
            'mode': 'apply' if apply_changes else 'dry_run',
            'review_text_backfill': {'checked': 0, 'backfilled': 0, 'repaired_unescaped_regex': 0, 'unresolved': []},
            'test_skills': {'found': [], 'isolated_quests': 0, 'deactivated_assignments': 0, 'deleted_skills': []},
            'existing_skill_domains': {'updated': []},
            'official_bow': {'realigned_existing': [], 'created_skills': [], 'created_quests': []},
        }

        with transaction.atomic():
            if do_backfill:
                self._handle_backfill(report['review_text_backfill'])
            if do_isolate:
                self._handle_test_skills(
                    report['test_skills'],
                    purge_unused=bool(options['purge_unused_test_skills']),
                )
            if do_domains:
                self._handle_align_domains(report['existing_skill_domains'])
            if do_official_bow:
                self._handle_seed_official_bow(report['official_bow'])

            if not apply_changes:
                transaction.set_rollback(True)

        if options['json']:
            self.stdout.write(json.dumps(report, indent=2))
            return

        mode_label = 'APPLIED' if apply_changes else 'DRY-RUN (no database changes persisted; pass --apply to commit)'
        self.stdout.write(f'=== SINAG Curriculum Readiness Remediation [{mode_label}] ===')
        if do_backfill:
            bf = report['review_text_backfill']
            self.stdout.write(
                f"Review-text backfill: checked {bf['checked']} missing steps, "
                f"backfilled {bf['backfilled']}, repaired {bf['repaired_unescaped_regex']} unescaped literal regexes, "
                f"unresolved {len(bf['unresolved'])}."
            )
        if do_isolate:
            ts = report['test_skills']
            self.stdout.write(
                f"Test skills ({', '.join(ts['found']) or 'none'}): "
                f"isolated {ts['isolated_quests']} quests, "
                f"deactivated {ts['deactivated_assignments']} assignments, "
                f"deleted {len(ts['deleted_skills'])} unused test skills."
            )
        if do_domains:
            ed = report['existing_skill_domains']
            self.stdout.write(
                f"Existing skill domains updated ({len(ed['updated'])}): {', '.join(ed['updated']) or 'none'}."
            )
        if do_official_bow:
            ob = report['official_bow']
            self.stdout.write(
                f"Official DepEd 3-Term BOW: realigned {len(ob['realigned_existing'])} existing skills "
                f"({', '.join(ob['realigned_existing']) or 'none'}), "
                f"created {len(ob['created_skills'])} skills, "
                f"created {len(ob['created_quests'])} shared quests."
            )

    def _handle_backfill(self, stats):
        steps = list(ScaffoldedStep.objects.select_related('problem__quest').all())
        for step in steps:
            if step.expected_display and step.expected_display.strip():
                continue
            stats['checked'] += 1
            resolved_display = None
            new_regex = None
            try:
                _, tree = validated_pattern(step.expected_regex)
                resolved_display = literal_target(tree)
            except InvalidAnswerPattern:
                resolved_display = None

            if resolved_display is None and step.step_type == 'multiple_choice' and isinstance(step.options, list):
                matches = []
                for choice in step.options:
                    try:
                        ok, _ = grade_answer(
                            step.expected_regex,
                            choice,
                            step_type='multiple_choice',
                            options=step.options,
                        )
                        if ok:
                            matches.append(choice)
                    except (InvalidAnswerPattern, ValueError):
                        pass
                if len(matches) == 1:
                    resolved_display = matches[0]

            if resolved_display is None:
                raw = (step.expected_regex or '').strip()
                if raw:
                    try:
                        self_matches, _ = grade_answer(raw, raw, step_type=step.step_type, options=step.options)
                    except (InvalidAnswerPattern, ValueError):
                        self_matches = False
                    if not self_matches and not QuestAttempt.objects.filter(quest=step.problem.quest).exists():
                        escaped = re.escape(raw).replace(r'\ ', r'\s*')
                        try:
                            validated_pattern(escaped)
                            normalized_raw = normalize_answer(raw)
                            ok, _ = grade_answer(escaped, normalized_raw, step_type=step.step_type, options=step.options)
                            if ok:
                                new_regex = escaped
                                resolved_display = normalized_raw
                        except (InvalidAnswerPattern, ValueError):
                            pass

            if resolved_display is not None:
                stats['backfilled'] += 1
                update_fields = ['expected_display']
                step.expected_display = resolved_display
                if new_regex is not None:
                    step.expected_regex = new_regex
                    update_fields.append('expected_regex')
                    stats['repaired_unescaped_regex'] += 1
                step.save(update_fields=update_fields)
            else:
                stats['unresolved'].append(str(step.pk))

    def _handle_test_skills(self, stats, purge_unused):
        test_skills = list(Skill.objects.filter(name__in=KNOWN_TEST_SKILL_NAMES))
        stats['found'] = [s.name for s in test_skills]
        for skill in test_skills:
            quests = list(QuestLine.objects.filter(skill=skill))
            for quest in quests:
                if quest.is_shared:
                    stats['isolated_quests'] += 1
                    quest.is_shared = False
                    quest.save(update_fields=['is_shared'])
                active_assignments = QuestAssignment.objects.filter(quest=quest, is_active=True)
                count = active_assignments.count()
                if count:
                    stats['deactivated_assignments'] += count
                    active_assignments.update(is_active=False)

            if purge_unused:
                has_attempts = QuestAttempt.objects.filter(quest__skill=skill).exists()
                has_modules = LessonModule.objects.filter(skill=skill).exists()
                if not has_attempts and not has_modules:
                    try:
                        with transaction.atomic():
                            ScaffoldedStep.objects.filter(skill=skill).delete()
                            Problem.objects.filter(quest__skill=skill).delete()
                            QuestLine.objects.filter(skill=skill).delete()
                            skill_name = skill.name
                            skill.delete()
                            stats['deleted_skills'].append(skill_name)
                    except ProtectedError:
                        pass

    def _handle_align_domains(self, stats):
        for skill_name, domain in EXISTING_SKILL_DOMAINS.items():
            for skill in Skill.objects.filter(name=skill_name):
                if not (skill.domain or '').strip():
                    skill.domain = domain
                    skill.save(update_fields=['domain'])
                    stats['updated'].append(skill.name)

    def _handle_seed_official_bow(self, stats):
        for skill_name, spec in OFFICIAL_BOW_EXISTING_SKILLS.items():
            for skill in Skill.objects.filter(name=skill_name):
                changed = []
                for field in ('grade_level', 'term_number', 'domain', 'deped_code'):
                    if getattr(skill, field) != spec[field]:
                        setattr(skill, field, spec[field])
                        changed.append(field)
                if changed:
                    skill.save(update_fields=changed)
                    stats['realigned_existing'].append(skill.name)

        for entry in OFFICIAL_BOW_NEW_SKILLS:
            skill, created = Skill.objects.get_or_create(
                name=entry['name'],
                grade_level=entry['grade_level'],
                defaults={
                    'term_number': entry['term_number'],
                    'domain': entry['domain'],
                    'deped_code': entry['deped_code'],
                },
            )
            if created:
                stats['created_skills'].append(skill.name)
            else:
                changed = []
                for field in ('term_number', 'domain', 'deped_code'):
                    if getattr(skill, field) != entry[field]:
                        setattr(skill, field, entry[field])
                        changed.append(field)
                if changed:
                    skill.save(update_fields=changed)

            quest = (
                QuestLine.objects.filter(
                    skill=skill,
                    name=entry['quest_name'],
                    is_shared=True,
                    created_by__isnull=True,
                    assigned_class__isnull=True,
                )
                .order_by('id')
                .first()
            )
            q_created = quest is None
            if q_created:
                quest = QuestLine.objects.create(
                    skill=skill,
                    name=entry['quest_name'],
                    is_shared=True,
                    xp_multiplier=1.0,
                )
            if q_created:
                stats['created_quests'].append(quest.name)
                problem = Problem.objects.create(
                    quest=quest,
                    text=entry['problem_text'],
                    is_generated=False,
                    diagram_type='none',
                )
                for idx, step_spec in enumerate(entry['steps'], start=1):
                    ScaffoldedStep.objects.create(
                        problem=problem,
                        skill=skill,
                        step_order=idx,
                        instruction=step_spec['instruction'],
                        step_type='text_input',
                        expected_regex=step_spec['expected_regex'],
                        expected_display=step_spec['expected_display'],
                        xp_reward=15,
                    )
