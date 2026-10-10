"""Preserve current application sources without local secrets/data or Git changes.

Writes an ignored local archive and verifies every extracted file's digest.
This is a source recovery check, not a deployment or previous-build rollback.
"""
import hashlib
import importlib.metadata
import json
import os
from pathlib import Path
import tempfile
from zipfile import ZipFile, ZIP_DEFLATED

root = Path(__file__).resolve().parents[2]
destination = root / 'sinag_backend' / 'dist' / 'phase8-release'
destination.mkdir(parents=True, exist_ok=True)
archive = destination / 'sinag-source-20261008.zip'
excluded_dirs = {'.git', '.expo', '.gradle', 'node_modules', 'venv', 'env',
                 '__pycache__', 'dist', 'build', 'Pods', 'media', 'uploads', 'staticfiles'}
excluded_suffixes = {'.pyc', '.pyo', '.db', '.sqlite3', '.dump', '.log', '.pem', '.key', '.p12', '.pfx', '.jks', '.keystore'}
sources = {}
for app in ['sinag_backend', 'sinag_student', 'sinag_teacher', 'sinag_admin', 'sinag_shared']:
    for directory, children, names in os.walk(root / app):
        children[:] = [name for name in children if name not in excluded_dirs]
        for name in names:
            path = Path(directory) / name
            if path.is_symlink() or path.suffix.lower() in excluded_suffixes:
                continue
            if name.startswith('.env') and not name.endswith('.example'):
                continue
            if any(word in name.lower() for word in ['credentials', 'service-account', 'service_account']):
                continue
            sources[path.relative_to(root).as_posix()] = path.read_bytes()
for name in ['README.md', '.gitignore', 'sinag_manuscript&files/sinag_text.txt',
             'output/SINAG_Phase8_Implementation.md', 'output/SINAG_Phase8_Manuscript_Reconciliation.md',
             'output/SINAG_Phase8_Pilot_Plan.md', 'output/SINAG_Phase8_Manual_Checklist.md']:
    sources[name] = (root / name).read_bytes()
sources['release/backend-environment.txt'] = ('\n'.join(sorted(
    f'{distribution.metadata["Name"]}=={distribution.version}'
    for distribution in importlib.metadata.distributions()
    if distribution.metadata['Name'])) + '\n').encode()
digests = {name: hashlib.sha256(value).hexdigest() for name, value in sources.items()}
with ZipFile(archive, 'w', ZIP_DEFLATED) as output:
    for name, value in sources.items():
        output.writestr(name, value)
    output.writestr('release/source-manifest.json', json.dumps(digests, indent=2))
with tempfile.TemporaryDirectory(prefix='verify-', dir=destination) as temporary:
    with ZipFile(archive) as saved:
        assert saved.testzip() is None
        saved.extractall(temporary)  # Names above are relative paths generated here.
    for name, digest in digests.items():
        assert hashlib.sha256((Path(temporary) / name).read_bytes()).hexdigest() == digest
result = {'archive': str(archive), 'sha256': hashlib.sha256(archive.read_bytes()).hexdigest(),
          'source_files': len(sources), 'extract_and_hash_verification': 'passed',
          'includes_shared_teacher_sources': any(name.startswith('sinag_shared/') for name in sources),
          'scope': 'current uncommitted application source, assets, manifests, lockfiles and installed backend package versions',
          'limitations': 'Not an APK or deployment. Excludes private environment files, databases, uploaded media, signing keys, dependencies and Git history. Protect and back up excluded operational files separately. Previous compatible build rollback remains untested.'}
(root / 'output' / 'phase8-source-archive.json').write_text(json.dumps(result, indent=2), encoding='utf-8')
print(json.dumps(result, indent=2))
