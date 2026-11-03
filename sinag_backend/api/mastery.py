MASTERY_THRESHOLD = 0.95
EVIDENCE_POLICY = 'independent-first-v2'
BKT_MODEL_VERSION = 'format-aware-guess-v1'


def mastery_state(record):
    if record is None:
        return {'p_l': None, 'is_mastered': False, 'mastery_status': 'not_assessed', 'mastery_threshold': MASTERY_THRESHOLD}
    mastered = record.p_l >= MASTERY_THRESHOLD and (record.model_version != 'bkt-tiered-v1' or record.is_mastered)
    return {'p_l': record.p_l, 'is_mastered': mastered,
        'mastery_status': 'mastered' if mastered else 'learning', 'mastery_threshold': MASTERY_THRESHOLD}


def mastered_filter():
    from django.db.models import Q
    return Q(p_l__gte=MASTERY_THRESHOLD) & (~Q(model_version='bkt-tiered-v1') | Q(is_mastered=True))
