"""Owned, released, run-bound packs. Never serialize model objects wholesale."""
import hashlib
import json
from django.conf import settings
from rest_framework.exceptions import PermissionDenied, ValidationError
from sinag_core.models import ScaffoldedStep, UserMastery, MicroSkill
from .completion import readable_attempt, quest_snapshot, content_version
from .answer_hashing import answer_key
from .assessment_policy import reviewed_exclusion
from bkt_engine.runtime import pool_from_snapshot
from bkt_engine.tiers import PARAMETERS, MODEL_VERSION


def build_pack(user, quest, attempt_id):
    if user.role != 'student': raise PermissionDenied('Only the student can download this run.')
    run = readable_attempt(user,quest,attempt_id)
    if quest.delivery_mode != 'adaptive' or not run.adaptive_state or not run.class_ref.adaptive_engine_enabled:
        raise PermissionDenied('Adaptive learning is not enabled for this run.')
    if quest.content_origin != 'question_bank' and content_version(quest_snapshot(quest)) != run.content_version:
        raise ValidationError('Content changed. Refresh the run.')
    from bkt_engine.runtime import refresh_revocations
    refresh_revocations(run)
    rows = run.content_snapshot
    # Stable per-run public salt (not an authorization token).
    pepper = hashlib.sha256((str(run.pk)+settings.SECRET_KEY).encode()).hexdigest()
    extra = {str(s.pk):s for s in ScaffoldedStep.objects.filter(pk__in=run.step_ids).select_related('problem')}
    steps=[]
    for r in rows:
        sid=str(r['id']); spec=extra[sid]
        step={k:r[k] for k in ('instruction','step_type','options','presentation','difficulty_tier','family_id','micro_skill_id')}
        step.update(id=sid,problem_id=str(r['problem_id']),problem_text=r['problem__text'],
            answer_key=answer_key(r,hashlib.sha256((pepper+sid).encode()).hexdigest()),
            topic_reviewed=not (__import__('api.assessment_policy',fromlist=['core_review_exclusion']).core_review_exclusion(run,r) if quest.content_origin=='core_pool' else reviewed_exclusion(r,run.class_ref.teacher_id)))
        if run.mode == 'practice':
            step.update(answer_spec=r.get('answer_spec',spec.answer_spec))
        config=r.get('widget_config')
        if config:
            from .widget_schema import validate_widget
            step['widget_config']=validate_widget(config)
        steps.append(step)
    mastery=UserMastery.objects.filter(user=user,skill=quest.skill).first()
    body={'schema':'sinag.adaptive-pack.v1','content_origin':quest.content_origin,'owner_id':str(user.pk),'quest_id':str(quest.pk),
        'attempt_id':str(run.pk),'content_version':run.content_version,'mode':run.mode,
        'model_version':MODEL_VERSION,'policy':run.evidence_policy_version,
        'tier_parameters':{k:dict(zip(('p_t','p_s','p_g'),v)) for k,v in PARAMETERS.items()},
        'pool':pool_from_snapshot(rows),'steps':steps,'state':run.adaptive_state,
        'served_step_ids':run.served_step_ids,'topic_p_l':mastery.p_l if mastery else .3,
        'micro_skills':list(MicroSkill.objects.filter(pk__in=[r['micro_skill_id'] for r in rows]).values('id','code','name'))}
    from .workspace_policy import calculator_policy
    body['workspace_policy']=calculator_policy(user,quest,run.class_ref,issued_at=run.started_at)
    body=json.loads(json.dumps(body,default=str))
    body['pack_version']=hashlib.sha256(json.dumps(body,sort_keys=True).encode()).hexdigest()
    return body
