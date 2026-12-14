import math
import os

MAX_BKT_PROBABILITY = float(os.getenv('SINAG_BKT_MAX_PROBABILITY', '0.96'))


def validate_bkt_parameters(p_l, p_t, p_s, p_g):
    values = (p_l, p_t, p_s, p_g)
    if not all(isinstance(value, (int, float)) and math.isfinite(value) for value in values):
        raise ValueError('BKT parameters must be finite numbers.')
    if not (0 <= p_l <= 1 and 0 <= p_t < 1 and 0 < p_s < 1 and 0 < p_g < 1 and p_g < 1 - p_s):
        raise ValueError('BKT parameters violate probability or knowledge constraints.')


def predict_correct_probability(p_l, p_s, p_g):
    """
    Computes the BKT prior probability that a student will answer the next step correctly:
    P(Correct) = P(L_n-1) * (1 - P(S)) + (1 - P(L_n-1)) * P(G)
    """
    prob = (p_l * (1.0 - p_s)) + ((1.0 - p_l) * p_g)
    return max(0.0001, min(0.9999, prob))


def effective_guess_probability(p_g, step_type='text_input', options=None):
    """
    Returns the effective guess parameter P(G) for a step.
    For multiple_choice steps with k >= 2 choices, calibrates P(G) to at least 1/k (capped at 0.50).
    For text_input and equation_input steps, returns the baseline p_g.
    """
    if step_type == 'multiple_choice':
        from api.grading import normalize_answer
        if (not isinstance(options, (list, tuple)) or len(options) < 2
                or not all(isinstance(option, str) and option.strip() for option in options)
                or len({normalize_answer(option).casefold() for option in options}) != len(options)):
            raise ValueError('Multiple-choice assessment requires distinct, non-empty options.')
        choice_guess = min(0.50, 1.0 / float(len(options)))
        return max(float(p_g), round(choice_guess, 4))
    return float(p_g)


def update_bkt_probability(p_l, p_t, p_s, p_g, is_correct):
    """
    Core BKT algorithm to update a student's mastery probability after an interaction.
    
    Parameters:
    - p_l: P(L_n-1), the probability the student knew the skill before this question
    - p_t: P(T), the probability the student learns the skill from this question
    - p_s: P(S), the probability the student makes a mistake despite knowing the skill
    - p_g: P(G), the probability the student guesses correctly without knowing the skill
    - is_correct: Boolean, whether the student answered correctly or incorrectly
    
    Returns:
    - new_probability: P(L_n), the updated probability of mastery
    """
    
    validate_bkt_parameters(p_l, p_t, p_s, p_g)
    if is_correct:
        # P(L|Correct) = [P(L_n-1) * (1 - P(S))] / [P(L_n-1) * (1 - P(S)) + (1 - P(L_n-1)) * P(G)]
        p_l_given_evidence = (p_l * (1 - p_s)) / (
            (p_l * (1 - p_s)) + ((1 - p_l) * p_g)
        )
    else:
        # P(L|Incorrect) = [P(L_n-1) * P(S)] / [P(L_n-1) * P(S) + (1 - P(L_n-1)) * (1 - P(G))]
        p_l_given_evidence = (p_l * p_s) / (
            (p_l * p_s) + ((1 - p_l) * (1 - p_g))
        )
        
    # P(L_n) = P(L|Evidence) + (1 - P(L|Evidence)) * P(T)
    new_probability = p_l_given_evidence + ((1 - p_l_given_evidence) * p_t)
    
    return new_probability

def bounded_bkt_update(p_l, p_t, p_s, p_g, is_correct, *, max_prob=MAX_BKT_PROBABILITY):
    """Apply standard BKT update with an epistemic upper ceiling (default 0.96).

    Prevents probability saturation at 0.99999+ where subsequent incorrect answers
    cannot meaningfully pull mastery downward.
    """
    prior = min(float(p_l), max_prob)
    updated = update_bkt_probability(prior, p_t, p_s, p_g, is_correct)
    return min(max_prob, updated)


def process_student_interaction(user_mastery, is_correct, *, effective_p_g=None):
    """
    Updates the UserMastery record in the database based on a new interaction.
    If the probability meets or exceeds the mastery threshold (0.95), marks the skill as mastered.
    """
    new_prob = bounded_bkt_update(
        p_l=user_mastery.p_l,
        p_t=user_mastery.p_t,
        p_s=user_mastery.p_s,
        p_g=user_mastery.p_g if effective_p_g is None else effective_p_g,
        is_correct=is_correct
    )
    
    # Update the prior_knowledge for the next iteration
    user_mastery.p_l = new_prob
    
    # Check Mastery Gate threshold
    from api.mastery import MASTERY_THRESHOLD
    user_mastery.is_mastered = new_prob >= MASTERY_THRESHOLD
        
    user_mastery.save()
    return user_mastery

