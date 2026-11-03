/* Presentation and answer contracts shared with the isolated renderer. No answer keys. */
(function(root,factory){if(typeof module==='object')module.exports=factory();else root.SINAGWave6=factory();})(typeof globalThis!=='undefined'?globalThis:this,function(){
'use strict';
const kinds={cartesian:['point','line','parabola','circle','region','transform','intersection'],geometry:['angle','polygon','construction','congruence'],chart:['value_read','chart_complete'],stem_leaf:['table_cells'],number_line:['point1d','interval']};
Object.assign(kinds,{circle:['arc','angle','sector'],trig:['trig_ratio','angle'],tree:['tree_outcomes'],venn:['venn_regions'],solid3d:['dimension','net_match'],outcome_grid:['table_cells']});
const tools={cartesian:['point','line','circle','shade_region','toggle_boundary','transform_handle','drag_vertex'],geometry:['point','line','segment','ray','polygon','protractor','compass','drag_vertex'],chart:[],stem_leaf:[],number_line:['point','drag_vertex','toggle_boundary']};
Object.assign(tools,{circle:['drag_vertex','chord','secant','tangent'],trig:['drag_vertex','special_triangle'],tree:['add_branch','label'],venn:['shade_region'],solid3d:['rotate','unfold'],outcome_grid:[]});
const obj=x=>x!==null&&typeof x==='object'&&!Array.isArray(x);
const keys=(x,allowed,required=allowed)=>obj(x)&&Object.keys(x).every(k=>allowed.includes(k))&&required.every(k=>Object.hasOwn(x,k));
const num=x=>typeof x==='number'&&Number.isFinite(x)&&Math.abs(x)<=1e6;
const point=x=>Array.isArray(x)&&x.length===2&&x.every(num);
const list=(x,check,min=1,max=40)=>Array.isArray(x)&&x.length>=min&&x.length<=max&&x.every(check);
const line=x=>keys(x,['points'])&&list(x.points,point,2,2)&&Math.hypot(x.points[0][0]-x.points[1][0],x.points[0][1]-x.points[1][1])>1e-9||keys(x,['slope','intercept'])&&num(x.slope)&&num(x.intercept);
const id=x=>typeof x==='string'&&/^[a-z][a-z0-9_]{0,23}$/.test(x);
const constructionTools=['bisector','perpendicular_bisector','parallel','perpendicular'];
const criteria=['SSS','SAS','ASA','AAS','HL','AA','CPCTC'];
function answer(kind,x){switch(kind){
case 'point':case 'intersection':return keys(x,['point'])&&point(x.point);
case 'line':return line(x);
case 'parabola':return keys(x,['coefficients'])&&list(x.coefficients,num,3,3)&&Math.abs(x.coefficients[0])>1e-9||keys(x,['vertex','point'])&&point(x.vertex)&&point(x.point)&&Math.abs(x.point[0]-x.vertex[0])>1e-9&&Math.abs(x.point[1]-x.vertex[1])>1e-9;
case 'circle':return keys(x,['center','radius'])&&point(x.center)&&num(x.radius)&&x.radius>0;
case 'region':return keys(x,['line','side','closed'])&&line(x.line)&&[1,-1].includes(x.side)&&typeof x.closed==='boolean';
case 'transform':return keys(x,['points'])&&list(x.points,point,1,10);
case 'angle':return keys(x,['degrees'])&&num(x.degrees)&&x.degrees>=0&&x.degrees<=360;
case 'polygon':return keys(x,['vertices'])&&list(x.vertices,point,3,10)&&new Set(x.vertices.map(p=>JSON.stringify(p))).size===x.vertices.length;
case 'construction':return keys(x,['tool','line'])&&constructionTools.includes(x.tool)&&line(x.line);
case 'congruence':return keys(x,['criterion','pairs','scale'])&&criteria.includes(x.criterion)&&num(x.scale)&&x.scale>0&&list(x.pairs,p=>list(p,id,2,2),1,10)&&new Set(x.pairs.map(p=>p[0])).size===x.pairs.length&&new Set(x.pairs.map(p=>p[1])).size===x.pairs.length;
case 'value_read':case 'point1d':return keys(x,['value'])&&num(x.value);
case 'chart_complete':return keys(x,['values'])&&list(x.values,num);
case 'table_cells':return keys(x,['rows'])&&list(x.rows,r=>list(r,num,0,40));
case 'interval':return keys(x,['intervals'])&&list(x.intervals,i=>keys(i,['low','high','low_closed','high_closed'])&&(i.low===null||num(i.low))&&(i.high===null||num(i.high))&&typeof i.low_closed==='boolean'&&typeof i.high_closed==='boolean'&&(i.low!==null||!i.low_closed)&&(i.high!==null||!i.high_closed)&&(i.low===null||i.high===null||i.low<i.high||i.low===i.high&&i.low_closed&&i.high_closed),1,8);
default:return specializedAnswer(kind,x);
}}
// Tiny arithmetic parser used only for public function plots: never eval or JSXGraph strings.
function expression(source,x=0){
 if(typeof source!=='string'||source.length>120||!source.trim()||!/^[0-9x+*/^(). \t-]+$/.test(source))throw Error('Unsafe function expression');
 const tokens=source.match(/(?:\d+(?:\.\d*)?|\.\d+)|x|[+*/^()-]/g)||[];let at=0,count=0;
 function atom(depth){if(++count>64||depth>16)throw Error('Expression limit');let t=tokens[at++];if(t==='+'||t==='-')return (t==='-'?-1:1)*power(depth+1);if(t==='x')return x;if(t==='('){const v=sum(depth+1);if(tokens[at++]!==')')throw Error('Parenthesis');return v;}if(t===undefined||!/^\d|^\./.test(t))throw Error('Number');return Number(t);}
 function power(d){let v=atom(d);if(tokens[at]==='^'){at++;const n=atom(d+1);if(!Number.isInteger(n)||n< -8||n>8)throw Error('Power limit');v=Math.pow(v,n);}return v;}
 function product(d){let v=power(d);while(['*','/'].includes(tokens[at])){const op=tokens[at++],r=power(d+1);v=op==='*'?v*r:v/r;}return v;}
 function sum(d){let v=product(d);while(['+','-'].includes(tokens[at])){const op=tokens[at++],r=product(d+1);v=op==='+'?v+r:v-r;}return v;}
 const v=sum(0);if(at!==tokens.length||!Number.isFinite(v)||Math.abs(v)>1e12)throw Error('Undefined function');return v;
}
function widget(c){
 if(!keys(c,['schema_version','mode','response_kind','board','givens','student_tools','readonly','accessibility','initial','chart','table','circle_scene','trig_scene','tree','venn','solid','outcome_grid'],['schema_version','mode','response_kind','accessibility'])||c.schema_version!==1||!Object.hasOwn(kinds,c.mode)||!kinds[c.mode].includes(c.response_kind))return false;
 const a=c.accessibility;if(!keys(a,['alt_text','numeric_fallback'])||typeof a.alt_text!=='string'||!a.alt_text.trim()||a.alt_text.length>400||a.numeric_fallback!==true)return false;
 if('readonly'in c&&typeof c.readonly!=='boolean'||'initial'in c&&!answer(c.response_kind,c.initial))return false;
 if('student_tools'in c&&(!list(c.student_tools,t=>tools[c.mode].includes(t),0,16)||new Set(c.student_tools).size!==c.student_tools.length))return false;
 if('board'in c){const b=c.board;if(!keys(b,['bbox','grid','axis','snap_to_grid','snap_size'],[])||'bbox'in b&&(!list(b.bbox,num,4,4)||b.bbox[0]>=b.bbox[2]||b.bbox[1]<=b.bbox[3])||['grid','axis','snap_to_grid'].some(k=>k in b&&typeof b[k]!=='boolean')||'snap_size'in b&&(!num(b.snap_size)||b.snap_size<=0))return false;}
 const ids=new Map();if('givens'in c){if(!list(c.givens,e=>obj(e),0,40))return false;for(const e of c.givens){if(!keys(e,['type','id','coords','refs','expr','label','fixed'],['type','id'])||!['point','line','segment','ray','circle','polygon','angle','arc','function_graph','label'].includes(e.type)||!id(e.id)||ids.has(e.id)||'label'in e&&(typeof e.label!=='string'||e.label.length>40)||'fixed'in e&&typeof e.fixed!=='boolean')return false;
 if(['point','label'].includes(e.type)){if(!point(e.coords)||e.refs||e.expr)return false;}
 else if(e.type==='function_graph'){try{expression(e.expr,0.731);}catch{return false;}if(e.coords||e.refs)return false;}
 else {const n={line:2,segment:2,ray:2,circle:2,angle:3,arc:3}[e.type];if(!list(e.refs,r=>ids.get(r)==='point',n||3,n||10)||e.coords||e.expr)return false;}
 ids.set(e.id,e.type);}}
 if(c.mode==='chart'){const d=c.chart;if(!keys(d,['type','labels','values','editable','box'],['type','labels','values'])||!['bar','line','pie','box','histogram','ogive'].includes(d.type)||!list(d.labels,s=>typeof s==='string'&&s.length<=40)||!list(d.values,num)||d.labels.length!==d.values.length||'editable'in d&&typeof d.editable!=='boolean'||['pie','histogram'].includes(d.type)&&d.values.some(v=>v<0))return false;if(['histogram','ogive'].includes(d.type)&&d.values.some((v,i)=>i>0&&v<d.values[i-1]))return false;if(d.type==='pie'&&!d.values.some(v=>v>0))return false;if(d.type==='box'&&(!list(d.box,num,5,5)||d.box.some((v,i)=>i>0&&v<d.box[i-1])))return false;}else if('chart'in c)return false;
 if(c.mode==='stem_leaf'){const d=c.table;if(!keys(d,['stems','leaves','key'])||!list(d.stems,num)||new Set(d.stems).size!==d.stems.length||!list(d.leaves,r=>list(r,n=>Number.isInteger(n)&&n>=0&&n<=9,0,40))||d.stems.length!==d.leaves.length||typeof d.key!=='string'||d.key.length>100)return false;}else if('table'in c)return false;
 return specializedConfig(c)&&(!c.initial||matchesConfig(c,c.initial));
}
function initial(c){if(c.initial)return JSON.parse(JSON.stringify(c.initial));const specialized=specializedInitial(c);if(specialized)return specialized;const defaults={point:{point:[0,0]},intersection:{point:[0,0]},line:{points:[[-2,-1],[2,1]]},parabola:{vertex:[0,0],point:[2,2]},circle:{center:[0,0],radius:2},region:{line:{points:[[-2,0],[2,0]]},side:1,closed:true},transform:{points:[[-1,-1],[1,-1],[0,1]]},angle:{degrees:60},polygon:{vertices:Array.from({length:5},(_,i)=>[3*Math.cos(i*2*Math.PI/5),3*Math.sin(i*2*Math.PI/5)])},construction:{tool:'perpendicular_bisector',line:{points:[[0,-3],[0,3]]}},congruence:{criterion:'SSS',pairs:[['a','d'],['b','e'],['c','f']],scale:1},value_read:{value:0},point1d:{value:0},chart_complete:{values:(c.chart?.values||[]).map(()=>0)},table_cells:{rows:(c.table?.leaves||[]).map(r=>r.map(()=>0))},interval:{intervals:[{low:-1,high:1,low_closed:true,high_closed:true}]}};return defaults[c.response_kind];}
// Specialized presentation and answer formats; no DOM, network, or private keys.
const solids={cylinder:['radius','height'],square_pyramid:['width','height'],rectangular_pyramid:['width','depth','height'],cone:['radius','height'],sphere:['radius']};
const nets=['cylinder_rect_circles','square_pyramid_cross','rectangular_pyramid_cross','cone_sector_circle','no_planar_net'];
const label=x=>typeof x==='string'&&x.length>0&&x.length<=40;
const positive=x=>num(x)&&x>0;
const degrees=x=>num(x)&&x>=0&&x<=360;
const probability=x=>num(x)&&x>=0&&x<=1;
function branches(rows){
 if(!list(rows,b=>keys(b,['id','parent','label','probability'])&&id(b.id)&&(b.parent===null||id(b.parent))&&label(b.label)&&probability(b.probability),1,39))return false;
 const depths=new Map();for(const b of rows){if(depths.has(b.id)||b.parent!==null&&!depths.has(b.parent))return false;const d=b.parent===null?1:depths.get(b.parent)+1;if(d>4)return false;depths.set(b.id,d);}return true;
}
function specializedAnswer(kind,x){switch(kind){
 case 'arc':return keys(x,['start_degrees','sweep_degrees','radius','length'])&&degrees(x.start_degrees)&&degrees(x.sweep_degrees)&&positive(x.radius)&&num(x.length)&&x.length>=0;
 case 'sector':return keys(x,['radius','sweep_degrees','area'])&&positive(x.radius)&&degrees(x.sweep_degrees)&&num(x.area)&&x.area>=0;
 case 'trig_ratio':return keys(x,['ratio','opposite','adjacent','value'])&&['sin','cos','tan'].includes(x.ratio)&&positive(x.opposite)&&positive(x.adjacent)&&num(x.value);
 case 'tree_outcomes':{
  if(!keys(x,['branches','outcomes'])||!branches(x.branches)||!list(x.outcomes,o=>keys(o,['path','probability'])&&list(o.path,id,1,4)&&probability(o.probability),0,39))return false;
  const by=new Map(x.branches.map(b=>[b.id,b])),seen=new Set();return x.outcomes.every(o=>{const path=o.path.join('/');if(seen.has(path))return false;seen.add(path);return o.path.every((v,i)=>by.has(v)&&by.get(v).parent===(i?o.path[i-1]:null))&&!x.branches.some(b=>b.parent===o.path.at(-1));});}
 case 'venn_regions':return keys(x,['set_count','regions'])&&[2,3].includes(x.set_count)&&list(x.regions,n=>Number.isInteger(n)&&n>=0&&n<2**x.set_count,0,8)&&new Set(x.regions).size===x.regions.length;
 case 'dimension':return keys(x,['solid','dimensions'])&&Object.hasOwn(solids,x.solid)&&keys(x.dimensions,solids[x.solid])&&Object.values(x.dimensions).every(positive);
 case 'net_match':return keys(x,['solid','net'])&&Object.hasOwn(solids,x.solid)&&nets.includes(x.net);
 default:return false;
}}
function specializedConfig(c){
 const fields={circle:'circle_scene',trig:'trig_scene',tree:'tree',venn:'venn',solid3d:'solid',outcome_grid:'outcome_grid'};
 if(Object.entries(fields).some(([mode,field])=>field in c&&c.mode!==mode))return false;
 const d=c[fields[c.mode]];
 switch(c.mode){
 case 'circle':return keys(d,['radius','start_degrees','sweep_degrees','angle_type'])&&positive(d.radius)&&d.radius<=100&&degrees(d.start_degrees)&&degrees(d.sweep_degrees)&&['central','inscribed'].includes(d.angle_type);
 case 'trig':return keys(d,['opposite','adjacent','scene'])&&positive(d.opposite)&&positive(d.adjacent)&&d.opposite<=100&&d.adjacent<=100&&['triangle','elevation','depression'].includes(d.scene);
 case 'tree':return keys(d,['branches'])&&branches(d.branches);
 case 'venn':return keys(d,['sets','operation'])&&list(d.sets,label,2,3)&&new Set(d.sets).size===d.sets.length&&['union','intersection','complement','difference','conditional','exclusive','custom'].includes(d.operation);
 case 'solid3d':return specializedAnswer('dimension',d)&&Object.values(d.dimensions).every(v=>v<=100);
 case 'outcome_grid':return keys(d,['experiment','row_labels','column_labels','selection'])&&['coins','dice','spinner','compound'].includes(d.experiment)&&list(d.row_labels,label,1,6)&&list(d.column_labels,label,1,6)&&['event','frequency'].includes(d.selection);
 default:return true;
 }
}
function matchesConfig(c,x){
 if(!answer(c.response_kind,x))return false;
 if(c.response_kind==='angle'&&c.mode==='trig')return x.degrees>0&&x.degrees<90;
 if(c.response_kind==='angle'&&c.mode==='circle'&&c.circle_scene.angle_type==='inscribed')return x.degrees<=180;
 if(c.mode==='venn')return x.set_count===c.venn.sets.length;
 if(c.mode==='solid3d')return x.solid===c.solid.solid;
 if(c.mode==='outcome_grid')return x.rows.length===c.outcome_grid.row_labels.length&&x.rows.every(r=>r.length===c.outcome_grid.column_labels.length&&r.every(n=>Number.isInteger(n)&&n>=0&&(c.outcome_grid.selection==='frequency'||n<=1)));
 return true;
}
function specializedInitial(c){
 const d=c[c.mode==='circle'?'circle_scene':c.mode==='trig'?'trig_scene':c.mode==='solid3d'?'solid':c.mode];
 switch(c.response_kind){
 case 'arc':return {start_degrees:d.start_degrees,sweep_degrees:d.sweep_degrees,radius:d.radius,length:0};
 case 'sector':return {radius:d.radius,sweep_degrees:d.sweep_degrees,area:0};
 case 'trig_ratio':return {ratio:'sin',opposite:d.opposite,adjacent:d.adjacent,value:0};
 case 'tree_outcomes':return {branches:JSON.parse(JSON.stringify(d.branches)),outcomes:[]};
 case 'venn_regions':return {set_count:d.sets.length,regions:[]};
 case 'dimension':return JSON.parse(JSON.stringify(d));
 case 'net_match':return {solid:d.solid,net:nets[0]};
 case 'table_cells':if(c.mode==='outcome_grid')return {rows:d.row_labels.map(()=>d.column_labels.map(()=>0))};
 }
 return undefined;
}

return {matchesConfig,solids,nets,kinds,tools,answer,widget,expression,point,line,num,keys,constructionTools,criteria,initial};
});
