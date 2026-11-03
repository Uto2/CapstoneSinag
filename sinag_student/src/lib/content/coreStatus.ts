import { QueryClient } from '@tanstack/react-query';
import Constants from 'expo-constants';
import { cacheCoreGrants, cacheCoreStatus, coreReleases } from './coreOffline';
import { readCoreFile, saveCorePatch, hasCorePatch } from './corePatches';
import { sessionScope, matchesSession } from '../sessionScope';
const queries=new QueryClient();
const bundled=require('../../../assets/core_pool/manifest.json');
export async function refreshCoreContent(api:any) {
 const scope=sessionScope();if(!scope.owner)return;
 const current=()=>matchesSession(scope.owner!,scope.epoch);
 try {
  const result=await api.get('/content/core-pool/grants/',{_requireOnline:true,timeout:12000});
  if(!current())return;await cacheCoreGrants(result.data);
  const releases=[...new Set([bundled.version,...await coreReleases()])].slice(-12);
  for(const release of releases){
   try {
   const status=await queries.fetchQuery({queryKey:['core-status',scope.owner,scope.epoch,release],staleTime:6*60*60*1000,retry:false,queryFn:async()=> (await api.get('/content/core-pool/status/',{params:{release},_requireOnline:true,timeout:12000})).data});
   if(!current())return;await cacheCoreStatus(release,status,Constants.expoConfig?.version||'0.0.0');
   const patch=status.patch;
   if(patch){
    if(patch.bytes>150*1024||!/^\/content\/core-pool\/patch\/\d+\/$/.test(patch.url))throw new Error('Invalid patch location or size.');
    if(!await hasCorePatch(patch)) queries.removeQueries({queryKey:['core-patch',patch.sha256]});
    await queries.fetchQuery({queryKey:['core-patch',patch.sha256],staleTime:6*60*60*1000,retry:false,queryFn:async()=>{
      const response=await api.get(patch.url,{responseType:'text',transformResponse:[(x:any)=>x],_requireOnline:true,timeout:12000});
      if(!current())throw new Error('Session changed.');await saveCorePatch(patch,response.data);return true;
    }});
   }
   // Expo Go assets may still live on Metro until downloaded. Warm only authorized files while online.
   for (const grant of result.data.grants.filter((g:any)=>g.release===release)) {
     if (!current()) return;
     try { await readCoreFile(grant); } catch { /* The start screen reports unavailable assets honestly. */ }
   }
   } catch(error:any) {
     if(current()&&[403,404].includes(error.response?.status))await cacheCoreStatus(release,{status:'revoked',revoked_problem_ids:[],min_app_version:'0.0.0'},'0.0.0');
   }
  }
 }catch(error:any){
  if(current()&&[401,403].includes(error.response?.status))await cacheCoreGrants({owner_id:scope.owner,grants:[]});
  // Offline/rejected refresh never grants access or creates an attempt.
 }
}
