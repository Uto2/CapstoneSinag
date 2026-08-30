import os
import django

os.environ.setdefault('DJANGO_SETTINGS_MODULE', 'backend_core.settings')
django.setup()

from sinag_core.models import School

school, created = School.objects.get_or_create(
    name='University of Cebu',
    school_code='UC',
    region='VII'
)
print(f"School UC exists/created. Total schools: {School.objects.count()}")
