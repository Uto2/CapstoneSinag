"""Legacy entry point for interactive superuser creation; no stored password."""
import os

import django
from django.core.management import call_command


if __name__ == '__main__':
    os.environ.setdefault('DJANGO_SETTINGS_MODULE', 'backend_core.settings')
    django.setup()
    call_command('createsuperuser')
