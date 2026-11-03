"""Phase 0 only. No account login or curriculum interaction; isolated APK only."""
import json, os, queue, re, subprocess, threading, time
from pathlib import Path
import xml.etree.ElementTree as ET

ROOT = Path(__file__).resolve().parents[3]
ADB = Path(os.environ['LOCALAPPDATA']) / 'Android/Sdk/platform-tools/adb.exe'
PACKAGE = 'ph.sinag.spike.visual0'
OUTPUT = ROOT / 'dist/visual-phase0/device-timings.json'

def adb(*args, timeout=30):
    return subprocess.check_output([str(ADB), *args], timeout=timeout, stderr=subprocess.STDOUT).decode(errors='replace')

device = dict(model=adb('shell','getprop','ro.product.model').strip(),
              android=adb('shell','getprop','ro.build.version.release').strip(),
              mem_total_kib=int(re.search(r'MemTotal:\s+(\d+)',adb('shell','cat','/proc/meminfo'))[1]),
              webview=[s.strip() for s in adb('shell','dumpsys','webviewupdate').splitlines() if 'Current WebView package' in s])
result = dict(device=device, protocol='App force-stop before each sample; OS/file caches not reset. Warm reveal is RN two-animation-frame estimate, not tap-to-pixel.', samples=[])
OUTPUT.parent.mkdir(parents=True,exist_ok=True)
def save(): OUTPUT.write_text(json.dumps(result,indent=2)+'\n',encoding='utf-8')

for index in range(20):
    sample={'index':index+1}
    adb('shell','am','force-stop',PACKAGE)
    # Stream only new log messages; never clear the phone's other diagnostic logs.
    proc=subprocess.Popen([str(ADB),'logcat','-T','1','-v','brief','ReactNativeJS:I','*:S'],stdout=subprocess.PIPE,stderr=subprocess.STDOUT,text=True,encoding='utf-8',errors='replace')
    lines=queue.Queue()
    def read(stream):
        for line in stream: lines.put(line)
    threading.Thread(target=read,args=(proc.stdout,),daemon=True).start()
    def await_event(kind):
        end=time.monotonic()+30
        while time.monotonic()<end:
            try: line=lines.get(timeout=.5)
            except queue.Empty: continue
            if 'SINAG_PHASE0 ' not in line: continue
            payload=line.split('SINAG_PHASE0 ',1)[1].strip()
            try: event=json.loads(payload)
            except ValueError: continue
            if event.get('type')=='ERROR': raise RuntimeError(str(event))
            if event.get('type')==kind: return event
        raise TimeoutError(f'No {kind} from isolated app')
    try:
        # Drain the single historical line before starting this new process.
        time.sleep(.4)
        while not lines.empty(): lines.get_nowait()
        sample['am_start']=adb('shell','am','start','-W','-n',PACKAGE+'/.MainActivity')
        sample['cold']=await_event('READY')
        adb('shell','uiautomator','dump','/data/local/tmp/sinag-phase0.xml')
        xml=ET.fromstring(adb('shell','cat','/data/local/tmp/sinag-phase0.xml'))
        node=next(n for n in xml.iter('node') if n.attrib.get('content-desc')=='Reveal warmed engine')
        x1,y1,x2,y2=map(int,re.findall(r'\d+',node.attrib['bounds']))
        adb('shell','input','tap',str((x1+x2)//2),str((y1+y2)//2))
        sample['warm_reveal']=await_event('REVEAL')
    except Exception as error:
        sample['error']=str(error)
    finally:
        proc.terminate()
        try: proc.wait(timeout=5)
        except subprocess.TimeoutExpired: proc.kill()
        result['samples'].append(sample); save()
    print(json.dumps(sample),flush=True)
    if 'error' in sample: break
save()
