import {gradeExpression} from './expression';
const contract = require('../../../../../sinag_shared/visual/wave6.cjs');
type Point = [number,number];
export type VisualSpec = {kind:string;expected:any;tolerance?:number;variables?:string[]};
function line(a:any):number[]{
 const [p,q]:Point[]=a.points||[[0,a.intercept],[1,a.slope+a.intercept]];
 let A=p[1]-q[1],B=q[0]-p[0],C=p[0]*q[1]-q[0]*p[1];const n=Math.hypot(A,B);if(n<1e-9)throw Error('Degenerate line');A/=n;B/=n;C/=n;
 if(Math.abs(A)>1e-12?A<0:B<0){A=-A;B=-B;C=-C;}return [A,B,C];
}
function parabola(a:any):number[]{if(a.coefficients)return a.coefficients;const [h,k]=a.vertex,[x,y]=a.point,v=(y-k)/((x-h)**2);return [v,-2*v*h,v*h*h+k];}
function polygon(v:Point[]){let area=0;for(let i=0;i<v.length;i++){const a=v[i],b=v[(i+1)%v.length];area+=a[0]*b[1]-b[0]*a[1];}if(Math.abs(area)<1e-9)throw Error('Degenerate polygon');
 const cross=(a:Point,b:Point,c:Point)=>(b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0]);
 for(let i=0;i<v.length;i++)for(let j=i+2;j<v.length;j++){if(i===0&&j===v.length-1)continue;const a=v[i],b=v[(i+1)%v.length],c=v[j],d=v[(j+1)%v.length];if(cross(a,b,c)*cross(a,b,d)<=0&&cross(c,d,a)*cross(c,d,b)<=0&&Math.max(Math.min(a[0],b[0]),Math.min(c[0],d[0]))<=Math.min(Math.max(a[0],b[0]),Math.max(c[0],d[0]))&&Math.max(Math.min(a[1],b[1]),Math.min(c[1],d[1]))<=Math.min(Math.max(a[1],b[1]),Math.max(c[1],d[1])))throw Error('Self-intersecting polygon');}
}
function intervals(a:any){const rows=a.intervals.map((r:any)=>({...r})).sort((a:any,b:any)=>(a.low??-Infinity)-(b.low??-Infinity));const out:any[]=[];
 for(const r of rows){const last=out.at(-1);if(last&&(last.high===null||r.low===null||r.low<last.high||r.low===last.high&&(r.low_closed||last.high_closed))){if(last.high!==null&&(r.high===null||r.high>last.high)){last.high=r.high;last.high_closed=r.high_closed;}else if(r.high===last.high)last.high_closed=last.high_closed||r.high_closed;}else out.push(r);}return out;}
export function parseVisualAnswer(answer:unknown,kind:string):any{let data:any=answer;if(typeof data==='string'){if(data.length>8192)throw Error('Visual answer too long');try{data=JSON.parse(data);}catch{throw Error('Use the labeled numeric controls or valid answer JSON');}}if(!contract.answer(kind,data))throw Error('Invalid visual answer');if(JSON.stringify(data).length>8192)throw Error('Visual answer too long');if(kind==='polygon')polygon(data.vertices);return data;}
export function gradeVisual(answer:any,spec:VisualSpec):boolean{
 if(spec?.kind==='expression')return gradeExpression(answer,spec as any);
 if(!spec||typeof spec!=='object'||Object.keys(spec).some(k=>!['kind','expected','tolerance'].includes(k)))throw Error('Invalid visual answer specification');
 const tol=spec.tolerance??(spec.kind==='angle'?1:0.01);if(typeof tol!=='number'||!Number.isFinite(tol)||tol<0||tol>(spec.kind==='angle'?5:0.1))throw Error('Invalid tolerance');
 const a=parseVisualAnswer(answer,spec.kind),b=parseVisualAnswer(spec.expected,spec.kind);
 const near=(x:number,y:number)=>Math.abs(x-y)<=tol+1e-12;
 const vector=(x:number[],y:number[])=>x.length===y.length&&x.every((v,i)=>near(v,y[i]));
 const points=(x:Point[],y:Point[])=>x.length===y.length&&x.every((p,i)=>vector(p,y[i]));
 switch(spec.kind){
 case 'arc':return near(Math.min(Math.abs(a.start_degrees-b.start_degrees),360-Math.abs(a.start_degrees-b.start_degrees)),0)&&near(a.sweep_degrees,b.sweep_degrees)&&near(a.radius,b.radius)&&near(a.length,b.length);
 case 'sector':return near(a.radius,b.radius)&&near(a.sweep_degrees,b.sweep_degrees)&&near(a.area,b.area);
 case 'trig_ratio':return a.ratio===b.ratio&&near(a.opposite/a.adjacent,b.opposite/b.adjacent)&&near(a.value,b.value);
 case 'venn_regions':return a.set_count===b.set_count&&JSON.stringify([...a.regions].sort())===JSON.stringify([...b.regions].sort());
 case 'dimension':return a.solid===b.solid&&Object.keys(b.dimensions).every(k=>near(a.dimensions[k],b.dimensions[k]));
 case 'net_match':return a.solid===b.solid&&a.net===b.net;
 case 'tree_outcomes':return a.branches.length===b.branches.length&&a.branches.every((r:any)=>{const s=b.branches.find((v:any)=>v.id===r.id);return s&&r.parent===s.parent&&r.label===s.label&&near(r.probability,s.probability);})&&a.outcomes.length===b.outcomes.length&&a.outcomes.every((r:any)=>{const s=b.outcomes.find((v:any)=>JSON.stringify(v.path)===JSON.stringify(r.path));return s&&near(r.probability,s.probability);});
 case 'point':case 'intersection':return vector(a.point,b.point);
 case 'line':return vector(line(a),line(b));
 case 'parabola':return vector(parabola(a),parabola(b));
 case 'circle':return vector(a.center,b.center)&&near(a.radius,b.radius);
 case 'region':return vector(line(a.line),line(b.line))&&a.side===b.side&&a.closed===b.closed;
 case 'transform':return points(a.points,b.points);
 case 'angle':return near(a.degrees,b.degrees);
 case 'polygon':return a.vertices.length===b.vertices.length&&[b.vertices,[...b.vertices].reverse()].some(v=>v.some((_:any,i:number)=>points(a.vertices,[...v.slice(i),...v.slice(0,i)])));
 case 'construction':return a.tool===b.tool&&vector(line(a.line),line(b.line));
 case 'congruence':return a.criterion===b.criterion&&near(a.scale,b.scale)&&JSON.stringify([...a.pairs].sort())===JSON.stringify([...b.pairs].sort());
 case 'value_read':case 'point1d':return near(a.value,b.value);
 case 'chart_complete':return vector(a.values,b.values);
 case 'table_cells':return a.rows.length===b.rows.length&&a.rows.every((r:number[],i:number)=>vector(r,b.rows[i]));
 case 'interval':{const x=intervals(a),y=intervals(b);return x.length===y.length&&x.every((r:any,i:number)=>['low','high'].every(k=>r[k]===null||y[i][k]===null?r[k]===y[i][k]:near(r[k],y[i][k]))&&r.low_closed===y[i].low_closed&&r.high_closed===y[i].high_closed);}
 default:throw Error('Unsupported visual kind');
 }
}
