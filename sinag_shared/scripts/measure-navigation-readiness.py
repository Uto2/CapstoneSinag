"""Read-only installed-app journeys. Measures JS readiness, not pixel presentation."""
import argparse, hashlib, json, math, os, re, statistics, subprocess, time, xml.etree.ElementTree as ET
from pathlib import Path
from datetime import datetime, timezone
p=argparse.ArgumentParser();p.add_argument('role',choices=['student','teacher']);p.add_argument('--cycles',type=int,choices=range(1,31),default=30);p.add_argument('--variant',required=True);p.add_argument('--build-metadata',type=Path,required=True);a=p.parse_args()
ROOT=Path(__file__).resolve().parents[2];PKG='ph.sinag.performance.'+a.role
ADB=str(Path(os.environ['LOCALAPPDATA'])/'Android/Sdk/platform-tools/adb.exe')
OUT=ROOT/'output/android-performance'/('journeys-'+a.role+'-'+datetime.now().strftime('%Y%m%d-%H%M%S'));OUT.mkdir(parents=True)
report={'captured_at':datetime.now(timezone.utc).isoformat(),'package':PKG,'variant':a.variant,'status':'running','metric':'JS press-handler to content-ready commit plus two frame opportunities; excludes pre-handler native input delay and does not prove pixel presentation','samples':[]}
meta=a.build_metadata
build=json.loads(meta.read_text(encoding='utf-8-sig'))
report['build']={key:build.get(key) for key in ['sha256','source_sha256','cache_disabled','journey_metrics','api_url']}
if not build.get('internal_test_only') or not build.get('apk_built') or not build.get('journey_metrics') or build.get('package_id')!=PKG:raise SystemExit('A built diagnostic APK for the selected app is required')
def call(*args):return subprocess.check_output([ADB,*args],timeout=40).decode('utf-8',errors='replace')
def foreground():
 if not any(PKG in line for line in call('shell','dumpsys','activity','activities').splitlines() if 'mResumedActivity' in line):raise RuntimeError('Expected installed APK not foreground; input stopped.')
def tree():
 foreground();f='/data/local/tmp/sinag-journey-ui.xml';msg=call('shell','uiautomator','dump',f)
 if 'dumped to' not in msg.lower():raise RuntimeError('Fresh hierarchy unavailable')
 r=ET.fromstring(call('shell','cat',f));call('shell','rm',f);return r
