"""Disposable loopback-only migration/lock rehearsal. Never inherits app DB credentials."""
import io
import json
import os
import secrets
import sys
import time
from pathlib import Path
import psycopg2
from psycopg2 import sql

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
os.environ['DJANGO_SETTINGS_MODULE'] = 'backend_core.settings'
from django.conf import settings
TARGET = 'phase8_migration_audit'
LOCAL = dict(host='127.0.0.1',port=55440,user='sinag_test',password='local-trust-unused')
settings.DATABASES = {'default':{'ENGINE':'django.db.backends.postgresql','NAME':TARGET,
    'HOST':LOCAL['host'],'PORT':LOCAL['port'],'USER':LOCAL['user'],'PASSWORD':LOCAL['password']}}
import django
django.setup()
from django.db import connection
from django.db.migrations.executor import MigrationExecutor
from django.core.management import call_command
from django.core.management.base import SystemCheckError
from django.core.checks import run_checks
from django.test import override_settings

output = ROOT.parent/'output/phase8-migration-audit'
output.mkdir(parents=True, exist_ok=True)
admin = psycopg2.connect(dbname='postgres', **LOCAL)
admin.autocommit = True
created = False
receipt = {'target':'disposable loopback PostgreSQL 127.0.0.1:55440', 'synthetic_steps':2000,
           'migrations':[], 'shared_database_accessed':False}
