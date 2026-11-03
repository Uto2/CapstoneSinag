import fs from 'node:fs';
import {createRequire} from 'node:module';
const require=createRequire(import.meta.url);
import path from 'node:path';
import crypto from 'node:crypto';
import {fileURLToPath} from 'node:url';
const app=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..'),root=path.resolve(app,'..'),out=path.join(root,'sinag_shared/math_engine');
const pinned={jsxgraph:'1.14.2',katex:'0.19.1',mathlive:'0.111.1'};
const versions={};
for(const [pkg,version] of Object.entries(pinned)){versions[pkg]=JSON.parse(fs.readFileSync(path.join(app,'node_modules',pkg,'package.json'))).version;if(versions[pkg]!==version)throw Error(`Unreviewed ${pkg} version`);}
for(const dir of ['vendor','fonts']){const dest=path.join(out,dir);fs.mkdirSync(dest,{recursive:true});for(const name of fs.readdirSync(dest)){if(!fs.statSync(path.join(dest,name)).isFile())throw Error('Unexpected generated asset directory');fs.unlinkSync(path.join(dest,name));}}
const copy=(src,dest)=>fs.copyFileSync(path.join(app,'node_modules',src),path.join(out,dest));
for(const [src,dest] of [['jsxgraph/distrib/jsxgraphcore.js','vendor/jsxgraphcore.js'],['jsxgraph/distrib/jsxgraph.css','vendor/jsxgraph.css'],['jsxgraph/LICENSE.MIT','vendor/JSXGraph-LICENSE.MIT'],['katex/dist/katex.min.js','vendor/katex.min.js'],['katex/LICENSE','vendor/KaTeX-LICENSE'],['mathlive/mathlive.min.js','vendor/mathlive.min.js'],['mathlive/LICENSE.txt','vendor/MathLive-LICENSE']])copy(src,dest);
const css=fs.readFileSync(path.join(app,'node_modules/katex/dist/katex.min.css'),'utf8').replace(/url\(fonts\/[^)]+\.(?:woff|ttf)\) format\("[^"]+"\),?/g,'').replace(/,(?=[;}])/g,'').replaceAll('fonts/','../fonts/');
if(/\.(woff|ttf)\b/.test(css))throw Error('Non-woff2 font remained');
fs.writeFileSync(path.join(out,'vendor/katex.min.css'),css);
// Shared union: MathLive and KaTeX use distinct fonts. Never substitute incompatible glyph metrics.
for(const dir of ['katex/dist/fonts','mathlive/fonts'])for(const name of fs.readdirSync(path.join(app,'node_modules',dir)).filter(n=>n.endsWith('.woff2'))){const src=path.join(app,'node_modules',dir,name),dest=path.join(out,'fonts',name);if(fs.existsSync(dest)&&!fs.readFileSync(src).equals(fs.readFileSync(dest)))throw Error('Font collision');fs.copyFileSync(src,dest);}
fs.copyFileSync(path.join(root,'sinag_shared/visual/wave6.cjs'),path.join(out,'wave6.js'));
fs.copyFileSync(path.join(root,'sinag_shared/visual/protocol.cjs'),path.join(out,'protocol.js'));
const hash=b=>crypto.createHash('sha256').update(b).digest('hex');
function inventory(){const files={};function visit(dir){for(const entry of fs.readdirSync(dir,{withFileTypes:true}).sort((a,b)=>a.name.localeCompare(b.name))){const file=path.join(dir,entry.name);if(entry.isDirectory())visit(file);else if(!['manifest.json','build-info.js'].includes(entry.name)){const b=fs.readFileSync(file);files[path.relative(out,file).replaceAll('\\','/')]={bytes:b.length,sha256:hash(b)};}}}visit(out);return files;}
const files=inventory(),contentHash=hash(JSON.stringify({versions,files}));
fs.writeFileSync(path.join(out,'build-info.js'),`window.SINAG_BUILD=${JSON.stringify({engineVersion:'1',manifestHash:contentHash})};\n`);
const info=fs.readFileSync(path.join(out,'build-info.js'));files['build-info.js']={bytes:info.length,sha256:hash(info)};
fs.writeFileSync(path.join(out,'manifest.json'),JSON.stringify({schema_version:1,versions,contentHash,files},null,2)+'\n');
// A sandbox without allow-same-origin has an opaque origin: HTTP fonts require
// CORS. Embed only the pinned woff2 bytes in the web CSS, retaining the sandbox.
// Native assets retain the stricter font-src 'self' and separate font files.
for(const name of ['sinag_student','sinag_teacher']){
 const dest=path.join(root,name,'public/math_engine');require('../../sinag_shared/visual/withMathEngineAssets.cjs').copyAssets(path.join(root,name),dest);
 const webCss=css.replace(/url\(\.\.\/fonts\/([^)]+)\)/g,(_,font)=>`url(data:font/woff2;base64,${fs.readFileSync(path.join(out,'fonts',font)).toString('base64')})`);
 fs.writeFileSync(path.join(dest,'vendor/katex.min.css'),webCss);
 fs.writeFileSync(path.join(dest,'index.html'),fs.readFileSync(path.join(out,'index.html'),'utf8').replace("font-src 'self';","font-src 'self' data:;"));
 const webFiles={};for(const file of Object.keys(files).filter(f=>f!=='build-info.js')){const b=fs.readFileSync(path.join(dest,file));webFiles[file]={bytes:b.length,sha256:hash(b)};}
 const webHash=hash(JSON.stringify({versions,files:webFiles}));
 fs.writeFileSync(path.join(dest,'build-info.js'),`window.SINAG_BUILD=${JSON.stringify({engineVersion:'1',manifestHash:webHash})};\n`);
 const b=fs.readFileSync(path.join(dest,'build-info.js'));webFiles['build-info.js']={bytes:b.length,sha256:hash(b)};
 const webManifest={schema_version:1,versions,contentHash:webHash,sourceContentHash:contentHash,variant:'web-embedded-woff2',files:webFiles};
 fs.writeFileSync(path.join(dest,'manifest.json'),JSON.stringify(webManifest,null,2)+'\n');
 fs.writeFileSync(path.join(root,'sinag_shared/visual/web-manifest.json'),JSON.stringify(webManifest,null,2)+'\n');
}
console.log(JSON.stringify({versions,contentHash,files:Object.keys(files).length,rawBytes:Object.values(files).reduce((n,f)=>n+f.bytes,0)}));
