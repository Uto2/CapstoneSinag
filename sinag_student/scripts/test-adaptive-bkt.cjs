const fs=require('fs'),path=require('path'),assert=require('assert/strict'),ts=require('typescript');
const root=path.resolve(__dirname,'../src/lib/adaptive'),cache={};
function load(n,base=root){const candidate=path.resolve(base,n),file=fs.existsSync(candidate)&&fs.statSync(candidate).isFile()?candidate:candidate+'.ts';if(cache[file])return cache[file];if(!file.endsWith('.ts'))return require(file);const m={exports:{}};cache[file]=m.exports;new Function('require','module','exports',ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:1,target:9}}).outputText)(x=>x.startsWith('.')?load(x,path.dirname(file)):require(x),m,m.exports);return cache[file]=m.exports;}
const a=load('tierMachine'),b=load('bkt'),p={easy:{p_t:.1,p_s:.05,p_g:.3},medium:{p_t:.1,p_s:.1,p_g:.2},hard:{p_t:.1,p_s:.15,p_g:.1}};
let count=0;for(const c of JSON.parse(fs.readFileSync(path.resolve(__dirname,'../../sinag_shared/adaptive/bkt_vectors.json'))).cases){const i=c.input,e=c.expected,s=a.initialState(i.tier);let r;try{switch(c.category){
case 'bkt_update':r=b.resolveParameters(p,i.tier);assert.ok(Math.abs(b.updateBkt(i.prior,r.p_t,r.p_s,r.p_g,i.correct)-e.p_l)<1e-10);break;
case 'mcq_floor':assert.ok(Math.abs(b.resolveParameters(p,i.tier,'multiple_choice',Array.from({length:i.distinct_nonblank_options},(_,j)=>String(j))).p_g-e.p_g_effective)<1e-10);break;
case 'placement':assert.equal(a.place(i.p_l,i.teacher_start_tier,i.previous_tier),e.tier);break;
case 'promotion':s.streak=i.independent_correct_streak-1;r=a.applyOutcome(s,{correct:true,independent:true});assert.equal(r.tier,e.tier);assert.equal(r.streak===0,e.reset_streak);break;
case 'demotion':s.recent=i.recent_direct_correct_at_tier.slice(0,-1);r=a.applyOutcome(s,{correct:i.recent_direct_correct_at_tier.at(-1)});assert.equal(r.tier,e.tier);assert.equal(r.scaffold_mode,e.scaffold_mode);break;
case 'hint_policy':r=b.resolveParameters(p,i.tier,'text_input',[],i.policy,i.hints,i.correct);if('topic_eligible'in e){assert.equal(r.topic_eligible,e.topic_eligible);r=b.resolveParameters(p,i.tier,'text_input',[],i.policy,i.hints,i.correct,true);for(const k of ['p_t','p_s','p_g'])assert.equal(r[k],e.micro_parameters[k]);}else assert.ok(Math.abs(r.p_g-e.topic_p_g_effective)<1e-12);break;
case 'fast_track':assert.equal(!!a.fastTrackGate(i),e.fast_track);break;
case 'selection_seed':assert.equal(a.seedDigest(i.attempt_id,i.served_count),e.sha256_hex);break;
case 'selection':if(i.tied_candidates)assert.equal([...i.tied_candidates].sort()[a.tieIndex(i.attempt_id,i.served_count,2)],e.problem_id);else assert.equal(a.selectNext(i.candidates.map(x=>({id:x.id,tier:i.tier,family_id:x.id,micro_skill_id:x.id})),s,Object.fromEntries(i.candidates.map(x=>[x.id,x.micro_p_l])),'run').id,e.problem_id);break;
case 'scaffold':assert.equal(a.applyOutcome(a.applyOutcome(s,{correct:false}),{correct:true,direct:false}).eligible_observations,0);break;
case 'terminal':s.served_direct=i.served_direct;assert.equal(a.isTerminal(s,.3,{exhausted:true}),e.terminal_reason);break;
default:throw Error(c.category);}count++;}catch(err){throw Error(c.id+': '+err.message);}}
assert.equal(count,72);
const engine=load('adaptivePack');
let state=a.initialState();Object.assign(state,{config:a.configuration(),micro_scores:{m:.3},pending:[],assisted_problems:[],scaffold_results:{},exposed_families:[]});
const pool=Array.from({length:12},(_,i)=>({id:String(i),tier:i<4?'easy':i<8?'medium':'hard',family_id:'f'+i,micro_skill_id:'m',direct:'s'+i,scaffolds:[]}));
state.next_step_id=a.selectNext(pool,state,state.micro_scores,'run').direct;
let pack={schema:'sinag.adaptive-pack.v1',owner_id:'A',quest_id:'q',attempt_id:'run',content_version:'v',pack_version:'p',model_version:'bkt-tiered-v1',policy:b.defaultPolicy,mode:'assessment',tier_parameters:p,pool,steps:pool.map(x=>({id:x.direct,problem_id:x.id,micro_skill_id:'m',presentation:'direct',topic_reviewed:true,step_type:'text_input',options:[]})),state,served_step_ids:[state.next_step_id],topic_p_l:.3,micro_skills:[]};
for(let i=0;i<6;i++)pack=engine.advancePack(pack,pack.state.next_step_id,true);
assert.equal(pack.state.terminal_reason,'fast_track');assert.equal(pack.state.hard_independent_correct,1);assert.equal(pack.state.served_direct,6);assert.ok(pack.topic_p_l>=.95);assert.ok(pack.state.micro_scores.m>=.95);
assert.throws(()=>engine.validatePack(pack,'B','run','v'),/account/);
assert.throws(()=>engine.validatePack({...pack,steps:[{expected_regex:'secret'}]},'A','run','v'),/Unsafe/);

(async()=>{const crypto=require('crypto'),g=load('localGrader');for(const answer of ['12','−3','  1⁄2  ','Ａ']){const salt='local-test-salt',hash=crypto.pbkdf2Sync(g.normalizeAnswer(answer),salt,20000,32,'sha256').toString('hex');assert.equal(await g.localGrade(answer,{algorithm:'pbkdf2-sha256',iterations:20000,salt,hashes:[hash]}),true);}assert.equal(await g.localGrade('wrong',{algorithm:'pbkdf2-sha256',iterations:20000,salt:'test',hashes:['0'.repeat(64)]}),null);console.log('Adaptive parity: 72/72 vectors; PBKDF2 and normalization passed.');})().catch(e=>{console.error(e);process.exitCode=1;});
