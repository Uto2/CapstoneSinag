from types import SimpleNamespace
from unittest.mock import MagicMock, patch
from django.test import SimpleTestCase
from .utils import _generate, GeneratedText, MATH_CONTENT_INSTRUCTIONS


class MathGenerationPolicyTests(SimpleTestCase):
    def test_math_policy_reaches_provider_and_preserves_provenance(self):
        provider = MagicMock()
        provider.models.generate_content.return_value = SimpleNamespace(text='Solve 2x = 10.', usage_metadata=None)
        context = GeneratedText('Linear equations', {'sources': [{'filename': 'curriculum.pdf'}]})
        with patch('rag_engine.utils.client', return_value=provider), patch('rag_engine.utils.TelemetryLog.objects.create'):
            result = _generate('generate_quiz_item', 'Create a math question.', context)
        config = provider.models.generate_content.call_args.kwargs['config']
        self.assertEqual(config['system_instruction'], MATH_CONTENT_INSTRUCTIONS)
        self.assertIn('Never ask where a module came from', config['system_instruction'])
        self.assertEqual(result.metadata['sources'], context.metadata['sources'])
        self.assertEqual(str(result), 'Solve 2x = 10.')
