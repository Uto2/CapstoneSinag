(function(){'use strict';
 const started=performance.now(),nonce=new URLSearchParams(location.hash.slice(1)).get('nonce')||'';
 const protocol=window.SINAGProtocol,channel=protocol.channel(nonce,'toWeb');
 function send(type,payload){try{const message=channel.send(type,payload),data=JSON.stringify(message);if(window.ReactNativeWebView)window.ReactNativeWebView.postMessage(data);else parent.postMessage(data,'*');}catch{document.getElementById('status').textContent='Unsupported math input.';}}
 let readyTimer,readyTries=0;
 let mode;const factories={math_input:window.SINAGMathInput,cartesian:window.SINAGCartesian,geometry:window.SINAGGeometry,number_line:window.SINAGNumberLine,circle:window.SINAGCircle,trig:window.SINAGTrig,tree:window.SINAGTree,venn:window.SINAGVenn,solid3d:window.SINAGSolid3D};
 window.SINAG={receive(raw){const m=channel.accept(raw);if(!m)return;try{switch(m.type){case 'INIT':clearInterval(readyTimer);if(mode)mode.destroy();document.getElementById('engine').replaceChildren();if(!factories[m.payload.mode]){mode=null;break;}mode=factories[m.payload.mode](document.getElementById('engine'),send);mode.init(m.payload);break;case 'SET_STATE':mode?.state(m.payload);break;case 'REQUEST_ANSWER':mode?.answer();break;case 'SET_READONLY':mode?.readonly(m.payload.readOnly);break;case 'RESET':mode?.reset();break;case 'DESTROY':mode?.destroy();break;}}catch{send('ERROR',{code:'MODE_ERROR',message:'Use the plain answer field while the math engine recovers.'});}}};
 window.addEventListener('message',e=>{if(e.source===parent)window.SINAG.receive(e.data);});
 document.addEventListener('click',e=>{if(e.target.closest&&e.target.closest('a'))e.preventDefault();});
 function ready(){send('READY',{...window.SINAG_BUILD,initMs:Math.max(0,performance.now()-started)});if(++readyTries>=10)clearInterval(readyTimer);}
 readyTimer=setInterval(ready,250);ready();
})();
