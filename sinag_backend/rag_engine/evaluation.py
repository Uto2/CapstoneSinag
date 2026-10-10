"""Read-only retrieval evaluation against human-labelled curriculum examples."""
from .utils import retrieve_relevant_chunks, NoCurriculumContextError


def evaluate_retrieval(cases):
    results = []
    for case in cases:
        if not isinstance(case, dict) or not isinstance(case.get('query'), str) or not case.get('grade'):
            raise ValueError('Each case needs a query, grade, domain and expected_filenames list.')
        expected = case.get('expected_filenames', [])
        if not isinstance(expected, list) or not all(isinstance(name, str) for name in expected):
            raise ValueError('Expected filenames must be a list of strings; an empty list means retrieval should reject.')
        try:
            context = retrieve_relevant_chunks(case['query'], grade_level=case['grade'], domain=case.get('domain', ''))
            sources = context.metadata['sources']
            found = {source['filename'] for source in sources}
            passed = bool(expected) and bool(found.intersection(expected))
            results.append({'query': case['query'], 'grade': case['grade'], 'domain': case.get('domain', ''),
                'passed': passed, 'sources': sources, 'status': 'retrieved'})
        except NoCurriculumContextError:
            results.append({'query': case['query'], 'grade': case['grade'], 'domain': case.get('domain', ''),
                'passed': not expected, 'sources': [], 'status': 'no_relevant_context'})
    return {'cases': len(results), 'passed': sum(row['passed'] for row in results), 'results': results}
