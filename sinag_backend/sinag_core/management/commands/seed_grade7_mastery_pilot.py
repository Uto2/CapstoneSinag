"""Create isolated, repeatable draft content without changing existing curriculum."""
from uuid import NAMESPACE_URL, uuid5
from django.core.management.base import BaseCommand, CommandError
from django.core.exceptions import ValidationError
from django.db import transaction
from sinag_core.models import (Class, Skill, LessonModule, LessonItem, QuestLine,
    Problem, ScaffoldedStep, ClassSkillPrerequisite)


def pilot_id(key):
    return uuid5(NAMESPACE_URL, f'sinag:grade7-mastery-pilot:v1:{key}')


class Command(BaseCommand):
    help = 'Create two Grade 7 geometry draft modules for teacher review, with a mastery prerequisite.'

    def add_arguments(self, parser):
        parser.add_argument('--class-id', required=True)

    @transaction.atomic
    def handle(self, *args, **options):
        try:
            classroom = Class.objects.get(pk=options['class_id'])
        except (Class.DoesNotExist, ValueError, ValidationError) as exc:
            raise CommandError('Provide an existing Grade 7 class UUID.') from exc
        if classroom.grade_level != 7:
            raise CommandError('The mastery pilot requires a Grade 7 class.')
        definitions = [
            ('angle-pairs', 'Angle pair relationships',
             'Complementary angles add to 90 degrees. Supplementary angles add to 180 degrees. '
             'For example, an angle supplementary to 70 degrees measures 110 degrees.',
             [(f'An angle measures {angle} degrees. Find its supplementary angle. Enter degrees as a number.', 180 - angle)
              for angle in (40, 65, 110, 125, 75)] +
             [(f'An angle measures {angle} degrees. Find its complementary angle. Enter degrees as a number.', 90 - angle)
              for angle in (20, 35, 55, 60, 15)]),
            ('polygon-angles', 'Interior and exterior angles of polygons',
             'An exterior angle and its adjacent interior angle add to 180 degrees. '
             'For a regular polygon with n sides, each exterior angle is 360 / n degrees. '
             'Each interior angle is 180 - 360 / n degrees.',
             [(f'A regular polygon has {sides} sides. Find each exterior angle in degrees. Enter a number.', 360 // sides)
              for sides in (5, 6, 8, 10, 12)] +
             [(f'A regular polygon has {sides} sides. Find each interior angle in degrees. Enter a number.', 180 - 360 // sides)
              for sides in (5, 6, 8, 10, 12)]),
        ]
        skills = []
        for index, (key, title, text, questions) in enumerate(definitions):
            skill, _ = Skill.objects.get_or_create(id=pilot_id(key), defaults={
                'name': title, 'grade_level': 7, 'term_number': 1, 'domain': 'Measurement and Geometry',
            })
            skills.append(skill)
            scope = f'{classroom.pk}:{key}'
            module, _ = LessonModule.objects.get_or_create(id=pilot_id(scope), defaults={
                'class_ref': classroom, 'skill': skill, 'title': f'Grade 7 pilot: {title}',
                'description': 'Pilot draft. Review questions and publish before student use.', 'order': index,
            })
            LessonItem.objects.get_or_create(id=pilot_id(f'{scope}:note'), defaults={
                'module': module, 'title': title, 'type': 'note', 'content': {'text': text}, 'order': 0, 'ai_generated': True,
            })
            quest, _ = QuestLine.objects.get_or_create(id=pilot_id(f'{scope}:quiz'), defaults={
                'skill': skill, 'name': f'Pilot: {title}', 'assigned_class': classroom,
                'created_by': classroom.teacher, 'is_shared': False,
            })
            LessonItem.objects.get_or_create(id=pilot_id(f'{scope}:assessment'), defaults={
                'module': module, 'title': 'Independent skill check', 'type': 'activity', 'quest': quest, 'order': 1, 'ai_generated': True,
            })
            for question_index, (prompt, answer) in enumerate(questions):
                problem, _ = Problem.objects.get_or_create(id=pilot_id(f'{scope}:problem:{question_index}'),
                    defaults={'quest': quest, 'text': prompt, 'is_generated': True})
                ScaffoldedStep.objects.get_or_create(id=pilot_id(f'{scope}:step:{question_index}'), defaults={
                    'problem': problem, 'skill': skill, 'step_order': 1, 'instruction': prompt,
                    'expected_regex': str(answer), 'expected_display': str(answer),
                })
        ClassSkillPrerequisite.objects.get_or_create(class_ref=classroom, skill=skills[1], required_skill=skills[0])
        self.stdout.write(self.style.SUCCESS('Pilot drafts ready. Review and publish both modules and their items in the teacher app. Existing content and term release settings were preserved.'))
