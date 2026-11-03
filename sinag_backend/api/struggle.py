"""Bounded detection from already locked adaptive state; no model/provider reads."""
from datetime import timedelta
from django.db import connection
from django.utils import timezone
from sinag_core.models import StruggleEvent
ACTIVE=('open','seen','drafting','in_review','released')


def trigger_for(recent, *, attempt_id, topic_p, scaffold_exhausted=False, terminal=''):
    if terminal=='struggle_handoff': return 'struggle_handoff'
    if scaffold_exhausted: return 'scaffold_exhausted'
    first=[r for r in recent if r.get('first',False)]
    if (recent and recent[-1].get('attempt')==str(attempt_id) and recent[-1].get('attempt_errors',0)>=2) or sum(not r['c'] for r in first if r.get('attempt')==str(attempt_id))>=2 or (len(recent)>=5 and sum(not r['c'] for r in recent[-5:])>=3):
        return 'repeated_error'
    eligible=(recent[-1].get('eligible_window') if recent else None) or [r for r in recent if r.get('eligible') and r.get('before') is not None and r.get('after') is not None][-4:]
    if topic_p<.60 and len(eligible)==4 and abs(eligible[-1]['after']-eligible[0]['before'])<.02: return 'stagnation'
    return None


def record_event(user, attempt, micro, trigger, evidence, *, source='server_detected', event_id=None):
    # Caller holds the student row lock. INSERT..SELECT makes cooldown/debounce
    # one statement on both SQLite and PostgreSQL; unique index is the last guard.
    if not trigger or not attempt.class_ref.struggle_alerts_enabled:return None
    event=StruggleEvent(student=user,class_ref_id=attempt.class_ref_id,skill_id=attempt.quest.skill_id,
        micro_skill_id=micro.micro_skill_id,attempt=attempt,trigger=trigger,evidence=evidence,source=source,event_id=event_id)
    now=timezone.now();event.created_at=now
    fields=[f for f in event._meta.concrete_fields]
    quote=connection.ops.quote_name;table=quote(event._meta.db_table)
    values=[f.get_db_prep_save(getattr(event,f.attname),connection) for f in fields]
    sid=StruggleEvent._meta.get_field('student').target_field.get_db_prep_value(user.pk,connection)
    mid=StruggleEvent._meta.get_field('micro_skill').target_field.get_db_prep_value(micro.micro_skill_id,connection)
    cutoff=StruggleEvent._meta.get_field('resolved_at').get_db_prep_value(now-timedelta(hours=24),connection)
    sql=f"INSERT INTO {table} ({','.join(quote(f.column) for f in fields)}) SELECT {','.join(['%s']*len(fields))} WHERE NOT EXISTS (SELECT 1 FROM {table} WHERE student_id=%s AND micro_skill_id=%s AND (status IN ('open','seen','drafting','in_review','released') OR (status='dismissed' AND resolved_at>%s))) ON CONFLICT DO NOTHING RETURNING id"
    with connection.cursor() as cursor:
        cursor.execute(sql,values+[sid,mid,cutoff]);created=cursor.fetchone()
    return event if created else None


def detect(user,attempt,micro,topic_p,*,scaffold_exhausted=False):
    if not attempt.class_ref.struggle_alerts_enabled:return None
    trigger=trigger_for(micro.recent,attempt_id=attempt.pk,topic_p=topic_p,scaffold_exhausted=scaffold_exhausted,terminal=attempt.terminal_reason)
    evidence={'interaction_event_ids':[r['event'] for r in micro.recent if r.get('event')], 'topic_p':topic_p,'trigger':trigger}
    event=record_event(user,attempt,micro,trigger,evidence)
    if event:
        attempt.adaptive_state.setdefault('struggle_event_ids',[]).append(str(event.pk))
    return event
