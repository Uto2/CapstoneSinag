"""Supplement apkanalyzer's required comparison with actual ZIP/file sizes."""
import hashlib, json, zipfile
from pathlib import Path
root=Path(__file__).resolve().parents[3]
folder=root/'dist/visual-phase0'
report={}
for name in ['base','spike']:
    p=folder/f'{name}.apk'
    with zipfile.ZipFile(p) as z:
        entries=z.infolist()
        report[name]={
            'apk_bytes':p.stat().st_size,
            'sha256':hashlib.sha256(p.read_bytes()).hexdigest(),
            'zip_compressed_member_bytes':sum(x.compress_size for x in entries),
            'zip_uncompressed_member_bytes':sum(x.file_size for x in entries),
            'abis':sorted({x.filename.split('/')[1] for x in entries if x.filename.startswith('lib/')}),
            'math_engine_compressed_bytes':sum(x.compress_size for x in entries if x.filename.startswith('assets/math_engine/')),
            'math_engine_raw_bytes':sum(x.file_size for x in entries if x.filename.startswith('assets/math_engine/')),
        }
        if name=='spike':
            manifest=json.loads(z.read('assets/math_engine/manifest.json'))
            for path,meta in manifest['files'].items():
                assert hashlib.sha256(z.read('assets/math_engine/'+path)).hexdigest()==meta['sha256'],path
            report['vendor_versions']=manifest['versions']
with zipfile.ZipFile(folder/'base.apk') as a,zipfile.ZipFile(folder/'spike.apk') as b:
    artwork=[p for p in a.namelist() if p.lower().endswith(('.png','.jpg','.webp'))]
    changes=[p for p in artwork if p not in b.namelist() or a.read(p)!=b.read(p)]
    report['baseline_artwork_files']=len(artwork)
    report['changed_or_missing_artwork']=changes
    assert not changes,'Artwork changed'
assert report['base']['abis']==report['spike']['abis']==['arm64-v8a']
report['apk_delta_bytes']=report['spike']['apk_bytes']-report['base']['apk_bytes']
report['engine_2_5_decimal_MB_gate_passed']=report['apk_delta_bytes']<=2_500_000
report['scope']='Engine dependencies/assets + measurement harness. No Core Pool content included.'
(folder/'apk-analysis.json').write_text(json.dumps(report,indent=2)+'\n')
print(json.dumps(report,indent=2))
