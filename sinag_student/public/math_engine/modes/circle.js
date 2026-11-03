(function(){'use strict';window.SINAGCircle=(root,send)=>SINAGBoard(root,send,{initial:SINAGWave6.initial,draw(c){
 const d=c.data,scene=c.config.circle_scene,kind=c.config.response_kind,rad=Math.PI/180;
 const radius=d.radius||scene.radius,start=d.start_degrees??scene.start_degrees,sweep=kind==='angle'?d.degrees*(scene.angle_type==='inscribed'?2:1):d.sweep_degrees;
 const xy=a=>[3*Math.cos(a*rad),3*Math.sin(a*rad)],o=c.point([0,0],'O',null,true),a=c.point(xy(start),'A',null,true);
 const b=c.point(xy(start+sweep),'B',p=>{let v=(Math.atan2(p[1],p[0])/rad-start+360)%360;if(kind==='angle')d.degrees=v/(scene.angle_type==='inscribed'?2:1);else d.sweep_degrees=v;c.redraw();});
 c.create('circle',[o,a]);c.text([.1,-.4],`O • radius ${radius}`);
 c.create('arc',[o,a,b],{strokeColor:'#ca842d',strokeWidth:4});
 if(kind==='sector')c.create('sector',[o,a,b],{fillColor:'#f0c568',fillOpacity:.25,strokeWidth:1});
 if(scene.angle_type==='inscribed'&&kind==='angle'){
  const v=c.point(xy(start+sweep/2+180),'V',null,true);c.create('segment',[v,a]);c.create('segment',[v,b]);c.create('angle',[a,v,b],{withLabel:false,radius:.5});
 }else {c.create('segment',[o,a]);c.create('segment',[o,b]);}
 if(c.toolState.chord)c.create('segment',[a,b],{strokeColor:'#247d89'});
 if(c.toolState.secant)c.create('line',[a,b],{dash:2,strokeColor:'#247d89'});
 if(c.toolState.tangent){const q=xy(start),t=c.point([q[0]-q[1],q[1]+q[0]],'T',null,true);c.create('line',[a,t],{strokeColor:'#247d89'});}
 c.text([-4,4.7],scene.angle_type==='inscribed'?'Inscribed angle / intercepted arc':'Central angle / intercepted arc');
 for(const tool of ['chord','secant','tangent'])if(c.config.student_tools?.includes(tool))c.button(`Show ${tool}`,()=>{c.toolState[tool]=!c.toolState[tool];},false);
 if(kind==='angle')c.number('Angle degrees',d.degrees,n=>{if(n<0||n>(scene.angle_type==='inscribed'?180:360))throw Error();d.degrees=n;});
 else {c.number('Sweep degrees',d.sweep_degrees,n=>{if(n<0||n>360)throw Error();d.sweep_degrees=n;});c.number('Radius',radius,n=>{if(n<=0)throw Error();d.radius=n;});if(kind==='arc'){c.number('Start degrees',d.start_degrees,n=>{if(n<0||n>360)throw Error();d.start_degrees=n;});c.number('Arc length (units)',d.length,n=>{if(n<0)throw Error();d.length=n;});}else c.number('Sector area (square units)',d.area,n=>{if(n<0)throw Error();d.area=n;});}
}});})();
