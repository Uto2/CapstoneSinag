import {parse} from 'mathjs';
export type ExpressionSpec={kind:'expression';expected:string;variables?:string[];tolerance?:number};
type F={n:bigint;d:bigint};type Poly={terms:Map<string,F>;approx:boolean};
function f(n:bigint,d=1n):F{if(!d)throw Error('Undefined expression');if(d<0n){n=-n;d=-d;}let a=n<0n?-n:n,b=d;while(b){const t=a%b;a=b;b=t;}const g=a||1n;n/=g;d/=g;if(n.toString().length>90||d.toString().length>90)throw Error('Expression limit');return {n,d};}
function decimal(value:number):F{if(!Number.isFinite(value)||Math.abs(value)>1e12)throw Error('Number limit');const [v,e='0']=String(value).toLowerCase().split('e'),negative=v.startsWith('-'),digits=v.replace('-','').split('.'),power=Number(e)-(digits[1]?.length||0);return power>=0?f(BigInt(digits.join(''))*10n**BigInt(power)*(negative?-1n:1n)):f(BigInt(digits.join(''))*(negative?-1n:1n),10n**BigInt(-power));}
const addF=(a:F,b:F)=>f(a.n*b.d+b.n*a.d,a.d*b.d),mulF=(a:F,b:F)=>f(a.n*b.n,a.d*b.d);
const constant=(value:F,approx=false):Poly=>({terms:new Map(value.n?[['',value]]:[]),approx});
function clean(p:Poly):Poly{for(const [k,v]of p.terms)if(!v.n)p.terms.delete(k);if(p.terms.size>100||[...p.terms.keys()].some(k=>k.length>16))throw Error('Polynomial limit');if(p.approx&&[...p.terms.keys()].some(Boolean))throw Error('Use exact coefficients for symbolic expressions');return p;}
function add(a:Poly,b:Poly,sign=1n):Poly{const out={terms:new Map(a.terms),approx:a.approx||b.approx};for(const [k,v]of b.terms)out.terms.set(k,addF(out.terms.get(k)||f(0n),f(v.n*sign,v.d)));return clean(out);}
function mul(a:Poly,b:Poly):Poly{const out:Poly={terms:new Map(),approx:a.approx||b.approx};for(const [ka,va]of a.terms)for(const [kb,vb]of b.terms){const k=(ka+kb).split('').sort().join('');out.terms.set(k,addF(out.terms.get(k)||f(0n),mulF(va,vb)));}return clean(out);}
function scalar(p:Poly):F{if([...p.terms.keys()].some(Boolean))throw Error('Symbolic denominator or function unsupported');return p.terms.get('')||f(0n);}
function expression(text:string,variables:string[]){
 if(typeof text!=='string'||!text.trim()||text.length>128)throw Error('Provide 1–128 characters');
 const normalized=text.normalize('NFKC').replace(/−/g,'-').replace(/×|\bxx\b|(?<=[0-9)])xx(?=[0-9(])/g,'*').replace(/÷/g,'/').replace(/≤/g,'<=').replace(/≥/g,'>=');
 if(normalized.includes('**'))throw Error('Use ^ for powers');
 if(!/^[0-9a-z+*/^().<>=\s-]+$/.test(normalized))throw Error('Unsupported expression');
 const input=normalized.replace(/(?<![<>=])=(?!=)/g,'==').replace(/(\d|\))\s*([xyz(])/g,'$1*$2').replace(/(\d|\))\s*(?=pi\b)/g,'$1*').replace(/([xyz])\s*(?=[xyz(])/g,'$1*').replace(/(\d|\)|[xyz])\s*(?=(sin|cos|tan|sqrt|abs)\()/g,'$1*');let count=0;
 function visit(node:any,depth=0):Poly{
  if(++count>64||depth>16)throw Error('Expression limit');
  if(node.isParenthesisNode)return visit(node.content,depth+1);
  if(node.isConstantNode&&typeof node.value==='number')return constant(decimal(node.value));
  if(node.isSymbolNode){if(node.name==='pi')return constant(decimal(Math.PI),true);if(!variables.includes(node.name))throw Error('Unknown variable');return {terms:new Map([[node.name,f(1n)]]),approx:false};}
  if(node.isFunctionNode){if(!['sqrt','sin','cos','tan','abs'].includes(node.name)||node.args.length!==1)throw Error('Unsupported function');const arg=scalar(visit(node.args[0],depth+1)),x=Number(arg.n)/Number(arg.d);if(node.name==='sqrt'&&x<0)throw Error('Undefined square root');if(node.name==='tan'&&Math.abs(Math.cos(x))<1e-10)throw Error('Undefined tangent');const result=(Math as any)[node.name](x);return constant(decimal(result),true);}
  if(!node.isOperatorNode||!['+','-','*','/','^'].includes(node.op))throw Error('Unsupported operation');
  const a=visit(node.args[0],depth+1);if(node.args.length===1)return node.op==='-'?mul(a,constant(f(-1n))):a;
  const b=visit(node.args[1],depth+1);
  if(node.op==='+')return add(a,b);if(node.op==='-')return add(a,b,-1n);if(node.op==='*')return mul(a,b);
  if(node.op==='/'){const d=scalar(b);return mul(a,constant(f(d.d,d.n),b.approx));}
  const power=scalar(b);if(power.d!==1n||power.n< -8n||power.n>8n)throw Error('Use an integer exponent between -8 and 8');
  let result=constant(f(1n));for(let i=0;i<Math.abs(Number(power.n));i++)result=mul(result,a);
  if(power.n<0n){const d=scalar(result);return constant(f(d.d,d.n),result.approx);}return result;
 }
 const tree:any=parse(input);let op='expression',poly:Poly;
 if(tree.isOperatorNode&&['==','<','<=','>','>='].includes(tree.op)){op=tree.op;poly=add(visit(tree.args[0]),visit(tree.args[1]),-1n);const key=[...poly.terms.keys()].sort().reverse()[0];if(key!==undefined){const lead=poly.terms.get(key)!;poly=mul(poly,constant(f(lead.d,lead.n)));if(lead.n<0n&&op!=='==')op=({'<':'>','<=':'>=','>':'<','>=':'<='} as any)[op];}}
 else poly=visit(tree);
 return {op,poly};
}
export function gradeExpression(answer:string,spec:ExpressionSpec):boolean{
 if(spec?.kind!=='expression'||typeof spec.expected!=='string')throw Error('Invalid expression answer specification');
 const variables=spec.variables===undefined?['x','y','z']:spec.variables;if(!Array.isArray(variables)||variables.length>3||variables.some(v=>!['x','y','z'].includes(v)))throw Error('Invalid variables');
 const tol=spec.tolerance===undefined?1e-8:spec.tolerance;if(!Number.isFinite(tol)||tol<0||tol>1e-6)throw Error('Invalid tolerance');
 const a=expression(answer,variables),b=expression(spec.expected,variables);if(a.op!==b.op)return false;
 const diff=add(a.poly,b.poly,-1n);if(!diff.terms.size)return true;
 if([...diff.terms.keys()].some(Boolean))return false;
 if(!(a.poly.approx||b.poly.approx))return false;
 const d=scalar(diff),av=scalar(a.poly),bv=scalar(b.poly);
 return Math.abs(Number(d.n)/Number(d.d))<=tol*Math.max(1,Math.abs(Number(av.n)/Number(av.d)),Math.abs(Number(bv.n)/Number(bv.d)));
}
