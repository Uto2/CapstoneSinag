const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const root = path.resolve(process.argv[2] || '');
if (!root.includes(`${path.sep}dist${path.sep}ap${path.sep}`)) throw new Error('Isolated build only');
const out = path.join(root, 'assets/math_engine');
fs.mkdirSync(path.join(out, 'vendor'), { recursive: true });
fs.mkdirSync(path.join(out, 'fonts'), { recursive: true });
const copy = (src, dest) => fs.copyFileSync(path.join(root, 'node_modules', src), path.join(out, dest));
for (const name of ['index.html','spike.js']) fs.copyFileSync(path.join(__dirname,name),path.join(out,name));
copy('jsxgraph/distrib/jsxgraphcore.js','vendor/jsxgraphcore.js');
copy('jsxgraph/distrib/jsxgraph.css','vendor/jsxgraph.css');
copy('jsxgraph/LICENSE.MIT','vendor/JSXGraph-LICENSE.MIT');
copy('katex/dist/katex.min.js','vendor/katex.min.js');
copy('katex/LICENSE','vendor/KaTeX-LICENSE');
copy('mathlive/mathlive.min.js','vendor/mathlive.min.js');
copy('mathlive/LICENSE.txt','vendor/MathLive-LICENSE');
const css = fs.readFileSync(path.join(root,'node_modules/katex/dist/katex.min.css'),'utf8')
  .replace(/url\(fonts\/[^)]+\.(?:woff|ttf)\) format\("[^"]+"\),?/g,'')
  .replace(/,(?=[;}])/g,'').replace(/fonts\//g,'../fonts/');
fs.writeFileSync(path.join(out,'vendor/katex.min.css'),css);
// Union of actual font files, not an assumption that the packages share fonts.
for (const dir of ['katex/dist/fonts','mathlive/fonts']) {
  for (const name of fs.readdirSync(path.join(root,'node_modules',dir)).filter(x=>x.endsWith('.woff2'))) {
    const src=path.join(root,'node_modules',dir,name), dest=path.join(out,'fonts',name);
    if(fs.existsSync(dest) && !fs.readFileSync(src).equals(fs.readFileSync(dest))) throw new Error(`Font collision: ${name}`);
    fs.copyFileSync(src,dest);
  }
}
const files={};
function visit(dir) { for(const entry of fs.readdirSync(dir,{withFileTypes:true})) {
  const file=path.join(dir,entry.name); if(entry.isDirectory()) visit(file);
  else if(entry.name!=='manifest.json') { const b=fs.readFileSync(file); files[path.relative(out,file).replaceAll('\\','/')]={bytes:b.length,sha256:crypto.createHash('sha256').update(b).digest('hex')}; }
}}
visit(out);
const versions={}; for(const p of ['jsxgraph','katex','mathlive']) versions[p]=JSON.parse(fs.readFileSync(path.join(root,'node_modules',p,'package.json'))).version;
fs.writeFileSync(path.join(out,'manifest.json'),JSON.stringify({phase:0,versions,files},null,2));
console.log(JSON.stringify({versions,files:Object.keys(files).length,rawBytes:Object.values(files).reduce((n,f)=>n+f.bytes,0)}));
