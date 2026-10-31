"""Observation-only evidence summaries. These do not grant or revoke access.

Distinct problem IDs are a conservative first audit dimension, not a claim of
psychometric independence or subskill coverage. Teacher-reviewed family tags are
required before a diversity policy is enabled for progression.
"""
from .mastery import MASTERY_THRESHOLD

EVIDENCE_AUDIT_VERSION = 'distinct-problem-observation-v1'


def summarize_evidence(rows, probability, *, minimum_problems=None):
    if minimum_problems is not None and (type(minimum_problems) is not int or minimum_problems < 1):
        raise ValueError('minimum_problems must be a positive integer.')
    steps, problems = set(), set()
    untraceable = 0
    for row in rows:
        if row.get('mastery_eligible') is not True:
            continue
        step_id, problem_id = row.get('step_id'), row.get('problem_id')
        if not step_id or not problem_id:
            untraceable += 1
            continue
        steps.add(str(step_id)); problems.add(str(problem_id))
    status = ('not_assessed' if probability is None and not steps else
        'legacy_unverified' if probability is not None and not steps else
        'policy_not_configured' if minimum_problems is None else
        'sufficient' if len(problems) >= minimum_problems else 'insufficient')
    return {'independent_steps': len(steps), 'distinct_problems': len(problems),
        'untraceable_evidence': untraceable, 'evidence_status': status,
        'candidate_progression_ready': (None if minimum_problems is None else
            probability is not None and probability >= MASTERY_THRESHOLD and status == 'sufficient' and not untraceable),
        'minimum_problems': minimum_problems, 'enforced': False,
        'evidence_policy_version': EVIDENCE_AUDIT_VERSION}
