import tempfile
from urllib.parse import urlsplit
from django.core.files.storage import FileSystemStorage
from django.core.files.uploadedfile import SimpleUploadedFile
from rest_framework.test import APITestCase
from sinag_core.models import LessonItem
from . import tests_phase0


class DocumentTests(APITestCase):
    def setUp(self):
        tests_phase0.PhaseZeroBoundaryTests.setUp(self)
        self.directory = tempfile.TemporaryDirectory()
        self.addCleanup(self.directory.cleanup)
        field = LessonItem._meta.get_field('document')
        old_storage = field.storage
        field.storage = FileSystemStorage(location=self.directory.name)
        self.addCleanup(setattr, field, 'storage', old_storage)
        self.resource = LessonItem.objects.create(module=self.module, type='resource', title='Polygons', status='published')
        self.url = f'/api/v1/items/{self.resource.pk}/document/'

    def test_teacher_upload_student_open_and_other_student_denied(self):
        self.client.force_authenticate(self.teacher)
        response = self.client.post(self.url, {'file': SimpleUploadedFile('lesson.pdf', b'%PDF-1.4\nlesson')}, format='multipart')
        self.assertEqual(response.status_code, 200, response.data)
        self.client.force_authenticate(self.student)
        response = self.client.get(self.url)
        self.assertEqual(response.status_code, 200, response.data)
        link = urlsplit(response.data['url'])
        response = self.client.get(link.path + '?' + link.query)
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response['Content-Type'], 'application/pdf')
        response.close()
        self.client.force_authenticate(self.outsider)
        self.assertEqual(self.client.get(self.url).status_code, 403)
        self.assertEqual(self.client.get('/api/v1/documents/open/?token=invalid').status_code, 403)

    def test_unpublished_document_not_readable_and_bad_file_rejected(self):
        self.client.force_authenticate(self.teacher)
        self.assertEqual(self.client.post(self.url, {'file': SimpleUploadedFile('bad.pdf', b'<html>')}, format='multipart').status_code, 400)
        self.client.post(self.url, {'file': SimpleUploadedFile('lesson.docx', b'PK\x03\x04document')}, format='multipart')
        self.resource.status = 'draft'; self.resource.save(update_fields=['status'])
        self.client.force_authenticate(self.student)
        self.assertEqual(self.client.get(self.url).status_code, 403)
