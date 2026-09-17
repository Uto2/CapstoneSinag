import hashlib
import secrets

from sinag_core.models import RememberedDevice


def token_hash(value):
    return hashlib.sha256(value.encode('utf-8')).hexdigest()


def create_device_session(user):
    token = secrets.token_urlsafe(48)
    RememberedDevice.objects.create(
        user=user, token_hash=token_hash(token), password_hash=user.password,
    )
    return token
