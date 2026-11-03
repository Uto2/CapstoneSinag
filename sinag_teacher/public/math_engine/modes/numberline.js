(function(){'use strict';window.SINAGNumberLine=(root,send)=>SINAGBoard(root,send,{initial:c=>c.response_kind==='point1d'?{value:0}:{intervals:[{low:-1,high:1,low_closed:true,high_closed:true}]},draw(c){
 const d=c.data,box=c.board.getBoundingBox();c.create('axis',[[0,0],[1,0]],{strokeColor:'#776e78',fixed:true});
 if(c.config.response_kind==='point1d'){
  const p=c.point([d.value,0],'P',v=>{d.value=v[0];p.setPosition(JXG.COORDS_BY_USER,[v[0],0]);});c.number('Point value',d.value,n=>d.value=n);c.number('Square root of',2,n=>{if(n<0)throw Error('Negative root');d.value=Math.sqrt(n);});
 }else{
  d.intervals.forEach((r,i)=>{
   const low=r.low??box[0],high=r.high??box[2];c.create('segment',[[low,0],[high,0]],{strokeWidth:5,strokeColor:'#9b536e',firstArrow:r.low===null,lastArrow:r.high===null,fixed:true});
   for(const end of ['low','high']){
    if(r[end]!==null){const p=c.point([r[end],0],end,v=>{const n=v[0];if(end==='low'&&r.high!==null&&n>=r.high||end==='high'&&r.low!==null&&n<=r.low)return;r[end]=n;p.setPosition(JXG.COORDS_BY_USER,[n,0]);});p.setAttribute({fillColor:r[end+'_closed']?'#8e4762':'#fffaf1'});p.on('up',()=>c.redraw());c.number(`Interval ${i+1} ${end}`,r[end],n=>{if(end==='low'&&r.high!==null&&n>=r.high||end==='high'&&r.low!==null&&n<=r.low)throw Error('Endpoint order');r[end]=n;});}
    c.button(`${i+1} ${end}: ${r[end]===null?'infinite':r[end+'_closed']?'closed':'open'}`,()=>{if(r[end]===null){r[end]=end==='low'?Math.min(-1,(r.high??1)-1):Math.max(1,(r.low??-1)+1);}else r[end+'_closed']=!r[end+'_closed'];});
    c.button(`${i+1} ${end} infinity`,()=>{r[end]=null;r[end+'_closed']=false;});
   }
   if(d.intervals.length>1)c.button(`Remove interval ${i+1}`,()=>d.intervals.splice(i,1));
  });
  if(d.intervals.length<8)c.button('Add interval',()=>d.intervals.push({low:2,high:4,low_closed:false,high_closed:false}));
 }
}});})();
