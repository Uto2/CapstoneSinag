"""Hash source/dependency files and report historical README risk without values."""
import hashlib
import importlib.metadata
import json
from pathlib import Path
import platform
import re
import subprocess
root = Path(__file__).resolve().parents[2]
def git(*args):
    return subprocess.check_output(['git', '-c', 'core.excludesFile=NUL', *args], cwd=root, stderr=subprocess.DEVNULL).decode('utf8', errors='replace')
files = git('ls-files', '--cached', '--others', '--exclude-standard', '-z').split('\0')
sources = {}
for name in files:
    path = root / name
    if not path.is_file() or any(part in ['.git', 'node_modules', 'dist', 'venv', '.expo', 'output'] for part in path.parts):
        continue
    if path.name.startswith('.env') and not path.name.endswith('.example'):
        continue
    if path.suffix.lower() not in ['.py', '.ts', '.tsx', '.js', '.jsx', '.mjs', '.cjs', '.json', '.txt', '.css']:
        continue
    if re.search(r'credentials|password|login|accounts', path.name, re.I) and path.suffix == '.txt':
        continue
    sources[name.replace('\\', '/')] = hashlib.sha256(path.read_bytes()).hexdigest()
history = git('log', '--all', '--format=%H', '--', 'README.md').splitlines()
potential = []
for revision in history:
    text = git('show', f'{revision}:README.md')
    if re.search(r'password|credential|secret|api[_ -]?key', text, re.I):
        potential.append(revision[:12])
print(json.dumps({'source_base_commit': git('rev-parse', 'HEAD').strip(),
    'source_sha256': sources, 'inventory_is_recoverable_archive': False,
    'application_source_archive_record': 'output/phase8-source-archive.json',
    'python': platform.python_version(),
    'backend_packages': {package: importlib.metadata.version(package) for package in
        ['Django', 'djangorestframework', 'psycopg2-binary', 'google-genai', 'httpx']},
    'readme_history_review': {'revisions_checked': len(history), 'revisions_with_potential_credential_sections': potential,
        'actual_secret_values_printed': False, 'external_secret_rotation': 'not_confirmed'},
    'limitations': 'File hashes identify this uncommitted workspace; they are not a recoverable source archive or a proven rollback build. Keyword hits require private review; they do not establish an actual exposed secret.'}, indent=2))
