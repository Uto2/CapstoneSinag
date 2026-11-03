export type Tier = 'easy' | 'medium' | 'hard';
export const tiers: Tier[] = ['easy','medium','hard'];
export type Parameters = Record<Tier, {p_t:number;p_s:number;p_g:number}>;
export const defaultPolicy='adaptive-independent-v3';
export const weightedPolicy='adaptive-hint-weighted-v3';
export function updateBkt(l:number,t:number,s:number,g:number,correct:boolean) {
  if (![l,t,s,g].every(Number.isFinite) || l<0 || l>1 || t<0 || t>=1 || s<=0 || s>=1 || g<=0 || g>=1-s) throw new Error('Invalid BKT parameters');
  const n=l*(correct?1-s:s), posterior=n/(n+(1-l)*(correct?g:1-g));
  return posterior+(1-posterior)*t;
}
export function resolveParameters(parameters:Parameters,tier:Tier,type='text_input',options:string[]=[],policy=defaultPolicy,hints=0,correct=false,diagnostic=false) {
  if (!tiers.includes(tier) || ![defaultPolicy,weightedPolicy].includes(policy) || !Number.isInteger(hints)||hints<0) throw new Error('Invalid adaptive policy');
  const resolved=diagnostic&&hints?'easy':tier, {p_t,p_s,p_g:base}=parameters[resolved];
  if(type==='multiple_choice'&&(options.length<2||options.some(x=>typeof x!=='string'||!x.trim())||new Set(options.map(x=>x.normalize('NFKC').trim().toLowerCase())).size!==options.length))throw new Error('Invalid choices');
  let p_g=type==='multiple_choice'?Math.max(base,Math.min(.5,1/options.length)):base;
  if(hints&&correct&&policy===weightedPolicy&&!diagnostic)p_g=Math.max(p_g,Math.min(base+.15*hints,.6));
  updateBkt(.3,p_t,p_s,p_g,false);
  return {p_t,p_s,p_g,topic_eligible:!hints||policy===weightedPolicy};
}
