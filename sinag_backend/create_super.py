import os
import django

os.environ.setdefault("DJANGO_SETTINGS_MODULE", "backend_core.settings")
django.setup()

from django.contrib.auth import get_user_model
User = get_user_model()

user, created = User.objects.get_or_create(
    username='admin.test',
    defaults={'email': 'viruswarning69@gmail.com'}
)
user.set_password('qwerty123')
user.is_staff = True
user.is_superuser = True
user.email = 'viruswarning69@gmail.com'
user.save()

print("Superuser created: admin.test (password: qwerty123)")
