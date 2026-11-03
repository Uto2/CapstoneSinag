const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto'),zlib=require('node:zlib');
const root=path.resolve(__dirname,'../../sinag_shared/math_engine'),m=JSON.parse(fs.readFileSync(path.join(root,'manifest.json')));
let compressed=0,raw=0;
for(const [name,entry] of Object.entries(m.files)){assert.ok(!name.includes('..')&&!path.isAbsolute(name));assert.ok(!/\.(ttf|woff|mp3|wav)$/.test(name));const b=fs.readFileSync(path.join(root,name));assert.equal(b.length,entry.bytes,name);assert.equal(crypto.createHash('sha256').update(b).digest('hex'),entry.sha256,name);raw+=b.length;compressed+=zlib.deflateRawSync(b,{level:9}).length;}
compressed+=zlib.deflateRawSync(fs.readFileSync(path.join(root,'manifest.json')),{level:9}).length;
const reserve=1048576,cap=2621440;assert.ok(compressed+reserve<=cap,`Visual assets plus native/bundle reserve exceed ${cap} bytes`);
assert.deepEqual(m.versions,{jsxgraph:'1.14.2',katex:'0.19.1',mathlive:'0.111.1'});
console.log(JSON.stringify({rawAssets:raw,compressedAssets:compressed,nativeAndBundleReserve:reserve,totalBudgeted:compressed+reserve,cap,note:'Asset CI gate with reserve; actual release APK delta still requires apkanalyzer.'}));

for(const app of ['sinag_student','sinag_teacher']){
 const webRoot=path.resolve(__dirname,'../../',app,'public/math_engine'),web=JSON.parse(fs.readFileSync(path.join(webRoot,'manifest.json')));
 assert.equal(web.sourceContentHash,m.contentHash);
 const contentFiles=Object.fromEntries(Object.entries(web.files).filter(([name])=>name!=='build-info.js'));
 assert.equal(crypto.createHash('sha256').update(JSON.stringify({versions:web.versions,files:contentFiles})).digest('hex'),web.contentHash);
 assert.equal(web.contentHash,require('../../sinag_shared/visual/web-manifest.json').contentHash);
 for(const [name,e] of Object.entries(web.files)){const b=fs.readFileSync(path.join(webRoot,name));assert.equal(b.length,e.bytes);assert.equal(crypto.createHash('sha256').update(b).digest('hex'),e.sha256);}
 assert.match(fs.readFileSync(path.join(webRoot,'vendor/katex.min.css'),'utf8'),/data:font\/woff2;base64/);
}
console.log('Both web variants verified against their manifests; embedded woff2 fonts preserve opaque iframe isolation.');
