from pathlib import Path
from tempfile import TemporaryDirectory
from unittest.mock import patch
from django.core import signing
from django.test import override_settings
from . import tests_phase0
from rest_framework.test import APITestCase


class PDFLibraryTests(APITestCase):
    setUp = tests_phase0.PhaseZeroBoundaryTests.setUp

    def test_grade_release_and_browser_access(self):
        with TemporaryDirectory() as directory, override_settings(MODULE_LIBRARY_ROOT=directory):
            for grade, quarter in [(7, 1), (7, 2), (8, 1)]:
                folder = Path(directory) / f'Grade {grade}' / f'Grade {grade} - Quarter{quarter}'
                folder.mkdir(parents=True)
                (folder / 'lesson.pdf').write_bytes(b'%PDF-1.4 test')
            listing = self.client.get('/api/v1/classes/my-lesson-modules/').data['pdf_modules']
            self.assertEqual(len(listing), 2)
            first, second = listing
            self.assertFalse(first['is_locked'])
            self.assertTrue(second['is_locked'])
            def link(entry):
                return self.client.post(f'/api/v1/library/{self.classroom.pk}/{entry["id"]}/open/')
            self.assertEqual(link(second).status_code, 403)
            url = link(first).data['url']
            self.client.force_authenticate(None)
            response = self.client.get(url)
            self.assertEqual(response.status_code, 200)
            self.assertEqual(b''.join(response.streaming_content), b'%PDF-1.4 test')
            with patch('api.pdf_library.signing.loads', side_effect=signing.SignatureExpired):
                self.assertEqual(self.client.get(url).status_code, 403)
            self.classroom.term1_locked = True
            self.classroom.save()
            self.assertEqual(self.client.get(url).status_code, 403)
            self.assertEqual(self.client.get('/api/v1/library/pdf/?ticket=invalid').status_code, 403)
            self.client.force_authenticate(self.outsider)
            self.assertEqual(link(first).status_code, 403)
