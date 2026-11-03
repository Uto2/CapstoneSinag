// Teacher triage, never a mastery decision. Five observations is a conservative UI
// minimum, not a validated diagnostic cutoff; mastery retains its server policy.
export function classifyLearnerTier(student:any): {tier:'needs_help'|'mid'|'on_track'|'unknown';label:string;tone:'danger'|'warning'|'success'|'neutral';priorityRank:number} {
 const value=student?.independent_accuracy?.value,count=student?.independent_accuracy?.denominator;
 const valid=(n:any)=>typeof n==='number'&&Number.isFinite(n)&&n>=0&&n<=1;
 const result=(tier:'needs_help'|'mid'|'on_track'|'unknown',label:string,tone:'danger'|'warning'|'success'|'neutral',priorityRank:number)=>({tier,label,tone,priorityRank});
 if(!Number.isInteger(count)||count<1||!valid(value))return result('unknown','NO INDEPENDENT EVIDENCE','neutral',1);
 if(count<5)return result('unknown',`LIMITED EVIDENCE (${count} answers)`,'neutral',1);
 if(value<.5)return result('needs_help','REVIEW PRIORITY','danger',4);
 const scores=(Array.isArray(student.skill_insights)?student.skill_insights:[]).map((s:any)=>s.p_l).filter(valid);
 const average=scores.length?scores.reduce((a:number,b:number)=>a+b,0)/scores.length:null;
 if(value<.8||average!==null&&average<.8)return result('mid','DEVELOPING','warning',3);
 if(average===null)return result('unknown','MASTERY EVIDENCE UNAVAILABLE','neutral',1);
 return result('on_track','ON TRACK - NOT A MASTERY CERTIFICATION','success',2);
}
