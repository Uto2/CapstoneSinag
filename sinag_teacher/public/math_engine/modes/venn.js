(function(){'use strict';window.SINAGVenn=(root,send)=>SINAGBoard(root,send,{initial:SINAGWave6.initial,draw(c){
 const d=c.data,n=d.set_count,centers=n===2?[[-1.3,0],[1.3,0]]:[[-1.2,1],[1.2,1],[0,-1.1]],r=2.35,ns='http://www.w3.org/2000/svg';
 centers.forEach((p,i)=>{c.create('circle',[p,r],{strokeColor:'#76506d'});c.text([p[0]-.3,p[1]+r+.35],c.config.venn.sets[i]);});c.text([-5,5.3],`${c.config.venn.operation} • tap a region`);
 const svg=document.createElementNS(ns,'svg');svg.setAttribute('viewBox','-6 -6 12 12');Object.assign(svg.style,{position:'absolute',inset:'0',width:'100%',height:'100%'});svg.setAttribute('aria-hidden','true');const defs=document.createElementNS(ns,'defs');svg.append(defs);
 const make=(tag,attrs,parent)=>{const e=document.createElementNS(ns,tag);Object.entries(attrs).forEach(([k,v])=>e.setAttribute(k,String(v)));parent.append(e);return e;};
 centers.forEach((p,i)=>{const clip=make('clipPath',{id:c.board.id+'set'+i},defs);make('circle',{cx:p[0],cy:-p[1],r},clip);});
 const name=mask=>mask===0?'Outside all sets':centers.map((_,i)=>(mask&(1<<i)?'in ':'not in ')+c.config.venn.sets[i]).join(', ');
 const toggle=mask=>{if(c.readOnly)return;d.regions=d.regions.includes(mask)?d.regions.filter(v=>v!==mask):[...d.regions,mask];c.redraw();};
 for(let mask=0;mask<2**n;mask++){
  const id=c.board.id+'mask'+mask,m=make('mask',{id,maskUnits:'userSpaceOnUse',x:-6,y:-6,width:12,height:12},defs);make('rect',{x:-6,y:-6,width:12,height:12,fill:'white'},m);centers.forEach((p,i)=>{if(!(mask&(1<<i)))make('circle',{cx:p[0],cy:-p[1],r,fill:'black'},m);});
  let g=make('g',{},svg);centers.forEach((_,i)=>{if(mask&(1<<i))g=make('g',{'clip-path':`url(#${c.board.id}set${i})`},g);});
  const rect=make('rect',{x:-6,y:-6,width:12,height:12,mask:`url(#${id})`,fill:d.regions.includes(mask)?'#d3a446':'transparent','fill-opacity':.35},g);rect.style.pointerEvents='none';
  c.button(`${d.regions.includes(mask)?'Clear':'Shade'} ${name(mask)}`,()=>toggle(mask));
 }
 // Masked SVG rectangles do not restrict hit testing; derive the exact region geometrically.
 svg.onclick=e=>{if(c.readOnly)return;const p=svg.createSVGPoint();p.x=e.clientX;p.y=e.clientY;const q=p.matrixTransform(svg.getScreenCTM().inverse());let mask=0;centers.forEach((p,i)=>{if(Math.hypot(q.x-p[0],q.y+p[1])<=r)mask|=1<<i;});toggle(mask);};
 c.board.containerObj.style.position='relative';c.board.containerObj.append(svg);
}});})();
