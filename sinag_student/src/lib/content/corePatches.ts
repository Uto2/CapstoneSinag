import AsyncStorage from '@react-native-async-storage/async-storage';
import { sha256 } from '@noble/hashes/sha256';
import { bytesToHex, utf8ToBytes } from '@noble/hashes/utils';
import { CorePoolCache } from './corePool';
const patchKey='@sinag:system:core_patches:v1';let writer=Promise.resolve();
export async function saveCorePatch(descriptor:any, raw:string) {
 const bytes=utf8ToBytes(raw);
 if(bytes.length>150*1024||bytesToHex(sha256(bytes))!==descriptor.sha256)throw new Error('Patch integrity check failed.');
 const parsed=JSON.parse(raw);
 if(parsed.schema!=='sinag.core-pool.v1'||parsed.release!==descriptor.release||!Array.isArray(parsed.topics))throw new Error('Patch release mismatch.');
 const task=writer.catch(()=>{}).then(async()=>{const current=JSON.parse(await AsyncStorage.getItem(patchKey)||'[]');const rows=[...current.filter((p:any)=>p.release!==descriptor.release||p.file!==descriptor.file),{release:descriptor.release,file:descriptor.file,sha256:descriptor.sha256,raw}].slice(-2);await AsyncStorage.setItem(patchKey,JSON.stringify(rows));});writer=task;await task;
}
export async function hasCorePatch(descriptor:any) { await writer;const rows=JSON.parse(await AsyncStorage.getItem(patchKey)||'[]');return rows.some((p:any)=>p.release===descriptor.release&&p.file===descriptor.file&&p.sha256===descriptor.sha256); }
export async function readCoreFile(grant:any) {
 await writer;const rows=JSON.parse(await AsyncStorage.getItem(patchKey)||'[]');const patch=rows.find((p:any)=>p.release===grant.release&&p.file===grant.file&&p.sha256===grant.sha256);
 if(patch)return new CorePoolCache(async()=>patch.raw).load(grant.file,grant.sha256,grant.release);
 const {corePoolFiles}=await import('./corePoolAssets');return corePoolFiles.load(grant.file,grant.sha256,grant.release);
}
