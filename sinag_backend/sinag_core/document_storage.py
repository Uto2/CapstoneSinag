from pathlib import Path
from uuid import uuid4
from django.conf import settings
from django.core.files.storage import FileSystemStorage


def private_document_storage():
    return FileSystemStorage(location=Path(settings.BASE_DIR) / 'private_documents')


def document_path(instance, filename):
    return f'{uuid4()}{Path(filename).suffix.lower()}'
