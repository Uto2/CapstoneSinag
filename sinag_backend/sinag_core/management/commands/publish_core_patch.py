"""Publish a verified replacement release file, never rewrite shipped rows.
Existing runs skip revocations; replacement-release grants use new UUIDs.
"""
import hashlib
import json
from pathlib import Path
from django.core.management.base import BaseCommand, CommandError
from django.db import transaction
from sinag_core.models import ContentPackRelease
from api.core_releases import system_verified

class Command(BaseCommand):
    def add_arguments(self,parser):
        parser.add_argument('--base-release',type=int,required=True)
        parser.add_argument('--replacement-release',type=int,required=True)
        parser.add_argument('--file',required=True)
    @transaction.atomic
    def handle(self,*args,**o):
        base=ContentPackRelease.objects.select_for_update().get(version=o['base_release'])
        target=ContentPackRelease.objects.select_related('reviewed_by').get(version=o['replacement_release'])
        if not system_verified(base) or not system_verified(target) or target.version<=base.version:
            raise CommandError('Both releases must be system reviewed; replacement must be newer.')
        path=Path(o['file']);raw=path.read_bytes()
        if len(raw)>150*1024:raise CommandError('Patch exceeds 150 KB.')
        digest=hashlib.sha256(raw).hexdigest();body=json.loads(raw)
        if body.get('schema')!='sinag.core-pool.v1' or body.get('release')!=target.version or target.file_hashes.get(path.stem)!=digest:
            raise CommandError('Patch bytes do not match the reviewed replacement release.')
        base.patch={'url':f'/content/core-pool/patch/{base.version}/','sha256':digest,'bytes':len(raw),'file':path.stem,'release':target.version,
            'problem_ids':target.problem_ids,'body':raw.decode('utf-8')}
        base.save(update_fields=['patch'])
        self.stdout.write('Published verified replacement patch; old content was not edited.')