def point(n):
 x1,y1,x2,y2=map(int,re.findall(r'\d+',n.get('bounds')))
 if x2<=x1 or y2<=y1:raise RuntimeError('Empty observed target')
 return str((x1+x2)//2),str((y1+y2)//2)
def target(r,label):
 candidates=[n for n in r.iter('node') if n.get('package')==PKG and n.get('clickable')=='true' and n.get('enabled')=='true' and (n.get('content-desc')==label or n.get('content-desc','').endswith(', '+label)) and n.get('bounds')!='[0,0][0,0]']
 if not candidates:raise RuntimeError('Observed tab unavailable: '+label)
 return point(max(candidates,key=lambda n:int(re.findall(r'\d+',n.get('bounds'))[1])))
try:
 package_paths=call('shell','pm','path',PKG).splitlines()
 base_paths=[line.removeprefix('package:') for line in package_paths if line.endswith('/base.apk')]
 if len(base_paths)!=1:raise RuntimeError('Expected isolated base APK unavailable')
 installed_digest=call('shell','sha256sum',base_paths[0]).split()[0]
 if installed_digest.lower()!=build.get('sha256','').lower():raise RuntimeError('Installed APK does not match the selected build metadata')
 report['installed_apk_hash_verified']=True
 call('shell','am','start','-W','-n',PKG+'/.MainActivity');time.sleep(3);r=tree()
 if a.role=='teacher':
  cards=[n for n in r.iter('node') if n.get('package')==PKG and n.get('clickable')=='true' and 'View class' in n.get('content-desc','') and n.get('bounds')!='[0,0][0,0]']
  if cards:
   report['class_card_sha256']=hashlib.sha256(cards[0].get('content-desc').encode()).hexdigest();call('shell','input','tap',*point(cards[0]));time.sleep(3);r=tree()
  invite=[n.get('text','') for n in r.iter('node') if re.fullmatch(r'[A-Z0-9]{6}',n.get('text',''))]
  report['class_invite_sha256']=hashlib.sha256('|'.join(invite).encode()).hexdigest() if invite else None
  labels=['Students','Content'];names=['teacher.roster','teacher.curriculum']
 else:
  # A prior module screen can be left using Android Back; no lesson is opened.
  if any(n.get('text')=='Module' for n in r.iter('node')):call('shell','input','keyevent','4');time.sleep(1);r=tree()
  labels=['Library','Skill Tree'];names=['student.library','student.skill-tree']
 coords={label:target(r,label) for label in labels}
 pid=call('shell','pidof',PKG).strip()
 if not pid.isdigit():raise RuntimeError('A single test-app process was not found')
 def metrics():
  lines=call('logcat','-d','-v','raw','--pid='+pid,'ReactNativeJS:I','*:S').splitlines();result=[]
  for line in lines:
   if '[SINAG_JOURNEY] ' not in line:continue
   try:item=json.loads(line.split('[SINAG_JOURNEY] ',1)[1])
   except ValueError:continue
   if (set(item)=={'name','sample','js_ready_ms'} and item['name'] in names
       and isinstance(item['sample'],int) and isinstance(item['js_ready_ms'],(int,float))
       and math.isfinite(item['js_ready_ms']) and item['js_ready_ms']>=0):result.append(item)
  return result
 foreground();call('shell','input','tap',*coords[labels[-1]]);time.sleep(2)
 seen={(x['name'],x['sample']) for x in metrics()};call('shell','dumpsys','gfxinfo',PKG,'reset')
 for cycle in range(1,a.cycles+1):
  for label,name in zip(labels,names):
   foreground();call('shell','input','tap',*coords[label]);deadline=time.monotonic()+20;sample=None
   while time.monotonic()<deadline:
    found=[x for x in metrics() if x['name']==name and (x['name'],x['sample']) not in seen]
    if found:sample=found[-1];break
    time.sleep(.1)
   if sample is None:raise RuntimeError('No valid readiness sample for '+name)
   seen.add((sample['name'],sample['sample']));report['samples'].append({**sample,'cycle':cycle});time.sleep(.25)
  # Preserve partial evidence if the desktop turn/process is interrupted.
  # Only a fully completed run receives the final measured status/summary.
  (OUT/'journeys.json').write_text(json.dumps(report,indent=2),encoding='utf-8')
  print('Readiness cycle '+str(cycle)+'/'+str(a.cycles),flush=True)
 stats=call('shell','dumpsys','gfxinfo',PKG,'framestats');(OUT/'frames.txt').write_text(stats,encoding='utf-8')
 if a.role=='student':
  final_tree=tree();headers=[n.get('text','') for n in final_tree.iter('node') if re.match(r'^Grade \d+\s*[·•]',n.get('text',''))]
  report['curriculum_header_sha256']=hashlib.sha256('|'.join(headers).encode()).hexdigest() if headers else None
 report['summary']={}
 for name in names:
  values=sorted(x['js_ready_ms'] for x in report['samples'] if x['name']==name)
  report['summary'][name]={'count':len(values),'median_ms':round(statistics.median(values),1),'p95_ms':values[math.ceil(.95*len(values))-1],'min_ms':values[0],'max_ms':values[-1]}
 report['status']='measured'
except Exception as e:report['status']='failed';report['error']=str(e)[:250]
finally:
 (OUT/'journeys.json').write_text(json.dumps(report,indent=2),encoding='utf-8');print(json.dumps(report.get('summary',{'error':report.get('error')})),flush=True);print('Journey report:',OUT,flush=True)
raise SystemExit(0 if report['status']=='measured' else 1)
