(function(){'use strict';
const polygon=n=>Array.from({length:n},(_,i)=>[3*Math.cos(i*2*Math.PI/n),3*Math.sin(i*2*Math.PI/n)]);
window.SINAGGeometry=(root,send)=>SINAGBoard(root,send,{initial:c=>({angle:{degrees:60},polygon:{vertices:polygon(5)},construction:{tool:'perpendicular_bisector',line:{points:[[0,-3],[0,3]]}},congruence:{criterion:'SSS',pairs:[['a','d'],['b','e'],['c','f']],scale:1}})[c.response_kind],draw(c){
 const d=c.data,k=c.config.response_kind;let verts=[];
 if(k==='angle'){
  // Only the angle handle moves: vertex/baseline stay aligned with the ruler.
  const v=c.point([0,0],'Vertex',null,true),a=c.point([3,0],'Base',null,true),r=d.degrees*Math.PI/180;
  const b=c.point([3*Math.cos(r),3*Math.sin(r)],'Angle',()=>{
   const theta=Math.atan2(b.Y(),b.X());d.degrees=(theta*180/Math.PI+360)%360;
   b.setPosition(JXG.COORDS_BY_USER,[3*Math.cos(theta),3*Math.sin(theta)]);
  });
  c.create('segment',[v,a],{strokeWidth:2.5});c.create('segment',[v,b],{strokeWidth:2.5});c.create('angle',[a,v,b],{withLabel:false,radius:.8,fillColor:'#eac565',fillOpacity:.25});
  c.number('Angle degrees',d.degrees,n=>{if(n<0||n>360)throw Error('Angle range');d.degrees=n;});
  if((c.config.student_tools||[]).includes('protractor')){
   c.create('curve',[t=>3.7*Math.cos(t),t=>3.7*Math.sin(t),0,Math.PI],{strokeColor:'#aa99a5',strokeWidth:1.5});
   for(let deg=0;deg<=180;deg+=10){const t=deg*Math.PI/180;const inner=deg%30===0?3.4:3.55;c.create('segment',[[inner*Math.cos(t),inner*Math.sin(t)],[3.7*Math.cos(t),3.7*Math.sin(t)]],{strokeColor:'#aa99a5'});if(deg%30===0)c.text([3.95*Math.cos(t)-.18,3.95*Math.sin(t)],String(deg));}
  }
 }else if(k==='polygon'){
  verts=d.vertices.map((p,i)=>c.point(p,String(i+1),v=>d.vertices[i]=v));c.create('polygon',verts,{fillOpacity:.1,borders:{strokeColor:'#865a70'}});
  for(let i=0;i<verts.length;i++){const prev=verts[(i+verts.length-1)%verts.length],v=verts[i],next=verts[(i+1)%verts.length];c.create('angle',[next,v,prev],{withLabel:false,radius:.45,fillOpacity:.12});const extension=c.create('point',[()=>v.X()+(v.X()-prev.X())*.25,()=>v.Y()+(v.Y()-prev.Y())*.25],{visible:false,fixed:true});c.create('segment',[v,extension],{dash:2});c.create('angle',[extension,v,next],{withLabel:false,radius:.7,fillColor:'#dfb34a',fillOpacity:.12});}
  [5,6,8,10].forEach(n=>c.button(`Regular ${n}-gon`,()=>d.vertices=polygon(n)));
  c.button('Irregular polygon',()=>{d.vertices=polygon(d.vertices.length);d.vertices[0][0]*=.65;});
  c.button('Right triangle',()=>d.vertices=[[0,0],[3,0],[0,4]]);
  if(verts.length===3){const a=verts[0],b=verts[1],z=verts[2];c.text([-5,-4.5],()=>{const ab=Math.hypot(a.X()-b.X(),a.Y()-b.Y()),ac=Math.hypot(a.X()-z.X(),a.Y()-z.Y()),bc=Math.hypot(b.X()-z.X(),b.Y()-z.Y());return `a² + b² = ${(ab*ab+ac*ac).toFixed(2)}; c² = ${(bc*bc).toFixed(2)}`;});c.number('Right-triangle leg a',Math.abs(d.vertices[1][0]-d.vertices[0][0]),v=>{if(v<=0)throw Error('Positive leg');d.vertices=[[0,0],[v,0],[0,Math.abs(d.vertices[2][1])||4]];});c.number('Right-triangle leg b',Math.abs(d.vertices[2][1]-d.vertices[0][1]),v=>{if(v<=0)throw Error('Positive leg');d.vertices=[[0,0],[Math.abs(d.vertices[1][0])||3,0],[0,v]];});}
 }else if(k==='construction'){
  const given=(c.config.givens||[]).filter(e=>e.type==='point').map(e=>e.coords);
  const A=given[0]||[-2,0],B=given[1]||[2,0],P=given[2]||[0,2],dx=B[0]-A[0],dy=B[1]-A[1];
  if(given.length<2){c.create('segment',[A,B],{strokeColor:'#aaa'});c.point(A,'A',null,true);c.point(B,'B',null,true);c.point(P,'P',null,true);}
  const ps=d.line.points||[[0,d.line.intercept],[1,d.line.slope+d.line.intercept]];
  const handles=ps.map((p,i)=>c.point(p,String(i),v=>{ps[i]=v;d.line={points:ps};}));c.create('line',handles,{strokeWidth:2});
  function construct(tool){if(Math.hypot(dx,dy)<1e-9)throw Error('Distinct given points');let p,q;
   if(tool==='perpendicular_bisector'){p=[(A[0]+B[0])/2,(A[1]+B[1])/2];q=[p[0]-dy,p[1]+dx];}
   if(tool==='parallel'){p=P;q=[P[0]+dx,P[1]+dy];}
   if(tool==='perpendicular'){p=P;q=[P[0]-dy,P[1]+dx];}
   if(tool==='bisector'){p=B;const u=[A[0]-B[0],A[1]-B[1]],v=[P[0]-B[0],P[1]-B[1]],n=Math.hypot(...u),m=Math.hypot(...v);if(!n||!m)throw Error('Distinct rays');q=[p[0]+u[0]/n+v[0]/m,p[1]+u[1]/n+v[1]/m];}
   c.set({tool,line:{points:[p,q]}});
  }
  SINAGWave6.constructionTools.forEach(t=>c.button(t.replaceAll('_',' '),()=>construct(t)));
  // Compass arcs are a visual construction aid; the submitted object is the line and selected construction.
  const radius=c.toolState.compassRadius||Math.hypot(dx,dy)*.7;c.toolState.compassRadius=radius;c.create('circle',[A,()=>c.toolState.compassRadius],{dash:2,strokeOpacity:.4});c.create('circle',[B,()=>c.toolState.compassRadius],{dash:2,strokeOpacity:.4});const compass=c.point([A[0]+radius,A[1]],'Compass',null);compass.on('drag',()=>{if(!c.readOnly)c.toolState.compassRadius=Math.hypot(compass.X()-A[0],compass.Y()-A[1]);});c.number('Compass radius',radius,v=>{if(v<=0)throw Error('Positive radius');c.toolState.compassRadius=v;});
 }else if(k==='congruence'){
  const left=[[-4,-1],[-2,-1],[-4,1]],right=[[1,-1],[1+2*d.scale,-1],[1,-1+2*d.scale]];
  [left,right].forEach((v,j)=>{c.create('polygon',v,{vertices:{visible:false},fillOpacity:.1});v.forEach((p,i)=>{c.text([p[0],p[1]+.2],String.fromCharCode(97+j*3+i));const q=v[(i+1)%3],x=(p[0]+q[0])/2,y=(p[1]+q[1])/2;if(d.scale===1)for(let t=0;t<=i;t++)c.create('segment',[[x-.08+t*.08,y-.13],[x+.08+t*.08,y+.13]],{strokeWidth:2});});c.create('angle',[v[1],v[0],v[2]],{withLabel:false,radius:.4});});
  SINAGWave6.criteria.forEach(t=>c.button(t,()=>d.criterion=t));c.number('Similarity scale',d.scale,v=>{if(v<=0)throw Error('Positive scale');d.scale=v;});c.text([-5,-4],()=>`Criterion: ${d.criterion}, scale ${d.scale}`);if(d.scale!==1)c.text([-5,-4.5],'Corresponding sides are proportional, not equal.');
 }
 if(k!=='angle'&&(c.config.student_tools||[]).includes('protractor'))c.button(c.toolState.showProtractor?'Hide protractor':'Show protractor',()=>{c.toolState.showProtractor=!c.toolState.showProtractor;},false);
 // Independent movable/rotatable protractor. Its position is a tool, never an answer.
 if(k!=='angle'&&(c.config.student_tools||[]).includes('protractor')&&c.toolState.showProtractor){
  const center=c.point([-2,-3],'Protractor center',null),edge=c.point([1,-3],'Rotate protractor',null);
  const theta=()=>Math.atan2(edge.Y()-center.Y(),edge.X()-center.X());
  c.create('curve',[t=>center.X()+2.5*Math.cos(t+theta()),t=>center.Y()+2.5*Math.sin(t+theta()),0,Math.PI],{strokeOpacity:.5});
  for(let deg=0;deg<=180;deg+=10){const r=deg*Math.PI/180;c.create('segment',[[()=>center.X()+2.3*Math.cos(r+theta()),()=>center.Y()+2.3*Math.sin(r+theta())],[()=>center.X()+2.5*Math.cos(r+theta()),()=>center.Y()+2.5*Math.sin(r+theta())]],{strokeOpacity:.5});if(deg%30===0)c.text([()=>center.X()+2.05*Math.cos(r+theta()),()=>center.Y()+2.05*Math.sin(r+theta())],String(deg));}
 }
}});})();
