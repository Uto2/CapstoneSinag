"""Versioned adaptive priors. Fixed-mode rounding is deliberately untouched."""
from .utils import effective_guess_probability, validate_bkt_parameters

MODEL_VERSION = 'bkt-tiered-v1'
DEFAULT_POLICY = 'adaptive-independent-v3'
WEIGHTED_POLICY = 'adaptive-hint-weighted-v3'
TIERS = ('easy', 'medium', 'hard')
PARAMETERS = {'easy': (.10, .05, .30), 'medium': (.10, .10, .20), 'hard': (.10, .15, .10)}


def resolve_parameters(mastery, tier, step_type='text_input', options=None, policy=DEFAULT_POLICY,
                       *, hints=0, correct=False, diagnostic=False):
    if tier not in TIERS or policy not in (DEFAULT_POLICY, WEIGHTED_POLICY):
        raise ValueError('Unknown adaptive tier or policy.')
    if type(hints) is not int or hints < 0:
        raise ValueError('Invalid hint count.')
    resolved_tier = 'easy' if diagnostic and hints else tier
    p_t, p_s, base = PARAMETERS[resolved_tier]
    # Validate format with the existing helper, but retain full precision in v3.
    effective_guess_probability(base, step_type, options)
    p_g = max(base, min(.5, 1 / len(options))) if step_type == 'multiple_choice' else base
    if hints and correct and policy == WEIGHTED_POLICY and not diagnostic:
        p_g = max(p_g, min(base + .15 * hints, .6))
    prior = mastery.p_l if hasattr(mastery, 'p_l') else .3 if mastery is None else mastery
    validate_bkt_parameters(prior, p_t, p_s, p_g)
    return p_t, p_s, p_g, {'p_t': p_t, 'p_s': p_s, 'p_g': p_g, 'baseline_p_g': base,
        'tier': tier, 'resolved_tier': resolved_tier, 'model_version': MODEL_VERSION, 'policy': policy,
        'topic_eligible': not hints or policy == WEIGHTED_POLICY}
