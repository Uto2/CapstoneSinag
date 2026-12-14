"""ORM adapter for the pure adaptive machine. Caller holds class/user locks."""
from copy import deepcopy
from django.utils import timezone
from rest_framework.exceptions import ValidationError, PermissionDenied
from sinag_core.models import UserMastery, UserMicroSkillMastery, QuestAttempt, Interaction, Hint, RewardLedger
from api.assessment_policy import reviewed_exclusion
from api.grading import grade_answer, InvalidAnswerPattern
from api.rewards import post_reward
from . import adaptive
from .tiers import DEFAULT_POLICY, WEIGHTED_POLICY, MODEL_VERSION, resolve_parameters
from .utils import MAX_BKT_PROBABILITY, update_bkt_probability


def pool_from_snapshot(snapshot):
    groups = {}
    for row in snapshot:
        groups.setdefault(str(row['problem_id']), []).append(row)
    pool = []
    for pid, rows in groups.items():
        direct = [r for r in rows if r.get('presentation') == 'direct']
        scaffolds = sorted([r for r in rows if r.get('presentation') == 'scaffold'], key=lambda r: (r['step_order'], str(r['id'])))
        if len(direct) != 1 or len(scaffolds) > 6 or len(direct)+len(scaffolds) != len(rows):
            raise ValidationError('Adaptive problems require one direct step and zero to six scaffolds.')
        r = direct[0]
        if not r.get('family_id') or any(not x.get('micro_skill_id') or not x.get('micro_active') or str(x.get('micro_parent_id')) != str(x['skill_id']) for x in rows):
            raise ValidationError('Adaptive pool needs active same-topic micro-skills and problem families.')
        pool.append({'id': pid, 'tier': r['difficulty_tier'], 'family_id': r['family_id'],
            'micro_skill_id': str(r['micro_skill_id']), 'direct': str(r['id']), 'scaffolds': [str(x['id']) for x in scaffolds]})
    return pool


def initialize(user, attempt, classroom):
    if not classroom.adaptive_engine_enabled:
        raise PermissionDenied('Adaptive learning is not enabled for this class.')
    try: config = adaptive.configuration(attempt.quest.adaptive_config)
    except ValueError as e: raise ValidationError(str(e))
    pool = available_pool(attempt)
    mastery = UserMastery.objects.filter(user=user, skill=attempt.quest.skill).first()
    state = adaptive.initial_state(adaptive.place(mastery.p_l if mastery else None, config.get('start_tier'), mastery.current_tier if mastery and mastery.model_version == MODEL_VERSION else None))
    state.update(config=config, micro_scores={str(m): p for m,p in UserMicroSkillMastery.objects.filter(user=user, micro_skill__skill=attempt.quest.skill).values_list('micro_skill_id','p_l')}, pending=[], assisted_problems=[], scaffold_results={}, exposed_families=[])
    # Fixed snapshots expose all steps; adaptive snapshots expose only served steps.
    for snapshot, served, previous in QuestAttempt.objects.filter(student=user, quest__skill=attempt.quest.skill).exclude(pk=attempt.pk).values_list('content_snapshot','served_step_ids','adaptive_state'):
        for row in snapshot:
            if previous and str(row['id']) not in served: continue
            family = row.get('family_id') or (row.get('assessment_metadata') or {}).get('family_id')
            if family: state['exposed_families'].append(family)
    state['exposed_families'] = sorted(set(state['exposed_families']))
    attempt.adaptive_state = state
    attempt.evidence_policy_version = classroom.mastery_evidence_policy if classroom.mastery_evidence_policy == WEIGHTED_POLICY else DEFAULT_POLICY
    attempt.expires_at = None
    if attempt.quest.content_origin=='remediation' and attempt.mode=='practice':state['scaffold_mode']=True
    choose_next(attempt, pool)
    if not state.get('next_step_id') and not attempt.adaptive_state.get('next_step_id'):
        raise ValidationError('No fresh problem families remain in this adaptive pool.')
    attempt.save(update_fields=['adaptive_state','served_step_ids','evidence_policy_version','expires_at'])


