"""Prepare existing isolated preview accounts; never accepts a database URL."""
import json
import sqlite3
from datetime import datetime
from pathlib import Path
from django.conf import settings
from django.core.management.base import BaseCommand, CommandError
from django.db import connection, transaction
from sinag_core.models import Class, SinagUser, LessonModule, LessonItem
from api.pilot_setup import seed_catalogue, activate_pilot


class Command(BaseCommand):
    help = 'Seed 276 catalogue micro-skills and activate the local Release 2 engineering pilot only.'

    def handle(self, *args, **options):
        target = (settings.BASE_DIR / 'dist/local-preview.sqlite3').resolve()
        if (settings.SETTINGS_MODULE != 'backend_core.local_preview_settings'
                or connection.vendor != 'sqlite' or Path(connection.settings_dict['NAME']).resolve() != target):
            raise CommandError('This command only accepts the exact isolated local-preview.sqlite3 database.')
        output = settings.BASE_DIR.parent / 'output/phase8-local-pilot'
        output.mkdir(parents=True, exist_ok=True)
        backup = settings.BASE_DIR / 'dist' / f'local-preview-pre-phase8-{datetime.now():%Y%m%d-%H%M%S}.sqlite3'
        connection.ensure_connection()
        with sqlite3.connect(backup) as destination:
            connection.connection.backup(destination)
        with transaction.atomic():
            mapping = seed_catalogue(output)
            reviewer = SinagUser.objects.get(username='local_appadmin', role='admin', is_superuser=True, is_active=True)
            quest, release = activate_pilot(output, reviewer)
            classroom = Class.objects.get(invite_code='LOCAL7')
            classroom.adaptive_engine_enabled = True
            classroom.struggle_alerts_enabled = True
            classroom.save(update_fields=['adaptive_engine_enabled', 'struggle_alerts_enabled'])
            module, _ = LessonModule.objects.get_or_create(class_ref=classroom, skill=quest.skill,
                title='Phase 8 local pilot: Angle Pairs', defaults={'is_published': True})
            item, _ = LessonItem.objects.get_or_create(module=module, quest=quest, type='activity',
                defaults={'title':'SINAG Release 2 adaptive practice', 'status':'published'})
            if not module.is_published or item.status != 'published':
                raise CommandError('Existing pilot publication was disabled; inspect it instead of silently re-publishing.')
        from rest_framework.test import APIClient
        student = SinagUser.objects.get(username='LRN-999999000001')
        client = APIClient(); client.force_authenticate(student)
        response = client.get('/api/v1/content/core-pool/grants/')
        if response.status_code != 200 or not any(g['quest_id']==str(quest.pk) for g in response.data['grants']):
            raise CommandError('Local student grant smoke check failed.')
        manifest = json.loads((settings.BASE_DIR.parent/'sinag_student/assets/core_pool/manifest.json').read_text())
        bundled_matches = manifest['version']==2 and manifest['files']==release.file_hashes
        receipt = {'database':'isolated local-preview.sqlite3', 'catalogue_active':276, 'mapped_topics':len(mapping),
            'release':release.version, 'status':release.status, 'quest_id':str(quest.pk), 'module_id':str(module.pk),
            'grant_check':200, 'bundled_manifest_matches':bundled_matches,
            'activation_scope':'Local engineering exercise only; not human content sign-off for production.'}
        (output/'receipt.json').write_text(json.dumps(receipt,indent=2),encoding='utf-8')
        if not bundled_matches:
            raise CommandError('Local release is active, but bundled asset hashes differ. Reconcile before offline phone testing.')
        self.stdout.write(json.dumps(receipt,indent=2))
