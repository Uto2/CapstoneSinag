"""Create a persistent local-only UI preview without reading the shared DB."""
import os
import sys
import secrets
import io
from pathlib import Path
root = Path(__file__).resolve().parents[1]
sys.path.insert(0,str(root))
os.environ['DJANGO_SETTINGS_MODULE']='backend_core.local_preview_settings'
(root/'dist').mkdir(exist_ok=True)
import django
django.setup()
from django.conf import settings
assert settings.DATABASES['default']['ENGINE']=='django.db.backends.sqlite3'
assert Path(settings.DATABASES['default']['NAME']).resolve()==(root/'dist/local-preview.sqlite3').resolve()
from django.core.management import call_command
call_command('migrate',interactive=False)
from django.db import transaction
from django.utils import timezone
from sinag_core.models import School,SinagUser,Class,Enrollment,Skill,LessonModule,LessonItem,QuestLine,Problem,ScaffoldedStep,MicroSkill
from api.completion import quest_snapshot
from api.assessment_policy import review_fingerprint
credentials=root/'dist/local-preview-accounts.txt'
password=secrets.token_urlsafe(12)
created=[]
with transaction.atomic():
    school,_=School.objects.get_or_create(school_code='LOCAL',defaults={'name':'SINAG Local Preview','region':'Local only'})
    users={}
    for name,role,extra in [('LRN-999999000001','student',{'student_id_number':'999999000001'}),('edu-990001','teacher',{'teacher_id_number':'990001'}),('local_schooladmin','admin',{}),('local_appadmin','app_admin',{})]:
        user,new=SinagUser.objects.get_or_create(username=name,defaults={'role':role,'school':school,'first_name':'Local','last_name':role,'account_status':'active','is_first_login':False,**extra})
        if new:
            user.set_password(password);user.save();created.append(name)
        if role=='app_admin':
            user.role='admin';user.is_superuser=True;user.is_staff=True;user.school=None;user.save()
        users[role]=user
    classroom,_=Class.objects.get_or_create(invite_code='LOCAL7',defaults={'name':'Local Grade 7 Preview','grade_level':7,'teacher':users['teacher'],'adaptive_engine_enabled':True})
    Enrollment.objects.get_or_create(student=users['student'],enrolled_class=classroom)
    skill,_=Skill.objects.get_or_create(name='Local preview: addition',grade_level=7,term_number=1)
    micro,_=MicroSkill.objects.get_or_create(code='g7_t1_local_add_numbers',defaults={'skill':skill,'name':'Add numbers','description':'Synthetic UI test content, not a reviewed curriculum seed.'})
    for mode in ['fixed','adaptive']:
        module,_=LessonModule.objects.get_or_create(class_ref=classroom,title=f'Local {mode} preview',defaults={'skill':skill,'is_published':True})
        quest,new=QuestLine.objects.get_or_create(name=f'Local {mode} addition',assigned_class=classroom,defaults={'skill':skill,'delivery_mode':mode})
        LessonItem.objects.get_or_create(module=module,title='Addition activity',defaults={'type':'activity','status':'published','quest':quest})
        if new:
            for n in range(12 if mode=='adaptive' else 2):
                problem=Problem.objects.create(quest=quest,text=f'{n+1} + 1 = ?',family_id=f'local-{mode}-{n}',difficulty_tier='easy' if n<4 else 'medium' if n<8 else 'hard')
                ScaffoldedStep.objects.create(problem=problem,skill=skill,micro_skill=micro if mode=='adaptive' else None,step_order=1,instruction='Choose the sum.',step_type='multiple_choice',options=[str(n+2),str(n+3),str(n+4),str(n+5)],expected_regex=str(n+2),expected_display=str(n+2))
            if mode=='adaptive':
                for row in quest_snapshot(quest):
                    meta={'purpose':'independent_assessment','support_level':'none','family_id':row['family_id'],'subskill_id':micro.code,'review_status':'approved','reviewed_by':str(users['teacher'].pk),'reviewed_at':timezone.now().isoformat()}
                    row['assessment_metadata']=meta;meta['review_fingerprint']=review_fingerprint(row)
                    ScaffoldedStep.objects.filter(pk=row['id']).update(assessment_metadata=meta)
if created:
    with credentials.open('a',encoding='utf-8') as f:
        f.write('LOCAL PREVIEW ONLY. School code: LOCAL\n'+ '\n'.join(created)+'\nPassword for accounts above: '+password+'\n\n')
call_command('seed_gamification', stdout=io.StringIO())
# In-process HTTP smoke checks, against the local DB only; no credentials printed.
from rest_framework.test import APIClient
client=APIClient();client.force_authenticate(users['student'])
for url in ['/api/v1/classes/my-lesson-modules/','/api/v1/classes/my-recommendations/','/api/v1/auth/profile/']:
    response=client.get(url)
    if response.status_code!=200:raise RuntimeError(f'Local smoke failed: {url} {response.status_code}')
print('Local preview migrated; curriculum/recommendations/profile returned 200.')
print('Local credentials saved to sinag_backend/dist/local-preview-accounts.txt (not printed).')
