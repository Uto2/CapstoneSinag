"""Grade-specific PDFs, protected by the classroom's term release controls."""
import hashlib
import re
from pathlib import Path

from django.conf import settings
from django.core import signing
from django.http import FileResponse
from django.shortcuts import get_object_or_404
from django.urls import reverse
from rest_framework import permissions
from rest_framework.exceptions import NotFound, PermissionDenied
from rest_framework.response import Response
from rest_framework.views import APIView

from sinag_core.models import Class, SinagUser
from .access import require_class_access

SALT = 'sinag-pdf-library'


def catalog(grade):
    root = Path(getattr(settings, 'MODULE_LIBRARY_ROOT', settings.BASE_DIR.parent / 'sinag_module')).resolve()
    if not root.is_dir():
        return []
    result = []
    for folder in sorted(root.iterdir()):
        match = re.fullmatch(r'Grade\s*(\d+)', folder.name, re.I)
        if not match or int(match[1]) != grade:
            continue
        for quarter in sorted(folder.iterdir()):
            match = re.search(r'Quarter\s*([123])\s*$', quarter.name, re.I)
            if not quarter.is_dir() or not match:
                continue
            for pdf in sorted(quarter.glob('*.pdf')):
                if not pdf.resolve().is_relative_to(root):
                    continue
                result.append({'id': hashlib.sha256(pdf.relative_to(root).as_posix().encode()).hexdigest(),
                               'title': pdf.stem.replace('_', ' '), 'filename': pdf.name,
                               'quarter': int(match[1]), 'path': pdf})
    return result


def check_access(user, classroom, quarter):
    require_class_access(user, classroom)
    if getattr(classroom, f'term{quarter}_locked'):
        raise PermissionDenied('Your teacher has not unlocked this quarter yet.')


class PDFLinkView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    def post(self, request, class_id, file_id):
        classroom = get_object_or_404(Class, pk=class_id)
        require_class_access(request.user, classroom)
        entry = next((entry for entry in catalog(classroom.grade_level) if entry['id'] == file_id), None)
        if not entry:
            raise NotFound('Module not found for your grade level.')
        check_access(request.user, classroom, entry['quarter'])
        ticket = signing.dumps({'user': str(request.user.pk), 'class': str(class_id), 'file': file_id}, salt=SALT)
        url = reverse('library-pdf') + '?ticket=' + ticket
        return Response({'url': request.build_absolute_uri(url)})


class PDFView(APIView):
    # Browser PDF viewers cannot attach the app's Authorization header.
    authentication_classes = []
    permission_classes = [permissions.AllowAny]

    def get(self, request):
        try:
            ticket = signing.loads(request.query_params.get('ticket', ''), salt=SALT, max_age=300)
        except signing.BadSignature:
            raise PermissionDenied('This viewing link has expired. Open the module again in the library.')
        user = get_object_or_404(SinagUser, pk=ticket['user'], is_active=True)
        classroom = get_object_or_404(Class, pk=ticket['class'])
        require_class_access(user, classroom)
        entry = next((entry for entry in catalog(classroom.grade_level) if entry['id'] == ticket['file']), None)
        if not entry:
            raise NotFound('Module no longer available.')
        check_access(user, classroom, entry['quarter'])
        response = FileResponse(entry['path'].open('rb'), content_type='application/pdf', filename=entry['filename'])
        response['Cache-Control'] = 'private, no-store'
        response['Referrer-Policy'] = 'no-referrer'
        return response
