"""Convert existing text_input ScaffoldedStep rows into verified 4-option multiple_choice steps."""
from django.core.management.base import BaseCommand
from django.db import transaction

from api.mc_converter import canonical_answer_from_step, generate_mc_options
from sinag_core.models import QuestAttempt, ScaffoldedStep, released_problem_ids


class Command(BaseCommand):
    help = 'Convert existing non-core-pool text_input quiz steps into verified 4-option multiple_choice steps.'

    def add_arguments(self, parser):
        parser.add_argument('--dry-run', action='store_true', help='Validate conversions without writing to DB.')

    def handle(self, *args, **options):
        dry_run = bool(options.get('dry_run'))
        protected_ids = released_problem_ids()
        qs = (
            ScaffoldedStep.objects.filter(step_type='text_input')
            .exclude(problem_id__in=protected_ids)
            .select_related('problem__quest')
            .order_by('pk')
        )
        steps = list(qs)
        if not steps:
            self.stdout.write(self.style.SUCCESS('No text_input steps to convert.'))
            return

        updated = []
        affected_quest_ids = set()
        fallback_samples = []
        for step in steps:
            canonical = canonical_answer_from_step(step.expected_display, step.expected_regex)
            mc_options, norm_correct, escaped_regex = generate_mc_options(
                canonical,
                seed_key=f'{step.pk}|{step.instruction}',
            )
            if any(opt in ('Cannot be determined', 'None of the above', 'Insufficient information') for opt in mc_options):
                fallback_samples.append((canonical, mc_options))
            step.step_type = 'multiple_choice'
            step.options = mc_options
            step.expected_display = norm_correct[:255]
            step.expected_regex = escaped_regex[:255]
            updated.append(step)
            affected_quest_ids.add(step.problem.quest_id)

        self.stdout.write(
            f'Prepared {len(updated)} steps across {len(affected_quest_ids)} quests '
            f'(fallback distractors used: {len(fallback_samples)}).'
        )
        for sample_ans, sample_opts in fallback_samples[:10]:
            self.stdout.write(f'  fallback: {sample_ans!r} -> {sample_opts!r}')
        for sample in updated[:8]:
            self.stdout.write(
                f'  sample: {sample.expected_display!r} -> {sample.options!r}'
            )

        if dry_run:
            self.stdout.write(self.style.WARNING('Dry run complete; no DB writes performed.'))
            return

        with transaction.atomic():
            ScaffoldedStep.objects.bulk_update(
                updated,
                ['step_type', 'options', 'expected_display', 'expected_regex'],
                batch_size=250,
            )
            cancelled = QuestAttempt.objects.filter(
                quest_id__in=affected_quest_ids,
                state='in_progress',
                completed_at__isnull=True,
            ).update(state='cancelled')

        self.stdout.write(
            self.style.SUCCESS(
                f'Converted {len(updated)} steps to multiple_choice '
                f'(cancelled {cancelled} stale in-progress attempts).'
            )
        )
