from pathlib import Path
from django.core import signing
from django.http import FileResponse
from django.shortcuts import get_object_or_404
from rest_framework.views import APIView
from rest_framework.permissions import IsAuthenticated, AllowAny
from rest_framework.response import Response
from rest_framework.exceptions import PermissionDenied, ValidationError
from sinag_core.models import LessonItem, SinagUser
from .access import require_item_access


def access(user, item):
    if user.role == 'student':
        require_item_access(user, item)
    elif user.role != 'teacher' or item.module.class_ref.teacher_id != user.pk:
        raise PermissionDenied('This document is not available to you.')


class DocumentView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request, item_id):
        item = get_object_or_404(LessonItem, pk=item_id)
        access(request.user, item)
        if not item.document:
            raise ValidationError('No document attached.')
        token = signing.dumps({'item': str(item.pk), 'user': str(request.user.pk)}, salt='lesson-document')
        return Response({'url': request.build_absolute_uri(f'/api/v1/documents/open/?token={token}')})

    def post(self, request, item_id):
        item = get_object_or_404(LessonItem, pk=item_id, module__class_ref__teacher=request.user)
        if request.user.role != 'teacher' or item.type != 'resource':
            raise PermissionDenied('Only teachers can attach documents to resources.')
        upload = request.FILES.get('file')
        if not upload or Path(upload.name).suffix.lower() not in {'.pdf', '.doc', '.docx'}:
            raise ValidationError('Choose a PDF or Word document.')
        if upload.size > 20 * 1024 * 1024:
            raise ValidationError('Documents must be 20 MB or smaller.')
        header = upload.read(8); upload.seek(0)
        extension = Path(upload.name).suffix.lower()
        signatures = {'.pdf': b'%PDF-', '.docx': b'PK', '.doc': bytes.fromhex('D0CF11E0A1B11AE1')}
        if not header.startswith(signatures[extension]):
            raise ValidationError('The document does not match its file type.')
        item.document = upload
        item.resource_url = ''
        item.save(update_fields=['document', 'resource_url'])
        return Response({'has_document': True})


class OpenDocumentView(APIView):
    permission_classes = [AllowAny]
    authentication_classes = []

    def get(self, request):
        try:
            payload = signing.loads(request.query_params.get('token', ''), salt='lesson-document', max_age=120)
        except signing.BadSignature:
            raise PermissionDenied('This link expired. Reopen the document from your module.')
        user = get_object_or_404(SinagUser, pk=payload['user'], is_active=True)
        item = get_object_or_404(LessonItem, pk=payload['item'])
        access(user, item)
        if not item.document:
            raise ValidationError('No document attached.')
        ext = Path(item.document.name).suffix.lower()
        return FileResponse(item.document.open('rb'), as_attachment=ext != '.pdf',
            filename=f'{item.title}{ext}', content_type={'.pdf':'application/pdf', '.doc':'application/msword',
            '.docx':'application/vnd.openxmlformats-officedocument.wordprocessingml.document'}[ext])
