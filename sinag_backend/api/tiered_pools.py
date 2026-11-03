"""Tiered draft validation. AI repair is permissive; teacher publication is strict."""
import copy
import hashlib
import json
import logging
import re
from functools import lru_cache
from pathlib import Path
from collections import Counter
from rest_framework.exceptions import ValidationError
from sinag_core.models import MicroSkill, QuestAttempt, Interaction

SCHEMA='sinag://ai/tiered-pool/v1'
log=logging.getLogger(__name__)
ROOT=Path(__file__).resolve().parents[2]

def fingerprint(payload):return hashlib.sha256(json.dumps(payload,sort_keys=True,separators=(',',':'),ensure_ascii=False).encode()).hexdigest()

@lru_cache(maxsize=1)
def catalog():
    mapping=json.loads((ROOT/'sinag_shared/adaptive/visual_topic_modes.json').read_text(encoding='utf-8'))['topics']
    seeds=json.loads((ROOT/'sinag_backend/sinag_core/fixtures/matatag_microskills.json').read_text(encoding='utf-8'))
    return mapping,seeds

def whitelist(skill):return list(MicroSkill.objects.filter(skill=skill,is_active=True).order_by('sort_order','code').values('code','name','description'))

def visual_modes(skill, micros=None):
    mapping,seeds=catalog();names={skill.name.casefold()};codes={m['code'] for m in (micros if micros is not None else whitelist(skill))}
    rows=seeds.get('micro_skills',seeds.get('microskills',[]))
    for row in rows:
        if row['code'] in codes:names.add(row['parent_topic'].casefold())
    result={m for row in mapping if row['grade']==skill.grade_level and row['topic'].casefold() in names for m in row['modes']}
    # Unknown/local topics can always request plain text; do not infer a visual mapping.
    return sorted(result)

def exposed(classroom):
    from .remediation import question_key
    texts=set();families=set()
    for snapshot,served,adaptive in QuestAttempt.objects.filter(class_ref=classroom).values_list('content_snapshot','served_step_ids','adaptive_state').iterator():
        served=set(map(str,served or []))
        for row in snapshot:
            if adaptive and str(row['id']) not in served:continue
            text=row.get('problem__text') or row.get('problem_text') or row.get('text')
            if text:texts.add(question_key(text))
            family=row.get('family_id') or (row.get('assessment_metadata') or {}).get('family_id')
            if family:families.add(family)
    for text,family in Interaction.objects.filter(attempt__class_ref=classroom).values_list('step__problem__text','step__problem__family_id').distinct():
        texts.add(question_key(text))
        if family:families.add(family)
    return texts,families

