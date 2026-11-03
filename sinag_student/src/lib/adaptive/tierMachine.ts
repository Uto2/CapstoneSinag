import { sha256 } from '@noble/hashes/sha256';
import { bytesToHex, utf8ToBytes } from '@noble/hashes/utils';
import {Tier,tiers} from './bkt';
export type State = {machine_version:string;tier:Tier;streak:number;recent:boolean[];scaffold_mode:boolean;served_problem_ids:string[];families_seen:string[];eligible_families:string[];eligible_observations:number;hard_independent_correct:number;served_direct:number;last_correct:boolean;exhausted_scaffolds:number;selection_mismatch:number;tier_path:Tier[];terminal_reason:string;[key:string]:any};
export type Problem={id:string;tier:Tier;family_id:string;micro_skill_id:string;direct?:string;scaffolds?:string[]};
export function configuration(config:any={}) {
 const c={min_items:4,max_items:12,promote_streak:{easy:3,medium:2},demote_window:3,require_hard_for_fast_track:true,...config};
 if(!['min_items','max_items','demote_window'].every(k=>Number.isInteger(c[k]))||c.min_items<4||c.max_items<c.min_items||c.max_items>100||c.demote_window!==3||c.require_hard_for_fast_track!==true||c.start_tier!=null&&!tiers.includes(c.start_tier)||!['easy','medium'].every(k=>Number.isInteger(c.promote_streak?.[k])&&c.promote_streak[k]>0)||c.time_limit_seconds!==undefined&&(!Number.isInteger(c.time_limit_seconds)||c.time_limit_seconds<60||c.time_limit_seconds>86400))throw new Error('Invalid adaptive config');
 return c;
}
export function place(l:number|null=null,start:Tier|null=null,previous:Tier|null=null):Tier {
 const tier=start||(l===null||l<.5?'easy':l<.8?'medium':'hard');
 if(!tiers.includes(tier)||previous!==null&&!tiers.includes(previous))throw new Error('Invalid tier');
 return previous?tiers[Math.min(tiers.indexOf(tier),tiers.indexOf(previous))]:tier;
}
export function initialState(tier:Tier='easy'):State {return {machine_version:'adaptive-machine-v1',tier,streak:0,recent:[],scaffold_mode:false,served_problem_ids:[],families_seen:[],eligible_families:[],eligible_observations:0,hard_independent_correct:0,served_direct:0,last_correct:false,exhausted_scaffolds:0,selection_mismatch:0,tier_path:[tier],terminal_reason:''};}
export const seedDigest=(id:string,count:number)=>bytesToHex(sha256(utf8ToBytes(id+String(count))));
export function tieIndex(id:string,count:number,n:number){let x=parseInt(seedDigest(id,count).slice(0,8),16)||0x6D2B79F5;x^=x<<13;x^=x>>>17;x^=x<<5;return (x>>>0)%n;}
export function selectNext(pool:Problem[],s:State,micro:Record<string,number>,id:string,exposed:string[]=[]):Problem|null {
 const candidates=pool.filter(p=>!s.served_problem_ids.includes(p.id)&&!s.families_seen.includes(p.family_id)&&!exposed.includes(p.family_id));if(!candidates.length)return null;
 const rank=tiers.indexOf(s.tier),order=[...tiers].sort((a,b)=>Math.abs(tiers.indexOf(a)-rank)-Math.abs(tiers.indexOf(b)-rank)||tiers.indexOf(a)-tiers.indexOf(b));
 const options=order.map(t=>candidates.filter(p=>p.tier===t)).find(x=>x.length)!;
 const low=Math.min(...options.map(p=>micro[p.micro_skill_id]??.3));const tied=options.filter(p=>(micro[p.micro_skill_id]??.3)===low).sort((a,b)=>a.id<b.id?-1:a.id>b.id?1:0);
 return {...tied[tieIndex(id,s.served_direct,tied.length)]};
}
export function fastTrackGate(i:any){return i.p_l>=.95&&i.eligible_observations>=4&&i.hard_independent_correct>=1&&i.distinct_families>=2&&i.last_correct&&i.served_direct>=4;}
export function applyOutcome(state:State,o:{correct:boolean;independent?:boolean;direct?:boolean;tier?:Tier;family_id?:string;problem_id?:string;scaffold_exhausted?:boolean;config?:any}):State {
 const s:State=JSON.parse(JSON.stringify(state)),c=configuration(o.config);if(s.terminal_reason)return s;
 if(o.scaffold_exhausted)s.exhausted_scaffolds++;
 if(o.direct!==false){const tier=o.tier||s.tier,f=o.family_id||'',p=o.problem_id||'';s.served_direct++;s.last_correct=!!o.correct;
 if(!s.served_problem_ids.includes(p))s.served_problem_ids.push(p);if(!s.families_seen.includes(f))s.families_seen.push(f);
 if(o.independent){s.eligible_observations++;if(!s.eligible_families.includes(f))s.eligible_families.push(f);if(o.correct&&tier==='hard')s.hard_independent_correct++;}
 if(tier!==s.tier){s.tier=tier;s.recent=[];s.streak=0;}s.recent=[...s.recent,!!o.correct].slice(-3);s.streak=o.independent&&o.correct?s.streak+1:0;
 if(o.independent&&o.correct)s.scaffold_mode=false;
 if(s.recent.filter(x=>!x).length>=2){s.tier=tiers[Math.max(0,tiers.indexOf(s.tier)-1)];s.scaffold_mode=true;s.streak=0;s.recent=[];}
 else if(s.tier!=='hard'&&s.streak>=c.promote_streak[s.tier]){s.tier=tiers[tiers.indexOf(s.tier)+1];s.streak=0;s.recent=[];}
 if(s.tier_path.at(-1)!==s.tier)s.tier_path.push(s.tier);
 }return s;
}
export function isTerminal(s:State,l:number,{exhausted=false,expired=false,config={}}={}) {const c=configuration(config);if(s.terminal_reason)return s.terminal_reason;if(expired)return 'time_expired';if(s.tier==='easy'&&s.scaffold_mode&&s.exhausted_scaffolds>=2)return 'struggle_handoff';if(s.served_direct>=c.min_items&&fastTrackGate({...s,p_l:l,distinct_families:s.eligible_families.length}))return 'fast_track';if(s.served_direct>=c.max_items)return 'max_items';return exhausted?'pool_exhausted':'';}
