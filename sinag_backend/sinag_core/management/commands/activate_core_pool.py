from django.core.management.base import BaseCommand, CommandError
from sinag_core.models import ContentPackRelease, SinagUser
from api.core_releases import activate_release
from django.core.exceptions import ValidationError

class Command(BaseCommand):
    def add_arguments(self,p):
        p.add_argument('--release',type=int,required=True)
        p.add_argument('--reviewer',required=True,help='Active app-admin username confirming content review')
    def handle(self,*args,**o):
        try: activate_release(ContentPackRelease.objects.get(version=o['release']),SinagUser.objects.get(username=o['reviewer']))
        except (ValidationError,ContentPackRelease.DoesNotExist,SinagUser.DoesNotExist) as e: raise CommandError(str(e))
        self.stdout.write('Activated system-reviewed release.')
