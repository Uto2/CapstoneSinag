"""One metadata-only contract for student curriculum lists and module headers."""


MASTERY_SEQUENCE_CODES = {
    'previous_topic_not_mastered',
    'previous_term_not_mastered',
    'prerequisite_not_mastered',
    'previous_topic_incomplete',
    'previous_topic_empty',
    'previous_term_incomplete',
}


def module_summary(module, completed, availability, *, excluded_quest_ids=None):
    excluded = excluded_quest_ids or set()
    items = [
        item for item in module.items.all()
        if item.status == 'published'
        and item.type != 'poll'
        and not (item.type == 'activity' and (getattr(item, 'ai_generated', False) or item.quest_id in excluded))
    ]
    ordered_items = sorted(items, key=lambda row: (row.order, row.created_at))
    completed_count = sum(item.pk in completed for item in items)
    locked = not availability['available']
    reading_unlocked = False
    return {
        'id': str(module.pk), 'title': module.title, 'description': module.description,
        'order': module.order, 'skill_id': str(module.skill_id), 'skill_name': module.skill.name, 'term_number': module.skill.term_number,
        'unlock_at': module.unlock_at.isoformat() if module.unlock_at else None,
        'prerequisite_id': str(module.prerequisite_id) if module.prerequisite_id else None,
        'is_locked': locked, 'lock_reason': availability['code'], 'availability': availability,
        'total_items': len(items), 'completed_items': completed_count,
        'is_complete': bool(items and completed_count == len(items)),
        'items': [
            {'id': str(item.pk), 'title': item.title, 'type': item.type, 'order': item.order,
             'resource_url': item.resource_url, 'has_document': bool(item.document), 'quest_id': str(item.quest_id) if item.quest_id else None,
             'is_completed': item.pk in completed}
            for item in ordered_items if not locked
        ],
        'locked_items': [
            {
                'id': str(item.pk),
                'title': item.title,
                'type': item.type,
                'order': item.order,
                'is_locked': not (reading_unlocked and item.type in ('note', 'ai_lesson')),
                'is_completed': (item.pk in completed) if (reading_unlocked and item.type in ('note', 'ai_lesson')) else False,
                **(
                    {'readable_while_locked': True}
                    if reading_unlocked and item.type in ('note', 'ai_lesson')
                    else {}
                ),
            }
            for item in ordered_items
            if locked and item.type in ('note', 'ai_lesson', 'activity')
        ],
    }
