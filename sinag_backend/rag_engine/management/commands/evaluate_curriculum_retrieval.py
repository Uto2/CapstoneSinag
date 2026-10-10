import json
from pathlib import Path
from django.core.management.base import BaseCommand, CommandError
from rag_engine.evaluation import evaluate_retrieval


class Command(BaseCommand):
    help = 'Read-only retrieval check using labelled JSON cases. Embedding calls use the configured provider; no curriculum or mastery is changed.'

    def add_arguments(self, parser):
        parser.add_argument('cases_path', help='JSON array with query, grade, domain and expected_filenames')

    def handle(self, *args, **options):
        try:
            cases = json.loads(Path(options['cases_path']).read_text(encoding='utf-8-sig'))
            if not isinstance(cases, list) or not 1 <= len(cases) <= 100:
                raise ValueError('Provide 1 to 100 labelled cases.')
            result = evaluate_retrieval(cases)
        except (ValueError, OSError) as error:
            raise CommandError(str(error))
        except Exception:
            raise CommandError('The embedding provider is unavailable. Check its configuration and retry; no data was changed.')
        self.stdout.write(json.dumps(result, indent=2))
        if result['passed'] != result['cases']:
            raise CommandError('Some labelled retrieval cases failed. Review curriculum labels and relevance before release.')