def normalize_pool(payload,skill,*,repair=False,allowed_modes=None,avoid=None):
    from verification_engine.publication import _normalized_problem
    from .widget_schema import validate_widget,validate_answer_spec,validate_content
    from .remediation import question_key
    if not isinstance(payload,dict) or payload.get('schema')!=SCHEMA or len(json.dumps(payload))>120000:raise ValidationError('Invalid or oversized tiered pool.')
    if payload.get('skill_id') not in [None,str(skill.pk)]:raise ValidationError('Pool topic does not match review context.')
    n=payload.get('per_tier');problems=payload.get('problems');title=payload.get('quest_name')
    if type(n) is not int or not 1<=n<=5 or not isinstance(problems,list) or not 0<=len(problems)<=15 or not isinstance(title,str) or not 0<len(title.strip())<=100:raise ValidationError('Provide 1–5 problems per tier and a title.')
    active={m['code'] for m in whitelist(skill)};modes=set(visual_modes(skill)) if allowed_modes is None else set(allowed_modes)
    warnings=[];out=[];families=set();texts=set();avoid_text,avoid_family=avoid or (set(),set())
    def warn(code,index):
        warnings.append({'code':code,'problem':index+1});log.warning('tiered_pool_validation code=%s problem=%s',code,index+1)
    for i,raw in enumerate(problems):
        if not isinstance(raw,dict):raise ValidationError('Each problem must be an object.')
        p=copy.deepcopy(raw);tier=str(p.get('difficulty_tier','')).lower();family=p.get('family_id')
        if tier not in ['easy','medium','hard'] or not isinstance(family,str) or not re.fullmatch(r'[a-zA-Z0-9_-]{1,64}',family) or family in families:raise ValidationError('Use a unique family_id of at most 64 characters for each problem and a valid tier.')
        families.add(family);text=p.get('problem_text','')
        if not isinstance(text,str):raise ValidationError('Problem text must be a string.')
        key=question_key(text)
        if not key or key in texts:raise ValidationError('Problems must be distinct and non-empty.')
        texts.add(key)
        if key in avoid_text or family in avoid_family:
            if repair:warn('exposed_problem_removed',i);continue
            raise ValidationError('This pool repeats a problem/family exposed in its class.')
        if 'steps' not in p:
            scaffolds=p.get('scaffold_steps',[])
            if not isinstance(scaffolds,list) or len(scaffolds)>6 or any(not isinstance(s,dict) for s in scaffolds) or not isinstance(p.get('direct_step'),dict):raise ValidationError('Provide one direct step and at most six scaffolds.')
            p['steps']=[{**s,'presentation':'scaffold'} for s in scaffolds]+[{**p['direct_step'],'presentation':'direct'}]
        steps=p['steps']
        if not isinstance(steps,list) or not 1<=len(steps)<=7 or any(not isinstance(s,dict) for s in steps) or sum(s.get('presentation')=='direct' for s in steps)!=1 or any(s.get('presentation') not in ['direct','scaffold'] for s in steps):raise ValidationError('Provide exactly one direct step and zero to six scaffolds.')
        config=p.get('visual_widget_config') or p.get('widget_config') or {};valid_config=True
        if config:
            try:
                validate_widget(config)
                if config['mode'] not in modes:raise ValidationError('Visual mode not mapped to this topic.')
            except (ValidationError,TypeError,ValueError):valid_config=False
        for step in steps:
            code=step.get('micro_skill_code',step.get('micro_skill'))
            if not isinstance(code,str) or code not in active:
                if not repair and code is not None:raise ValidationError('Micro-skill must be active and belong to this topic.')
                code=None;warn('micro_skill_requires_review',i)
            step['micro_skill_code']=code;step.pop('micro_skill',None)
            if step.get('step_type')=='widget':
                try:
                    if not config or not valid_config:raise ValidationError('Invalid widget')
                    validate_answer_spec(step.get('answer_spec'),config)
                except (ValidationError,TypeError,ValueError):
                    if not repair:raise ValidationError('Fix the visual widget or switch this step to plain text.')
                    fallback=step.get('fallback') if isinstance(step.get('fallback'),dict) else {}
                    answer=fallback.get('answer_plain',step.get('answer_plain',''));options=fallback.get('options',step.get('options',[]))
                    step['step_type']='multiple_choice' if isinstance(options,list) and len(options)>=2 and answer in options else 'text_input'
                    step['answer_plain']=answer if isinstance(answer,str) else '';step['options']=options if step['step_type']=='multiple_choice' else []
                    step.pop('answer_spec',None);step.pop('regex',None)
                    try:_normalized_problem({'problem_text':'Fallback','steps':[{k:v for k,v in step.items() if k not in ['fallback','widget_config']}]})
                    except (ValidationError,ValueError,TypeError):
                        step.update(step_type='text_input',answer_plain='',options=[],answer_latex='',expected_display='')
                    warn('widget_downgraded',i)
            if step.get('step_type')!='widget':step.pop('answer_spec',None)
            if step.get('step_type')=='widget':step['answer_plain']=''
            for display_key in ['answer_latex','expected_display']:
                if isinstance(step.get(display_key),str) and len(step[display_key])>255:
                    if not repair:raise ValidationError('Answer display text must be at most 255 characters.')
                    step[display_key]='';warn('answer_display_removed',i)
            step.pop('fallback',None);step.pop('widget_config',None)
        p['visual_widget_config']=config if valid_config and any(s.get('step_type')=='widget' for s in steps) else {}
        p.pop('widget_config',None);p.pop('direct_step',None);p.pop('scaffold_steps',None);p.pop('provenance',None)
        normalized=_normalized_problem(p,problem_index=i,allow_incomplete=True)
        out.append({**normalized,'difficulty_tier':tier,'family_id':family})
    result={'schema':SCHEMA,'delivery_mode':'adaptive','skill_id':str(skill.pk),'quest_name':title.strip(),'per_tier':n,'problems':out,'warnings':warnings}
    validate_content(result);return result

def readiness(payload,skill):
    if Counter(p['difficulty_tier'] for p in payload['problems'])!={k:payload['per_tier'] for k in ['easy','medium','hard']}:raise ValidationError('Restore the requested Easy/Medium/Hard tier balance before approval.')
    codes={m['code'] for m in whitelist(skill)}
    for p in payload['problems']:
        for s in p['steps']:
            if s.get('micro_skill_code') not in codes:raise ValidationError('Choose an active topic micro-skill for every step before approval.')
            if s.get('needs_answer') or not s.get('regex'):raise ValidationError('Enter and verify every plain-text/MCQ fallback answer before approval.')
    return payload