def choose_next(attempt, pool):
    s = attempt.adaptive_state
    if s['pending']:
        step_id = s['pending'][0]
    else:
        p = adaptive.select_next(pool, s, s['micro_scores'], attempt.pk, s['exposed_families'])
        step_id = p['direct'] if p else None
        if p and s['scaffold_mode'] and p['scaffolds']:
            s['pending'] = p['scaffolds'] + [p['direct']]
            s['assisted_problems'].append(p['id']); step_id = s['pending'][0]
    s['next_step_id'] = step_id
    if step_id and step_id not in attempt.served_step_ids: attempt.served_step_ids.append(step_id)


def public_state(attempt):
    s = attempt.adaptive_state
    return {'delivery_mode':'adaptive', 'tier':s['tier'], 'tier_path':s['tier_path'],
        'next_step_id':s.get('next_step_id'), 'served_step_ids':attempt.served_step_ids,
        'terminal_reason':attempt.terminal_reason or None, 'selection_mismatch':s['selection_mismatch'],
        'machine_version':s['machine_version'], 'unlocked_skill_ids':s.get('unlocked_skill_ids',[]), 'skipped_direct_items':s.get('skipped_direct_items',0), 'micro_skill_probabilities':s['micro_scores']}


def submit(user, step, attempt, classroom, data, event_id, occurred_at, payload_hash):
    from api.completion import finalize_attempt
    from api.mastery import mastery_state, is_homework_attempt
    if not classroom.adaptive_engine_enabled or not attempt.adaptive_state:
        raise PermissionDenied('Adaptive learning is disabled or this run is not initialized.')
    if attempt.quest.content_origin == 'core_pool':
        from api.core_releases import system_verified
        if not system_verified(attempt.core_pool_release):
            raise PermissionDenied('This Core Pool release is no longer available.')
    if step.problem.revoked_at:
        interaction=Interaction.objects.create(user=user,step=step,attempt=attempt,is_correct=False,
            mastery_eligible=False,evidence_exclusion_reason='revoked_content',evidence_audit={'origin':attempt.origin},
            event_id=event_id,occurred_at=occurred_at,payload_hash=payload_hash,normalized_answer='',xp_awarded=0)
        refresh_revocations(attempt)
        result={'event_id':str(event_id),'is_correct':False,'xp_awarded':0,'mastery_eligible':False,
            'evidence_exclusion_reason':'revoked_content','revoked_content':True,'adaptive':public_state(attempt)}
        interaction.response_payload=result;interaction.save(update_fields=['response_payload'])
        return result
    s = attempt.adaptive_state; pool = available_pool(attempt)
    sid = str(step.pk)
    row = next(r for r in attempt.content_snapshot if str(r['id']) == sid)
    problem = next(p for p in pool if p['id'] == str(row['problem_id']))
    direct = row['presentation'] == 'direct'
    if sid != s.get('next_step_id'):
        # Divergent selection is accepted only for a fresh direct problem, never
        # an arbitrary scaffold, repeated family, or bypass of pending learning.
        if s['pending'] or not direct or problem['id'] in s['served_problem_ids'] or problem['family_id'] in set(s['families_seen']+s['exposed_families']):
            raise PermissionDenied('This step is not a fresh selectable adaptive item.')
        s['selection_mismatch'] += 1
        if sid not in attempt.served_step_ids: attempt.served_step_ids.append(sid)
    hints = list(Hint.objects.filter(student=user, step=step).values_list('attempt_id', flat=True))
    hint_count = hints.count(attempt.pk)
    previous = list(Interaction.objects.filter(user=user, step=step).values('attempt_id','is_correct'))
    ever_seen = bool(previous)
    assisted = problem['id'] in s['assisted_problems'] or not direct
    from api.mastery import is_teacher_generated_quiz
    teacher_quiz_run = is_teacher_generated_quiz(attempt.quest)
    homework_run = is_homework_attempt(attempt)
    exclusion = (
        'practice' if (attempt.mode == 'practice' and attempt.quest.content_origin != 'remediation')
        else 'homework' if homework_run
        else 'scaffolded_assessment' if assisted
        else 'previously_seen' if ever_seen
        else ''
    )
    if not exclusion and hints and (attempt.evidence_policy_version != WEIGHTED_POLICY or not hint_count): exclusion='hinted'
    if not exclusion:
        if attempt.quest.content_origin == 'core_pool':
            from api.assessment_policy import core_review_exclusion
            exclusion=core_review_exclusion(attempt,row)
        else: exclusion=reviewed_exclusion(row, classroom.teacher_id)
    if not exclusion and attempt.quest.content_origin != 'core_pool' and ((row.get('assessment_metadata') or {}).get('family_id') != problem['family_id']): exclusion='missing_evidence_tags'
    if not exclusion and problem['family_id'] in s['exposed_families']: exclusion='previously_exposed_family'
    # Refresh historical exposure in case another run served this family since start.
    if not exclusion:
        histories = QuestAttempt.objects.filter(student=user, quest__skill_id=row['skill_id']).exclude(pk=attempt.pk).values_list('content_snapshot','served_step_ids','adaptive_state')
        if any((not st or str(r['id']) in served) and (r.get('family_id') or (r.get('assessment_metadata') or {}).get('family_id')) == problem['family_id'] for snap,served,st in histories for r in snap):
            exclusion='previously_exposed_family'
    if not exclusion and problem['family_id'] in s['eligible_families']: exclusion='repeated_problem_family'
    try:
        correct, normalized = grade_answer(row['expected_regex'], str(data.get('answer','')), step_type=row['step_type'], options=row['options'],answer_spec=row.get('answer_spec'))
    except (ValueError, InvalidAnswerPattern) as e:
        raise ValidationError({'code':'adaptive_grading_error','detail':str(e)})
    if step.problem.revoked_at: exclusion = 'revoked_content'
    eligible = not exclusion
    mastery = UserMastery.objects.filter(user=user, skill_id=row['skill_id']).first()
    before = mastery.p_l if mastery else None; was_mastered = mastery_state(mastery)['is_mastered']
    params = {}; topic_p = before if before is not None else .3
    if eligible:
        if mastery is None: mastery = UserMastery.objects.create(user=user, skill_id=row['skill_id'])
        t,sl,g,params = resolve_parameters(mastery, problem['tier'], row['step_type'], row['options'], attempt.evidence_policy_version, hints=hint_count, correct=correct)
        topic_p = min(MAX_BKT_PROBABILITY, update_bkt_probability(min(float(mastery.p_l), MAX_BKT_PROBABILITY),t,sl,g,correct))
    micro = None
    micro_before = None
    micro_params = {}
    if not homework_run:
        micro, _ = UserMicroSkillMastery.objects.get_or_create(user=user, micro_skill_id=row['micro_skill_id'])
        micro_before = micro.p_l
        t,sl,g,micro_params = resolve_parameters(micro, problem['tier'], row['step_type'], row['options'], attempt.evidence_policy_version, hints=hint_count, correct=correct, diagnostic=True)
        micro.p_l=min(MAX_BKT_PROBABILITY, update_bkt_probability(min(float(micro.p_l), MAX_BKT_PROBABILITY),t,sl,g,correct)); micro.observations+=1
        micro.consecutive_errors = 0 if correct else micro.consecutive_errors+1
        eligible_window=(micro.recent[-1].get('eligible_window',[]) if micro.recent else [])
        if eligible: eligible_window=(eligible_window+[{'before':before if before is not None else .3,'after':topic_p,'event':str(event_id)}])[-4:]
        first_response=direct and not any(x['attempt_id']==attempt.pk for x in previous)
        error_counts=s.setdefault('struggle_errors',{})
        attempt_errors=error_counts.get(str(micro.micro_skill_id),0)+int(first_response and not correct)
        error_counts[str(micro.micro_skill_id)]=attempt_errors
        micro.recent=(micro.recent+[{'c':correct,'tier':problem['tier'],'hint':bool(hint_count),'scaffold':not direct,'at':occurred_at.isoformat(),'event':str(event_id),'first':first_response,'attempt':str(attempt.pk),'eligible':eligible,'before':before,'after':topic_p,'eligible_window':eligible_window,'attempt_errors':attempt_errors}])[-6:]; micro.save()
        s['micro_scores'][str(row['micro_skill_id'])]=micro.p_l
    if s['pending'] and s['pending'][0]==sid: s['pending'].pop(0)
    exhausted=False
    if not direct:
        outcomes=s['scaffold_results'].setdefault(problem['id'],[]); outcomes.append(correct)
        exhausted = len(outcomes)==len(problem['scaffolds']) and not any(outcomes)
    s=adaptive.apply_outcome(s, correct=correct, independent=eligible and not hint_count and not assisted,
        direct=direct and not any(x['attempt_id']==attempt.pk for x in previous), tier=problem['tier'], family_id=problem['family_id'], problem_id=problem['id'], scaffold_exhausted=exhausted, config=s['config'])
    if direct and not correct and problem['scaffolds'] and not assisted:
        s['pending']=problem['scaffolds'] + ([sid] if attempt.mode=='practice' else [])
        s['assisted_problems'].append(problem['id'])
    attempt.adaptive_state=s
    reason=adaptive.is_terminal(s,topic_p,config=s['config'])
    if not reason:
        choose_next(attempt,pool)
        reason=adaptive.is_terminal(s,topic_p,exhausted=not s.get('next_step_id'),config=s['config'])
    # Finish already-open scaffolds before normal completion, but not Fast-Track/handoff.
    if s['pending'] and reason in ('max_items','pool_exhausted'):
        reason=''
        choose_next(attempt,pool)
    s['terminal_reason']=reason; attempt.terminal_reason=reason
    if reason: s['next_step_id']=None
    unlocked = []
    if not homework_run and reason == 'fast_track' and not was_mastered:
        unlocked = newly_unlocked(user, classroom, row['skill_id'])
    s['unlocked_skill_ids']=unlocked
    s['skipped_direct_items']=max(0,len(pool)-s['served_direct']) if (not homework_run and reason=='fast_track') else 0
    if mastery and eligible:
        mastery.p_l=topic_p; mastery.current_tier=s['tier']; mastery.model_version=MODEL_VERSION
        mastery.is_mastered=(was_mastered and topic_p>=.95) or reason=='fast_track'
        if mastery.is_mastered and not mastery.mastered_at: mastery.mastered_at=timezone.now()
        if reason=='fast_track': mastery.fast_tracked_at=timezone.now()
        mastery.save()
    params.update(topic_mastered=mastery_state(mastery)['is_mastered'], micro_before=micro_before, micro_after=micro.p_l if micro else None, micro_parameters=micro_params)
    xp=0
    if correct and not any(x['is_correct'] for x in previous):
        xp=max(1,row['xp_reward']//2) if hint_count else row['xp_reward']
        post_reward(user,f'step:{step.pk}',xp,'step_completion',metadata={'attempt_id':str(attempt.pk),'event_id':str(event_id)})
    bonus=0
    if not homework_run and reason=='fast_track' and not RewardLedger.objects.filter(user=user,source_key=f'mastery:{row["skill_id"]}').exists():
        bonus=min(100,50+5*max(0,len(pool)-s['served_direct']))
        post_reward(user,f'mastery:{row["skill_id"]}',bonus,'mastery_bonus',metadata={'attempt_id':str(attempt.pk),'event_id':str(event_id)})
    interaction=Interaction.objects.create(user=user,step=step,attempt=attempt,is_correct=correct,used_hint=bool(hint_count),xp_awarded=xp,normalized_answer=normalized,
        mastery_eligible=eligible,evidence_exclusion_reason=exclusion,mastery_before=before,mastery_after=mastery.p_l if mastery else None,mastery_parameters=params,
        evidence_policy_version=attempt.evidence_policy_version,evidence_audit={'origin':attempt.origin,'family_id':problem['family_id'],'subskill_id':str(row['micro_skill_id']),'enforced':True},
        difficulty_tier=problem['tier'],micro_skill_id=row['micro_skill_id'],scaffold_depth=0 if direct else problem['scaffolds'].index(sid)+1,
        client_provisional=data.get('client_provisional') if isinstance(data.get('client_provisional'),dict) else {},
        event_id=event_id,occurred_at=occurred_at,payload_hash=payload_hash,submission_index=1+sum(x['attempt_id']==attempt.pk for x in previous))
    if not homework_run:
        from api.struggle import detect
        detect(user,attempt,micro,topic_p,scaffold_exhausted=exhausted)
    attempt.save(update_fields=['adaptive_state','served_step_ids','terminal_reason'])
    completion=finalize_attempt(user,attempt)
    if not homework_run and attempt.quest.content_origin=='remediation' and attempt.mode=='assessment' and attempt.completed_at:
        from api.remediation import resolve_struggle_followup
        resolve_struggle_followup(user,attempt,micro,eligible and correct and not hints)
    if mastery is not None:
        if completion.get('mastery_calibrated') or completion.get('quest_complete'):
            mastery.refresh_from_db()
    else:
        mastery = UserMastery.objects.filter(user=user, skill_id=row['skill_id']).first()
    m_state = mastery_state(mastery)
    result={'message':'Interaction processed.','is_correct':correct,'bkt_probability':round(mastery.p_l,4) if mastery else None,
        **{k:v for k,v in m_state.items() if k in ('is_mastered','mastery_status','mastery_band','mastery_band_label','remediation_focus','consecutive_failures')},
        'mastery_eligible':eligible,'evidence_exclusion_reason':exclusion,'just_mastered':not was_mastered and reason=='fast_track',
        'needs_remedial':reason=='struggle_handoff' or bool(completion.get('remediation_triggered', False)),
        'assessment_score':completion.get('assessment_score'),
        'remediation_plan_id':completion.get('remediation_plan_id'),
        'struggle_topic':step.skill.name,'xp_awarded':xp,'bonus_xp':bonus,
        'current_xp':user.current_xp,'lifetime_xp':user.lifetime_xp,'event_id':str(event_id),'completion':completion,
        'adaptive':public_state(attempt),'unlocked_skill_ids':unlocked,
        'feedback':{'expected_answer':row.get('expected_display') if attempt.mode=='practice' or attempt.completed_at else None,'review_available':bool(attempt.completed_at)}}
    interaction.response_payload=result; interaction.save(update_fields=['response_payload'])
    return result


def newly_unlocked(user, classroom, skill_id):
    from types import SimpleNamespace
    from api.availability import prerequisite_status, graph_has_cycle
    from api.mastery import mastered_filter
    edges = list(classroom.skill_prerequisites.values_list('skill_id','required_skill_id'))
    mastered = {str(pk) for pk in UserMastery.objects.filter(mastered_filter(), user=user).values_list('skill_id',flat=True)}
    ctx = SimpleNamespace(edges=edges,cyclic=graph_has_cycle(edges),mastered=mastered)
    candidates = sorted({str(a) for a,b in edges})
    before = {pk for pk in candidates if prerequisite_status(user,classroom,SimpleNamespace(pk=pk),ctx)['available']}
    ctx.mastered = mastered | {str(skill_id)}
    return [pk for pk in candidates if pk not in before and prerequisite_status(user,classroom,SimpleNamespace(pk=pk),ctx)['available']]


def available_pool(attempt):
    pool=pool_from_snapshot(attempt.content_snapshot)
    if attempt.quest.content_origin not in ('core_pool', 'question_bank'): return pool
    from sinag_core.models import Problem
    revoked={str(x) for x in Problem.objects.filter(quest=attempt.quest,revoked_at__isnull=False).values_list('pk',flat=True)}
    return [p for p in pool if p['id'] not in revoked]


def refresh_revocations(attempt):
    if attempt.quest.content_origin not in ('core_pool', 'question_bank') or not attempt.adaptive_state: return
    pool=available_pool(attempt)
    allowed={x for p in pool for x in [p['direct'],*p['scaffolds']]}
    state=attempt.adaptive_state
    previous_revoked=state.get('revoked_step_ids',[])
    state['revoked_step_ids']=sorted(str(r['id']) for r in attempt.content_snapshot if str(r['id']) not in allowed)
    state['pending']=[x for x in state['pending'] if x in allowed]
    if state.get('next_step_id') and state['next_step_id'] not in allowed:
        choose_next(attempt,pool)
        if not state.get('next_step_id'):
            state['terminal_reason']='pool_exhausted';attempt.terminal_reason='pool_exhausted'
        attempt.save(update_fields=['adaptive_state','served_step_ids','terminal_reason'])
    elif previous_revoked != state['revoked_step_ids']:
        attempt.save(update_fields=['adaptive_state'])
