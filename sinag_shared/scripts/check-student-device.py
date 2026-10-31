"""View-only student navigation and warm frame counters on the isolated APK.

UI hierarchy polling validates screens; it is deliberately NOT reported as
navigation response time. No answers, purchases, profile edits or logout taps.
"""
import argparse
import json
import os
import re
import subprocess
import time
import xml.etree.ElementTree as ET
from datetime import datetime, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
PACKAGE = 'ph.sinag.performance.student'
LABELS = ('Home', 'Library', 'Skill Tree', 'Ranks', 'Profile', 'Shop')
parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument('--frame-cycles', type=int, default=3, choices=range(1, 6))
args = parser.parse_args()
sdk = Path(os.environ.get('ANDROID_HOME', Path(os.environ['LOCALAPPDATA']) / 'Android/Sdk'))
adb = str(sdk / 'platform-tools/adb.exe')
out = ROOT / 'output/android-performance' / ('student-navigation-' + datetime.now().strftime('%Y%m%d-%H%M%S'))
out.mkdir(parents=True, exist_ok=False)
report = {'package': PACKAGE, 'captured_at': datetime.now(timezone.utc).isoformat(), 'observations': [],
          'status': 'running', 'response_time_measured': False,
          'note': 'View-only checks. Warm frame counters exclude hierarchy polling; not time to useful content.'}


def call(*arguments, binary=False):
    result = subprocess.run([adb, *arguments], capture_output=True, check=True, timeout=45)
    return result.stdout if binary else result.stdout.decode('utf-8', errors='replace')


def foreground():
    activity = call('shell', 'dumpsys', 'activity', 'activities')
    resumed = [line for line in activity.splitlines() if 'mResumedActivity' in line or 'topResumedActivity' in line]
    if not any(PACKAGE in line for line in resumed):
        raise RuntimeError('Student performance app is not foreground; no input was sent.')


def hierarchy():
    foreground()
    remote = '/data/local/tmp/sinag-p5-nav.xml'
    call('shell', 'rm', '-f', remote)
    message = call('shell', 'uiautomator', 'dump', remote)
    if 'dumped to' not in message.lower():
        raise RuntimeError('A fresh UI hierarchy was unavailable.')
    xml = call('shell', 'cat', remote)
    call('shell', 'rm', remote)
    return ET.fromstring(xml)


def bounds(node):
    values = [int(value) for value in re.findall(r'\d+', node.get('bounds', ''))]
    return values if len(values) == 4 and values[2] > values[0] and values[3] > values[1] else None


def navigation(tree):
    result = {}
    for label in LABELS:
        nodes = [node for node in tree.iter('node') if node.get('package') == PACKAGE and
                 node.get('clickable') == 'true' and node.get('enabled') == 'true' and
                 node.get('content-desc', '').endswith(', ' + label) and bounds(node)]
        if nodes:
            node = max(nodes, key=lambda item: bounds(item)[1])
            x1, y1, x2, y2 = bounds(node)
            result[label] = {'point': ((x1+x2)//2, (y1+y2)//2), 'selected': node.get('selected') == 'true'}
    if len(result) != len(LABELS):
        raise RuntimeError('The signed-in student tab bar is not available.')
    return result


def tap(point):
    call('shell', 'input', 'tap', *(str(number) for number in point))


try:
    tree = hierarchy()
    previous = navigation(tree)
    reference = {label: item['point'] for label, item in previous.items()}
    for label in ('Library', 'Skill Tree', 'Ranks', 'Profile', 'Shop', 'Home'):
        tap(previous[label]['point'])
        time.sleep(1.5)
        tree = hierarchy()
        current = navigation(tree)
        if not current[label]['selected']:
            raise RuntimeError(f'{label} did not become the selected tab.')
        texts = [node.get('text', '') for node in tree.iter('node')]
        errors = any(value.startswith(('Unable to load', 'Could not load', 'Unable to refresh')) for value in texts)
        loading = any(value.startswith(('Loading curriculum', 'Loading your path', 'Loading leaderboard')) for value in texts)
        report['observations'].append({'screen': label, 'selected': True, 'blocking_loader_observed': loading, 'error_observed': errors})
        foreground()
        (out / (label.lower().replace(' ', '-') + '.png')).write_bytes(call('exec-out', 'screencap', '-p', binary=True))
        print(f'{label}: selected; blocking loader={loading}; error marker={errors}', flush=True)
        if any(abs(current[name]['point'][index] - reference[name][index]) > 3 for name in LABELS for index in (0, 1)):
            raise RuntimeError('Tab geometry changed; fixed-coordinate frame collection was skipped.')
        previous = current
    # Every target was observed on each screen; use that invariant geometry in
    # this capture to avoid hierarchy-dump overhead during the frame window.
    foreground()
    call('shell', 'dumpsys', 'gfxinfo', PACKAGE, 'reset')
    started = time.monotonic()
    for _ in range(args.frame_cycles):
        for label in ('Library', 'Skill Tree', 'Ranks', 'Profile', 'Shop', 'Home'):
            tap(reference[label])
            time.sleep(1)
    statistics = call('shell', 'dumpsys', 'gfxinfo', PACKAGE, 'framestats')
    report['frame_window_seconds'] = round(time.monotonic()-started, 2)
    report['frame_cycles'] = args.frame_cycles
    (out / 'frames.txt').write_text(statistics, encoding='utf-8')
    def metric(pattern, convert=int):
        match = re.search(pattern, statistics)
        return convert(match.group(1)) if match else None
    report['frames'] = {'rendered': metric(r'Total frames rendered:\s*(\d+)'),
        'janky': metric(r'Janky frames:\s*(\d+)'),
        'janky_percent': metric(r'Janky frames:\s*\d+\s*\(([\d.]+)%\)', float),
        'p95_ms': metric(r'95th percentile:\s*(\d+)ms'), 'p99_ms': metric(r'99th percentile:\s*(\d+)ms')}
    if not report['frames']['rendered']:
        report['frames'].update(janky_percent=None, p95_ms=None, p99_ms=None)
    foreground()
    report['status'] = 'observed'
except Exception as error:
    report['status'] = 'failed'
    report['error'] = str(error)[:250]
finally:
    (out / 'navigation.json').write_text(json.dumps(report, indent=2), encoding='utf-8')
    print(f'Device report: {out / "navigation.json"}', flush=True)
raise SystemExit(0 if report['status'] == 'observed' else 1)
