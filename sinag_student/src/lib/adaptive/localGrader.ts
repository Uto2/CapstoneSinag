import {gradeVisual} from '../visual/graders/spatial';
import {pbkdf2Async} from '@noble/hashes/pbkdf2';
import {sha256} from '@noble/hashes/sha256';
import {utf8ToBytes,bytesToHex} from '@noble/hashes/utils';
export function normalizeAnswer(answer:string){if([...answer].length>512)throw new Error('Answer too long');const s=answer.normalize('NFKC').replace(/−/g,'-').replace(/⁄/g,'/').replace(/\s+/gu,' ').trim();if(!s||[...s].length>128)throw new Error('Provide 1–128 characters');return s;}
export async function localGrade(answer:string,key:any):Promise<boolean|null>{if(key?.algorithm!=='pbkdf2-sha256'||key.iterations!==20000||typeof key.salt!=='string'||key.salt.length>128||!Array.isArray(key.hashes)||key.hashes.length>8)throw new Error('Unsupported answer key');if(!key.hashes.length)return null;const hash=bytesToHex(await pbkdf2Async(sha256,utf8ToBytes(normalizeAnswer(answer)),utf8ToBytes(key.salt),{c:20000,dkLen:32,asyncTick:8}));return key.hashes.includes(hash)?true:key.nonmatch==='incorrect'?false:null;}

export async function localGradeStep(answer:string,step:any,mode:string):Promise<boolean|null>{
 if(step.step_type==='widget'){
  if(mode!=='practice'||!step.answer_spec)return null;
  try{return gradeVisual(answer,step.answer_spec);}catch{return null;}
 }
 return localGrade(answer,step.answer_key);
}
