const fs=require('fs'),path=require('path'),assert=require('assert/strict'),ts=require('typescript'),crypto=require('crypto');
function load(name){const m={exports:{}};new Function('require','module','exports',ts.transpileModule(fs.readFileSync(path.join(__dirname,'../src/lib/content',name+'.ts'),'utf8'),{compilerOptions:{module:1,target:9}}).outputText)(require,m,m.exports);return m.exports;}
(async()=>{
 const {CorePoolCache}=load('corePool'),{resolveSource}=load('sourceResolver');
 const raw=JSON.stringify({schema:'sinag.core-pool.v1',release:1,topics:[]});const hash=crypto.createHash('sha256').update(raw).digest('hex');let reads=0;
 const cache=new CorePoolCache(async()=>{reads++;return raw});
 await cache.load('a',hash,1);await cache.load('b',hash,1);await cache.load('a',hash,1);assert.equal(reads,2);
 await cache.load('c',hash,1);await cache.load('b',hash,1);assert.equal(reads,4);
 await assert.rejects(cache.load('x','0'.repeat(64),1));await assert.rejects(cache.load('x',hash,2));
 const c={owner:'A',currentOwner:'A',released:true,available:true,core:{kind:'core_pool',questId:'c'},teacher:{kind:'teacher',questId:'t'},remediation:{kind:'remediation',questId:'r'}};
 assert.equal(resolveSource(c).questId,'r');assert.equal(resolveSource({...c,remediation:undefined}).questId,'t');
 assert.equal(resolveSource({...c,available:false}),null);assert.equal(resolveSource({...c,currentOwner:'B'}),null);
 assert.equal(resolveSource({...c,teacher:undefined,remediation:undefined,coreRevoked:true}),null);
 const root=path.join(__dirname,'../assets/core_pool'),manifest=JSON.parse(fs.readFileSync(path.join(root,'manifest.json')));
 for(const [name,expected] of Object.entries(manifest.files)){const bytes=fs.readFileSync(path.join(root,name+'.sinagpack'));assert.equal(crypto.createHash('sha256').update(bytes).digest('hex'),expected);const pack=JSON.parse(bytes);for(const topic of pack.topics)for(const step of topic.steps){assert.ok(!('expected_regex' in step));assert.ok(!('expected_display'in step));assert.ok(!('answer_spec'in step));}}
 console.log('Core Pool checks passed: SHA-256, bounded LRU, release identity, source priority, access/owner rejection and pack redaction.');
})().catch(e=>{console.error(e);process.exitCode=1});
