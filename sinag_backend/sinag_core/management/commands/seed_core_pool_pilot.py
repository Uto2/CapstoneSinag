"""Explicit local engineering fixture; never claims teacher review."""
import json
import re
from pathlib import Path
from uuid import uuid5, NAMESPACE_URL
from django.conf import settings
from django.core.management.base import BaseCommand, CommandError
from django.db import transaction
from sinag_core.models import Skill, MicroSkill, QuestLine, Problem, ScaffoldedStep

class Command(BaseCommand):
    @transaction.atomic
    def handle(self, *args, **options):
        if settings.SETTINGS_MODULE != 'backend_core.local_preview_settings':
            raise CommandError('Pilot seed is restricted to local_preview_settings.')
        root=Path(__file__).parents[2]/'fixtures'
        fixture=json.loads((root/'core_pool_pilot.json').read_text())
        catalogue=json.loads((root/'matatag_microskills.json').read_text())
        skill,_=Skill.objects.get_or_create(name='Core pilot: angle pairs',grade_level=7,term_number=1)
        micros={}
        for r in catalogue['micro_skills']:
            if r['topic_key'] != fixture['topic_key']: continue
            micro,_=MicroSkill.objects.get_or_create(code=r['code'],defaults={'skill':skill,'name':r['name'],'description':r['description'],'is_active':r['is_active']})
            if micro.skill_id != skill.pk: raise CommandError('Existing catalogue mapping differs; do not reparent micro-skills.')
            micros[r['code']]=micro
        quest,_=QuestLine.objects.get_or_create(id=uuid5(NAMESPACE_URL,'sinag/core-pilot/v2/angle-pairs'),defaults={'name':'SINAG pilot v2: angle pairs','skill':skill,'content_origin':'core_pool','delivery_mode':'adaptive','is_shared':True})
        for r in fixture['problems']:
            problem,_=Problem.objects.get_or_create(pk=r['id'],defaults={'quest':quest,'text':r['text'],'difficulty_tier':r['difficulty_tier'],'family_id':r['family_id']})
            ScaffoldedStep.objects.get_or_create(pk=uuid5(NAMESPACE_URL,r['id']+'/direct'),defaults={'problem':problem,'skill':skill,'micro_skill':micros[r['micro_skill_code']],'step_order':1,'step_type':'multiple_choice','options':r['options'],'instruction':'Give the numerical answer in degrees, or the value of x when asked.','expected_regex':re.escape(r['answer']),'expected_display':r['answer']})
        self.stdout.write(str(quest.pk))
