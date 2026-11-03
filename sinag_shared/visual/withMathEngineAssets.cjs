const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
function copyAssets(projectRoot,destination){
 const source=path.resolve(projectRoot,'../sinag_shared/math_engine');const manifest=JSON.parse(fs.readFileSync(path.join(source,'manifest.json')));
 for(const [name,entry] of Object.entries(manifest.files)){if(name.includes('..')||path.isAbsolute(name))throw Error('Invalid manifest path');const b=fs.readFileSync(path.join(source,name));if(b.length!==entry.bytes||crypto.createHash('sha256').update(b).digest('hex')!==entry.sha256)throw Error(`Math asset integrity: ${name}`);}
 const contentFiles=Object.fromEntries(Object.entries(manifest.files).filter(([name])=>name!=='build-info.js'));
 if(crypto.createHash('sha256').update(JSON.stringify({versions:manifest.versions,files:contentFiles})).digest('hex')!==manifest.contentHash)throw Error('Math manifest identity mismatch');
 const walk=dir=>fs.readdirSync(dir,{withFileTypes:true}).flatMap(e=>{const f=path.join(dir,e.name);if(e.isSymbolicLink())throw Error('Asset symlinks are forbidden');return e.isDirectory()?walk(f):[f];});
 const expected=new Set([...Object.keys(manifest.files),'manifest.json']);
 for(const f of walk(source))if(!expected.has(path.relative(source,f).replaceAll('\\','/')))throw Error('Unlisted math asset');
 const relative=path.relative(path.resolve(projectRoot),path.resolve(destination));
 if(relative.startsWith('..')||path.isAbsolute(relative)||path.basename(destination)!=='math_engine'||path.resolve(source)===path.resolve(destination))throw Error('Unsafe asset destination');
 fs.mkdirSync(destination,{recursive:true});
 for(const f of walk(destination))if(!expected.has(path.relative(destination,f).replaceAll('\\','/')))fs.unlinkSync(f);
 for(const name of expected){const dest=path.join(destination,name);fs.mkdirSync(path.dirname(dest),{recursive:true});fs.copyFileSync(path.join(source,name),dest);}
 return destination;
}
module.exports=function withMathEngineAssets(config){
 const {withDangerousMod,withXcodeProject}=require(require.resolve('expo/config-plugins',{paths:[config._internal.projectRoot]}));
 config=withDangerousMod(config,['android',async c=>{copyAssets(c.modRequest.projectRoot,path.join(c.modRequest.platformProjectRoot,'app/src/main/assets/math_engine'));return c;}]);
 config=withDangerousMod(config,['ios',async c=>{copyAssets(c.modRequest.projectRoot,path.join(c.modRequest.platformProjectRoot,'math_engine'));return c;}]);
 return withXcodeProject(config,c=>{const project=c.modResults;const exists=Object.values(project.pbxFileReferenceSection()).some(v=>typeof v==='object'&&String(v.path).replaceAll('"','')==='math_engine');if(!exists)project.addResourceFile('math_engine',{lastKnownFileType:'folder',target:project.getFirstTarget().uuid});return c;});
};
module.exports.copyAssets=copyAssets;
