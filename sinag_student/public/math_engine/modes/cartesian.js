(function(){'use strict';
const defaults={point:{point:[0,0]},intersection:{point:[0,0]},line:{points:[[-2,-1],[2,1]]},parabola:{vertex:[0,0],point:[2,2]},circle:{center:[0,0],radius:2},region:{line:{points:[[-2,0],[2,0]]},side:1,closed:true},transform:{points:[[-1,-1],[1,-1],[0,1]]}};
window.SINAGCartesian=(root,send)=>SINAGBoard(root,send,{initial:c=>defaults[c.response_kind],draw(c){
 const d=c.data,k=c.config.response_kind;
 const point=(p,name,set)=>c.point(p,name,set);
 const handles=(points,set)=>points.map((p,i)=>point(p,String(i+1),v=>{points[i]=v;set?.(points);}));
 const two=l=>l.points||[[0,l.intercept],[1,l.slope+l.intercept]];
 if(k==='point'||k==='intersection'){
  point(d.point,'P',p=>d.point=p);
  if(k==='intersection')c.button('Locate line intersection',()=>{const lines=(c.config.givens||[]).filter(e=>e.type==='line');if(lines.length<2)throw Error('Need two lines');const a=c.givens[lines[0].id].stdform,b=c.givens[lines[1].id].stdform,det=a[1]*b[2]-b[1]*a[2];if(Math.abs(det)<1e-9)throw Error('Parallel lines');c.set({point:[(a[2]*b[0]-b[2]*a[0])/det,(b[1]*a[0]-a[1]*b[0])/det]});});
 } else if(k==='line'||k==='region'){
  const l=k==='region'?d.line:d,ps=two(l),p=handles(ps,v=>{if(k==='region')d.line={points:v};else c.set({points:v});});
  const line=c.create('line',p,{dash:k==='region'&&!d.closed?2:0,strokeWidth:2});
  if(k==='region'){
   // Clip the viewport rectangle against the canonical signed half plane.
   let [C,A,B]=line.stdform;if(Math.abs(A)>1e-12?A<0:B<0){A=-A;B=-B;C=-C;}
   const [left,top,right,bottom]=c.board.getBoundingBox();let poly=[[left,bottom],[right,bottom],[right,top],[left,top]],out=[];
   for(let i=0;i<poly.length;i++){const a=poly[i],b=poly[(i+1)%poly.length],fa=d.side*(A*a[0]+B*a[1]+C),fb=d.side*(A*b[0]+B*b[1]+C);if(fa>=0)out.push(a);if((fa>=0)!==(fb>=0)){const t=fa/(fa-fb);out.push([a[0]+t*(b[0]-a[0]),a[1]+t*(b[1]-a[1])]);}}
   if(out.length>=3)c.create('polygon',out,{fillColor:'#e8b454',fillOpacity:.22,vertices:{visible:false,fixed:true},borders:{visible:false},fixed:true});
   p.forEach(o=>o.on('up',()=>c.redraw()));c.button(d.closed?'Boundary: solid':'Boundary: dashed',()=>d.closed=!d.closed);c.button('Shade other side',()=>d.side*=-1);
  }
  const dx=ps[1][0]-ps[0][0],m=Math.abs(dx)>1e-9?(ps[1][1]-ps[0][1])/dx:0,b=ps[0][1]-m*ps[0][0];
  c.number('Slope m',m,v=>{const value={slope:v,intercept:b};if(k==='region')d.line=value;else c.set(value);});c.number('Intercept b',b,v=>{const value={slope:m,intercept:v};if(k==='region')d.line=value;else c.set(value);});
 } else if(k==='parabola'){
  if(d.coefficients){const [a,b,z]=d.coefficients,h=-b/(2*a),v={vertex:[h,z-b*b/(4*a)],point:[h+1,z-b*b/(4*a)+a]};c.set(v);return this.draw(c);}
  const v=point(d.vertex,'V',x=>d.vertex=x),p=point(d.point,'P',x=>d.point=x);
  c.create('functiongraph',[x=>{const a=(p.Y()-v.Y())/((p.X()-v.X())**2);return Math.abs(p.X()-v.X())<1e-9?NaN:a*(x-v.X())**2+v.Y();}]);
 } else if(k==='circle'){
  const center=point(d.center,'C',p=>d.center=p),edge=point([d.center[0]+d.radius,d.center[1]],'R',p=>d.radius=Math.hypot(p[0]-center.X(),p[1]-center.Y()));
  center.on('drag',()=>{d.radius=Math.hypot(edge.X()-center.X(),edge.Y()-center.Y());});c.create('circle',[center,edge],{strokeWidth:2});
 } else if(k==='transform'){
  const ps=handles(d.points);if(ps.length>=3)c.create('polygon',ps,{fillOpacity:.12,borders:{strokeColor:'#8e4762'}});
  const map=fn=>d.points=d.points.map(fn);
  const handle=c.point([0,0],'Translate',null);let previous=[0,0];handle.on('drag',()=>{if(c.readOnly)return;const now=[handle.X(),handle.Y()],dx=now[0]-previous[0],dy=now[1]-previous[1];ps.forEach((p,i)=>{const next=[p.X()+dx,p.Y()+dy];p.setPosition(JXG.COORDS_BY_USER,next);d.points[i]=next;});previous=now;c.emit();});
  const rotation=c.point([3,0],'Rotate',null);let priorAngle=0;rotation.on('drag',()=>{if(c.readOnly)return;const angle=Math.atan2(rotation.Y(),rotation.X()),delta=angle-priorAngle;ps.forEach((p,i)=>{const next=[p.X()*Math.cos(delta)-p.Y()*Math.sin(delta),p.X()*Math.sin(delta)+p.Y()*Math.cos(delta)];p.setPosition(JXG.COORDS_BY_USER,next);d.points[i]=next;});priorAngle=angle;c.emit();});rotation.on('up',()=>c.emit(true));handle.on('up',()=>c.emit(true));
  c.text([()=>rotation.X()+.1,()=>rotation.Y()+.2],'Rotate');c.text([()=>handle.X()+.1,()=>handle.Y()+.2],'Move');
  c.button('Translate +1 x',()=>map(([x,y])=>[x+1,y]));c.button('Reflect x-axis',()=>map(([x,y])=>[x,-y]));c.button('Reflect y-axis',()=>map(([x,y])=>[-x,y]));c.button('Rotate 90°',()=>map(([x,y])=>[-y,x]));
  c.number('Rotate degrees',0,v=>{const r=v*Math.PI/180;map(([x,y])=>[x*Math.cos(r)-y*Math.sin(r),x*Math.sin(r)+y*Math.cos(r)]);});
 }
}});})();