try:
    with admin.cursor() as cursor:
        cursor.execute(sql.SQL('CREATE DATABASE {}').format(sql.Identifier(TARGET)))
    created = True
    executor = MigrationExecutor(connection)
    base = ('sinag_core','0036_reviewed_assessment_metadata')
    executor.migrate([base])
    apps = executor.loader.project_state([base]).apps
    Skill=apps.get_model('sinag_core','Skill'); Quest=apps.get_model('sinag_core','QuestLine')
    Problem=apps.get_model('sinag_core','Problem'); Step=apps.get_model('sinag_core','ScaffoldedStep')
    skill=Skill.objects.create(name='Synthetic migration rehearsal',grade_level=7,term_number=1)
    quest=Quest.objects.create(skill=skill,name='Migration rehearsal')
    problems=[Problem(quest=quest,text=f'Synthetic item {i}') for i in range(receipt['synthetic_steps'])]
    Problem.objects.bulk_create(problems)
    Step.objects.bulk_create([Step(problem=p,skill=skill,step_order=1,expected_regex='2',
        assessment_metadata={'subskill_id':f'g7_t1_audit_group_{i%4}', 'family_id':f'audit-family-{i}'}) for i,p in enumerate(problems)])
    # Rehearse a reader blocking a normal ALTER TABLE. The timed-out DDL is rolled back.
    with psycopg2.connect(dbname=TARGET,**LOCAL) as reader, psycopg2.connect(dbname=TARGET,**LOCAL) as ddl:
        with reader.cursor() as c:c.execute(sql.SQL('SELECT 1 FROM {} LIMIT 1').format(sql.Identifier(Step._meta.db_table)))
        started=time.perf_counter()
        try:
            with ddl.cursor() as c:
                c.execute("SET LOCAL lock_timeout='250ms'")
                c.execute(sql.SQL('ALTER TABLE {} ADD COLUMN phase8_lock_probe integer').format(sql.Identifier(Step._meta.db_table)))
            raise AssertionError('Expected a reader to block ordinary ALTER TABLE')
        except psycopg2.errors.LockNotAvailable:
            receipt['reader_blocks_ddl']={'observed':True,'elapsed_ms':round((time.perf_counter()-started)*1000,2)}
            ddl.rollback()
    reader.close()
    ddl.close()
    names=sorted(key[1] for key in executor.loader.disk_migrations if key[0]=='sinag_core' and '0037'<=key[1][:4]<='0047')
    for name in names:
        log=io.StringIO()
        call_command('sqlmigrate','sinag_core',name,stdout=log)
        (output/f'{name}.sql').write_text(log.getvalue(),encoding='utf-8')
        locks=set()
        def observe(execute,query,params,many,context):
            result=execute(query,params,many,context)
            if query.lstrip().upper().startswith(('ALTER TABLE','CREATE INDEX','CREATE UNIQUE INDEX','DROP INDEX','CREATE TABLE')):
                with connection.connection.cursor() as c:
                    c.execute("SELECT DISTINCT mode FROM pg_locks WHERE pid=pg_backend_pid() AND relation IS NOT NULL AND granted")
                    locks.update(row[0] for row in c.fetchall())
            return result
        started=time.perf_counter()
        with connection.execute_wrapper(observe):
            MigrationExecutor(connection).migrate([('sinag_core',name)])
        receipt['migrations'].append({'name':name,'elapsed_ms':round((time.perf_counter()-started)*1000,2),'observed_relation_lock_modes':sorted(locks)})
        print(name,receipt['migrations'][-1]['elapsed_ms'],'ms',flush=True)
    from sinag_core.models import ScaffoldedStep,MicroSkill,Problem as CurrentProblem
    assert ScaffoldedStep.objects.filter(micro_skill__isnull=False).count()==2000
    assert MicroSkill.objects.filter(is_active=False).count()==4
    assert CurrentProblem.objects.exclude(family_id='').count()==2000
    receipt['backfill']={'mapped_steps':2000,'inactive_unreviewed_micro_skills':4,'families':2000,'verified':True}
    with connection.cursor() as c:
        c.execute("SELECT indexname,indexdef FROM pg_indexes WHERE schemaname='public' AND (indexname LIKE 'unique_%' OR indexname='struggle_class_status_idx' OR indexname='micro_skill_sort_idx') ORDER BY indexname")
        receipt['indexes']=[{'name':a,'definition':b} for a,b in c.fetchall()]
        c.execute('SELECT count(*) FROM pg_index WHERE NOT indisvalid')
        assert c.fetchone()[0]==0
        c.execute("SELECT conname FROM pg_constraint WHERE NOT convalidated AND connamespace='public'::regnamespace")
        assert not c.fetchall()
    indexes={i['name']:i['definition'] for i in receipt['indexes']}
    for name in ['unique_active_student_struggle','unique_attempt_micro_remediation','unique_attempt_skill_remediation']:
        assert 'WHERE' in indexes[name]
    receipt['all_indexes_valid']=True
    receipt['default_deploy_check_ids']=sorted(m.id for m in run_checks(include_deployment_checks=True))
    with override_settings(DEBUG=False,SECRET_KEY=secrets.token_urlsafe(64),ALLOWED_HOSTS=['pilot.example.invalid'],
        SECURE_SSL_REDIRECT=True,SESSION_COOKIE_SECURE=True,CSRF_COOKIE_SECURE=True,
        SECURE_HSTS_SECONDS=31536000,SECURE_HSTS_INCLUDE_SUBDOMAINS=True,SECURE_HSTS_PRELOAD=True,
        CORS_ALLOW_ALL_ORIGINS=False,LOCAL_SCHOOL_ADMIN_HEALTH=False):
        deploy=io.StringIO()
        call_command('check',deploy=True,fail_level='WARNING',stdout=deploy,stderr=deploy)
        receipt['hardened_synthetic_deploy_check']=deploy.getvalue().strip()
        receipt['hardened_deploy_check_ids']=sorted(m.id for m in run_checks(include_deployment_checks=True))
    receipt['status']='passed'
finally:
    connection.close()
    if created:
        with admin.cursor() as cursor:
            cursor.execute(sql.SQL('DROP DATABASE {}').format(sql.Identifier(TARGET)))
        receipt['disposable_database_dropped']=True
    admin.close()
    (output/'receipt.json').write_text(json.dumps(receipt,indent=2),encoding='utf-8')
