import AsyncStorage from '@react-native-async-storage/async-storage';
import { sha256 } from '@noble/hashes/sha256';
import { bytesToHex, utf8ToBytes } from '@noble/hashes/utils';
import { sessionScope, matchesSession } from '../sessionScope';
import { selectNext } from '../adaptive/tierMachine';
import { resolveSource } from './sourceResolver';
import type { QuestContext } from '../offlineLearning';
import type { AdaptivePack } from '../adaptive/adaptivePack';
const jobs = new Map<string, Promise<any>>();
const key = (owner:string) => `@sinag:${owner}:core_runtime:v1`;
const contextKey = (c:QuestContext) => JSON.stringify([c.questId,c.completionItemId||'',c.assignmentId||'']);
const empty = () => ({grants:[] as any[],statuses:{} as Record<string,any>,runs:[] as any[]});
function scope() { const s=sessionScope(); if(!s.owner)throw new Error('Sign in first.'); return {owner:s.owner,epoch:s.epoch}; }
function check(s:{owner:string;epoch:number}) { if(!matchesSession(s.owner,s.epoch))throw new Error('Session changed.'); }
async function read(owner:string) { const raw=await AsyncStorage.getItem(key(owner));return raw?JSON.parse(raw):empty(); }
async function change(s:{owner:string;epoch:number},fn:(store:ReturnType<typeof empty>)=>void) {
 const task=(jobs.get(s.owner)||Promise.resolve()).catch(()=>{}).then(async()=>{check(s);const store=await read(s.owner);check(s);fn(store);const raw=JSON.stringify(store);if(raw.length*2>500000)throw new Error('Core progress storage is full. Synchronize saved work.');await AsyncStorage.setItem(key(s.owner),raw);check(s);});jobs.set(s.owner,task);try{await task;}finally{if(jobs.get(s.owner)===task)jobs.delete(s.owner);}
}
export async function cacheCoreGrants(data:any) { const s=scope();if(data.owner_id!==s.owner||!Array.isArray(data.grants)||data.grants.length>100||data.grants.some((g:any)=>g.owner_id!==s.owner))throw new Error('Invalid grant owner.');await change(s,store=>{store.grants=data.grants;}); }
export async function cachedCoreGrant(c:QuestContext) { const s=scope();await jobs.get(s.owner);const store=await read(s.owner);check(s);return store.grants.find((g:any)=>g.owner_id===s.owner&&g.quest_id===c.questId&&g.completion_item_id===c.completionItemId&&!c.assignmentId)||null; }
export function versionAllowed(current:string,minimum:string) { const parse=(v:string)=>/^\d+\.\d+\.\d+$/.test(v)?v.split('.').map(Number):null;const a=parse(current),b=parse(minimum);if(!a||!b)return false;for(let i=0;i<3;i++){if(a[i]!==b[i])return a[i]>b[i];}return true; }
export async function cacheCoreStatus(release:number,status:any,appVersion:string) { const s=scope();if(!['active','deprecated','revoked'].includes(status.status)||!Array.isArray(status.revoked_problem_ids))throw new Error('Invalid release status.');await change(s,store=>{store.statuses[String(release)]={...status,allowed:status.status!=='revoked'&&versionAllowed(appVersion,status.min_app_version),checkedAt:Date.now()};}); }
export async function coreReleases() { const s=scope(),store=await read(s.owner);check(s);return [...new Set<number>([...store.grants.map((g:any)=>g.release),...store.runs.map((r:any)=>r.grant.release)])]; }
export function deterministicEventId(run:string,index:number) { const bytes=sha256(utf8ToBytes(`sinag-core-event:${run}:${index}`)).slice(0,16);bytes[6]=(bytes[6]&15)|64;bytes[8]=(bytes[8]&63)|128;const hex=bytesToHex(bytes);return `${hex.slice(0,8)}-${hex.slice(8,12)}-${hex.slice(12,16)}-${hex.slice(16,20)}-${hex.slice(20)}`; }
async function assets(grant:any) { const {readCoreFile}=await import('./corePatches');return readCoreFile(grant); }
function hydrate(grant:any,record:any,file:any,status:any):AdaptivePack {
 const topic=file.topics.find((t:any)=>t.quest_id===grant.quest_id);if(!topic)throw new Error('Bundled topic does not match the class grant.');
 const revoked=new Set(status.revoked_problem_ids),steps=topic.steps.filter((s:any)=>!revoked.has(s.problem_id)).map((s:any)=>({...s,topic_reviewed:grant.reviewed_problem_ids.includes(s.problem_id)}));
 const pool=steps.filter((s:any)=>s.presentation==='direct').map((s:any)=>({id:s.problem_id,tier:s.difficulty_tier,family_id:s.family_id,micro_skill_id:s.micro_skill_id,direct:s.id,scaffolds:steps.filter((x:any)=>x.problem_id===s.problem_id&&x.presentation==='scaffold').map((x:any)=>x.id)}));
 const state=JSON.parse(JSON.stringify(record.state));state.pending=state.pending.filter((id:string)=>steps.some((x:any)=>x.id===id));
 if(!state.terminal_reason&&(!state.next_step_id||!steps.some((x:any)=>x.id===state.next_step_id))) { state.next_step_id=state.pending[0]||selectNext(pool,state,state.micro_scores,record.attempt_id,state.exposed_families)?.direct||null;if(!state.next_step_id)state.terminal_reason='pool_exhausted'; }
 return {workspace_policy:grant.workspace_policy,schema:'sinag.adaptive-pack.v1',owner_id:grant.owner_id,quest_id:grant.quest_id,attempt_id:record.attempt_id,content_version:record.content_version,pack_version:grant.sha256,mode:'assessment',model_version:grant.model_version,policy:grant.policy,tier_parameters:grant.tier_parameters,pool,steps,state,served_step_ids:record.served_step_ids||[],topic_p_l:record.topic_p_l??grant.topic_p_l,micro_skills:[]};
}
export async function loadCoreRun(api:any,c:QuestContext) {
 const s=scope();let store=await read(s.owner);check(s);let grant=store.grants.find((g:any)=>g.quest_id===c.questId&&g.completion_item_id===c.completionItemId&&g.owner_id===s.owner&&!c.assignmentId);
 if(!grant||!Number.isFinite(Date.parse(grant.valid_until))||Date.parse(grant.valid_until)<=Date.now())throw new Error('Connect once to unlock your class topics');
 let record=store.runs.find((r:any)=>r.context===contextKey(c));
 if(record) { grant=record.grant; if(record.envelope&&Date.now()-Date.parse(record.envelope.client_started_at)>14*86400000)throw new Error('Offline claim expired. Saved work is retained for review.'); }
 const status=store.statuses[String(grant.release)];
 if(!status||!status.allowed)throw new Error('Connect to refresh content or update the app.');
 const source=resolveSource({owner:grant.owner_id,currentOwner:s.owner,released:true,available:true,core:{kind:'core_pool',questId:c.questId},coreRevoked:!status.allowed});
 if(source?.kind!=='core_pool')throw new Error('Core Pool is not available for this activity.');
 const file=await assets(grant);check(s);
 const {queueRequest}=await import('../offlineSync');
 if(record?.envelope)await queueRequest(s.owner,s.epoch,'post','/adaptive/offline-attempts/',record.envelope,true);
 let online:any;
 try {
   if(record) { const result=(await api.get(`/quests/${c.questId}/run-status/`,{params:{attempt_id:record.attempt_id},_requireOnline:true})).data;online={...result,content_version:record.content_version,event_ids:[]}; }
   else online=(await api.post(`/quests/${c.questId}/start/`,{completion_item_id:c.completionItemId},{timeout:12000})).data;
 } catch(error:any) {
   check(s);
   // A not-yet-synced offline UUID is legitimately unknown on the server.
   if(error.response&&![408,429].includes(error.response.status)&&error.response.status<500&&!(record?.envelope&&error.response.status===404)){await change(s,x=>{x.grants=x.grants.filter(g=>g.quest_id!==c.questId||g.completion_item_id!==c.completionItemId);});throw error;}
 }
 check(s);
 if(online) {
   const pack=(await api.get(`/quests/${c.questId}/adaptive-pack/`,{params:{attempt_id:online.attempt_id},_requireOnline:true})).data;
   check(s);record={context:contextKey(c),attempt_id:online.attempt_id,content_version:pack.content_version,state:pack.state,topic_p_l:pack.topic_p_l,served_step_ids:pack.served_step_ids,event_index:record?.event_index||0,run:{...online,local_deadline:online.expires_at?Date.parse(online.expires_at):null},grant};
   await change(s,x=>{x.runs=[...x.runs.filter(r=>r.context!==record.context),record];});
   return {pack:hydrate(grant,record,file,status),run:record.run,offline:false};
 }
 if(!record) {
   const {randomUUID}=await import('expo-crypto');const id=randomUUID();const started=new Date().toISOString();
   record={context:contextKey(c),attempt_id:id,content_version:grant.content_version,state:grant.state,topic_p_l:grant.topic_p_l,served_step_ids:[],event_index:0,grant,
    envelope:{attempt_id:id,event_id:deterministicEventId(id,-1),quest_id:c.questId,completion_item_id:c.completionItemId,release:grant.release,client_started_at:started},
    run:{attempt_id:id,content_version:grant.content_version,event_ids:[],state:'in_progress',mode:'assessment',origin:'offline_started',local_deadline:null,expires_at:null,server_now:started}};
   await change(s,x=>{if(x.runs.some(r=>r.context===record.context))throw new Error('Activity start already in progress. Reopen it.');if(x.runs.length>=10)throw new Error('Synchronize saved Core Pool work before starting another activity.');x.runs.push(record);});
   await queueRequest(s.owner,s.epoch,'post','/adaptive/offline-attempts/',record.envelope,true);
 }
 return {pack:hydrate(record.grant,record,file,status),run:record.run,offline:true};
}
export async function reserveCoreEvent(c:QuestContext) { const s=scope();let event:any=null;await change(s,store=>{const r=store.runs.find(x=>x.context===contextKey(c));if(r){event={event_id:deterministicEventId(r.attempt_id,r.event_index++),occurred_at:new Date().toISOString(),content_version:r.content_version};}});return event; }
export async function saveCoreCheckpoint(c:QuestContext,pack:AdaptivePack) { const s=scope();let found=false;await change(s,store=>{const r=store.runs.find(x=>x.context===contextKey(c)&&x.attempt_id===pack.attempt_id);if(r){r.state=pack.state;r.topic_p_l=pack.topic_p_l;r.served_step_ids=pack.served_step_ids;found=true;}});return found; }

// Explicit, owner-scoped readiness check; does not start an attempt or award credit.
export async function coreOfflineReadiness() {
 const s=scope();await jobs.get(s.owner);const store=await read(s.owner);check(s);
 const rows:{questId:string;itemId:string;title:string;ready:boolean;message:string}[]=[];
 for(const grant of store.grants.slice(0,100)) {
  let message='Ready on this device';
  try {
   if(grant.owner_id!==s.owner||!Number.isFinite(Date.parse(grant.valid_until))||Date.parse(grant.valid_until)<=Date.now())throw Error('Connect to renew class access.');
   if(!store.statuses[String(grant.release)]?.allowed)throw Error('Connect to refresh release status.');
   await assets(grant);check(s);
  } catch(error:any) { message=error.message||'Content could not be verified on this device.'; }
  rows.push({questId:grant.quest_id,itemId:grant.completion_item_id,title:grant.quest_name||'Bundled adaptive practice',ready:message==='Ready on this device',message});
 }
 check(s);return rows;
}
