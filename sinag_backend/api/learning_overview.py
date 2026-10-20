"""Student recommendations use the same availability decisions as assessment access."""
from .mastery import MASTERY_THRESHOLD, mastery_state


def learning_overview(modules, records):
    skills = {}
    for module in modules:
        state = mastery_state(records.get(module['skill_id']))
        module['mastery'] = state
        module['learning_status'] = ('locked' if module['is_locked'] else
            'mastered' if state['is_mastered'] else
            'needs_practice' if module['is_complete'] else 'in_progress' if module['completed_items'] else 'available')
        skills.setdefault(module['skill_id'], {
            'id': module['skill_id'], 'name': module['skill_name'], **state,
        })

    available = [m for m in modules if not m['is_locked'] and m['total_items']]
    # Completed work is not new evidence. Send learners needing more assessment
    # to their teacher rather than recommending an endless retry of the same quiz.
    next_module = next((m for m in available if not m['is_complete'] and not m['mastery']['is_mastered']), None)
    if next_module is None:
        next_module = next((m for m in available if not m['is_complete']), None)
    review = [m for m in available if m['is_complete'] and not m['mastery']['is_mastered']]
    return {
        'mastery_threshold': MASTERY_THRESHOLD,
        'skills': list(skills.values()),
        'mastered_skills': sum(s['is_mastered'] for s in skills.values()),
        'total_skills': len(skills),
        'recommended_module_id': next_module['id'] if next_module else None,
        'action_label': ('Check your starting skills' if next_module and
            next_module['mastery']['mastery_status'] == 'not_assessed' and
            all(i['type'] == 'activity' for i in next_module['items']) else 'Continue Learning') if next_module else None,
        'message': ('Complete the next activity. Mastery and activity completion are tracked separately.' if next_module else
            'Ask your teacher for a new independent assessment of skills that need practice.' if review else
            'Your assigned skills are mastered. Check the Library for additional work.' if skills and all(s['is_mastered'] for s in skills.values()) else
            'Check the learning path for release dates and prerequisite requirements.' if modules else
            'Your teacher’s published lessons will appear here.'),
    }
