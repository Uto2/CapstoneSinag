"""Read-only readiness check; never prints grading keys or student answers."""
from django.core.management.base import BaseCommand, CommandError
from sinag_core.models import ScaffoldedStep
from api.grading import validated_pattern, InvalidAnswerPattern


class Command(BaseCommand):
    help = 'Check existing grading patterns and quest skill consistency without changing data.'

    def handle(self, *args, **options):
        total = errors = missing_display = 0
        rows = ScaffoldedStep.objects.values('id', 'expected_regex', 'expected_display', 'skill_id', 'problem__quest__skill_id')
        for row in rows.iterator(chunk_size=500):
            total += 1
            missing_display += not bool(row['expected_display'].strip())
            try:
                validated_pattern(row['expected_regex'])
            except InvalidAnswerPattern as error:
                errors += 1
                self.stdout.write(f"Step {row['id']}: {error}")
            if row['skill_id'] != row['problem__quest__skill_id']:
                errors += 1
                self.stdout.write(f"Step {row['id']}: skill differs from its quest; split prerequisite diagnostics into another quest.")
        self.stdout.write(f'Checked {total} steps; {errors} blocking issues; {missing_display} missing answer-review texts. No data changed.')
        if errors:
            raise CommandError('Repair the listed content before releasing affected quests. Answer patterns were not printed.')
