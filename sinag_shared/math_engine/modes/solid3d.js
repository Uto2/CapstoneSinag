(function(){'use strict';window.SINAGSolid3D=(root,send)=>SINAGBoard(root,send,{initial:SINAGWave6.initial,draw(c){
 const data=c.data,scene=c.config.solid,shape=scene.solid,d=c.config.response_kind==='dimension'?data.dimensions:scene.dimensions;
 const yaw=(c.toolState.yaw??30)*Math.PI/180,pitch=(c.toolState.pitch??20)*Math.PI/180,scale=3/Math.max(d.radius||0,(d.width||0)/2,(d.depth||0)/2,(d.height||0)/2,.01);
 const project=([x,y,z])=>{const a=x*Math.cos(yaw)-z*Math.sin(yaw),b=x*Math.sin(yaw)+z*Math.cos(yaw);return [a*scale,(y*Math.cos(pitch)-b*Math.sin(pitch))*scale];};
 const segment=(a,b)=>c.create('segment',[a,b],{fixed:true});
 const curve=points=>c.create('curve',[points.map(p=>p[0]),points.map(p=>p[1])],{strokeWidth:2});
 const ring=(radius,y,axis=0)=>Array.from({length:65},(_,i)=>{const a=i*2*Math.PI/64;return project(axis===1?[radius*Math.cos(a),radius*Math.sin(a),0]:axis===2?[0,radius*Math.cos(a),radius*Math.sin(a)]:[radius*Math.cos(a),y,radius*Math.sin(a)]);});
 const poly=points=>c.create('polygon',points,{vertices:{visible:false,fixed:true},borders:{strokeColor:'#76506d'},fillColor:'#eec677',fillOpacity:.18});
 c.text([-5,5.3],shape.replaceAll('_',' ')+' • '+(c.toolState.net?'net study':'rotatable orthographic projection'));
 if(!c.toolState.net){
  if(shape==='sphere'){curve(ring(d.radius,0));curve(ring(d.radius,0,1));curve(ring(d.radius,0,2));}
  else if(['cone','cylinder'].includes(shape)){curve(ring(d.radius,-d.height/2));if(shape==='cylinder')curve(ring(d.radius,d.height/2));for(let i=0;i<8;i++){const a=i*Math.PI/4,p=[d.radius*Math.cos(a),-d.height/2,d.radius*Math.sin(a)];segment(project(p),project(shape==='cone'?[0,d.height/2,0]:[p[0],d.height/2,p[2]]));}}
  else {const w=d.width/2,z=(d.depth||d.width)/2,h=d.height/2,base=[[-w,-h,-z],[w,-h,-z],[w,-h,z],[-w,-h,z]],top=[0,h,0];for(let i=0;i<4;i++){segment(project(base[i]),project(base[(i+1)%4]));segment(project(base[i]),project(top));}}
  const handle=c.point([4.5,0],'Rotate',p=>{c.toolState.yaw=Math.atan2(p[1],p[0])*180/Math.PI;c.redraw(false);},false,false);c.text([3.1,-.7],'Rotate handle');handle.setAttribute({fillColor:'#d3a446'});
  c.number('Rotation degrees',c.toolState.yaw??30,n=>{c.toolState.yaw=n;},false);c.number('Tilt degrees',c.toolState.pitch??20,n=>{c.toolState.pitch=n;},false);
 }else if(shape==='sphere'){
  c.create('circle',[[0,0],3]);c.text([-4,1],'A sphere has no exact planar net.');c.text([-4,0],'Flat gores approximate its curved surface.');
 }else if(shape==='cylinder'){
  const k=6/Math.max(2*Math.PI*d.radius,d.height+4*d.radius),w=2*Math.PI*d.radius*k,h=d.height*k,r=d.radius*k;
  poly([[-w/2,-h/2],[w/2,-h/2],[w/2,h/2],[-w/2,h/2]]);c.create('circle',[[0,h/2+r],r]);c.create('circle',[[0,-h/2-r],r]);c.text([-4,4.4],`Rectangle width 2πr; height ${d.height}; two radius-${d.radius} circles`);
 }else if(shape==='cone'){
  const slant=Math.hypot(d.radius,d.height),theta=2*Math.PI*d.radius/slant,k=3/slant,points=[[0,0],...Array.from({length:65},(_,i)=>[slant*k*Math.cos(i*theta/64),slant*k*Math.sin(i*theta/64)])];poly(points);c.create('circle',[[-2,-2],d.radius*k]);c.text([-5,4.4],`Sector radius √(r²+h²); angle ${(theta*180/Math.PI).toFixed(2)}°`);
 }else {
  const w=d.width,z=d.depth||d.width,sy=Math.hypot(d.height,z/2),sx=Math.hypot(d.height,w/2),k=7/Math.max(w+2*sx,z+2*sy),a=w*k/2,b=z*k/2;
  poly([[-a,-b],[a,-b],[a,b],[-a,b]]);poly([[-a,b],[a,b],[0,b+sy*k]]);poly([[-a,-b],[a,-b],[0,-b-sy*k]]);poly([[a,-b],[a,b],[a+sx*k,0]]);poly([[-a,-b],[-a,b],[-a-sx*k,0]]);c.text([-5,4.8],'Base rectangle and four triangular faces');
 }
 c.button(c.toolState.net?'Fold to solid':'Unfold net',()=>{c.toolState.net=!c.toolState.net;},false);
 if(c.config.response_kind==='dimension')for(const [key,v] of Object.entries(d))c.number(`Dimension ${key}`,v,n=>{if(n<=0)throw Error();d[key]=n;});
 else for(const net of SINAGWave6.nets)c.button(`Choose ${net.replaceAll('_',' ')}`,()=>{data.net=net;});
 for(const [key,v] of Object.entries(d))c.text([-5,-4.2-Object.keys(d).indexOf(key)*.4],`${key}: ${v} units`);
}});})();
