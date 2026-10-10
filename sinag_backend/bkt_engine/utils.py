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

def process_student_interaction(user_mastery, is_correct):
    """
    Updates the UserMastery record in the database based on a new interaction.
    If the probability exceeds 0.95 (95%), marks the skill as mastered.
    """
    new_prob = update_bkt_probability(
        p_l=user_mastery.p_l,
        p_t=user_mastery.p_t,
        p_s=user_mastery.p_s,
        p_g=user_mastery.p_g,
        is_correct=is_correct
    )
    
    # Update the prior_knowledge for the next iteration
    user_mastery.p_l = new_prob
    
    # Check Mastery Gate threshold
    from api.mastery import MASTERY_THRESHOLD
    user_mastery.is_mastered = new_prob >= MASTERY_THRESHOLD
        
    user_mastery.save()
    return user_mastery

