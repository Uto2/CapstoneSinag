import NativeChartView from './NativeChartView';
import React,{useEffect,useMemo,useRef,useState} from 'react';
import {View,Text,useWindowDimensions} from 'react-native';
import {createSession,defaultConfig,validWidget,MathEngineProps,EngineState,initialState,stateValue,stateMatches} from './bridge';
const manifest=require('./web-manifest.json');
export default function MathEngineView(props:MathEngineProps){
 const chart=props.visible&&['chart','stem_leaf','outcome_grid'].includes(props.config?.mode||'');
 const dimensions=useWindowDimensions();
 const frame=useRef<HTMLIFrameElement>(null),latest=useRef(props);latest.current=props;
 const [nonce,setNonce]=useState(''),[error,setError]=useState('');
 const session=useMemo(()=>createSession(nonce),[nonce]),ready=useRef(false),saved=useRef(new Map<string,EngineState>());
 useEffect(()=>{setNonce(globalThis.crypto?.randomUUID?.()||'');},[]);
 const send=(type:string,payload:any)=>{try{frame.current?.contentWindow?.postMessage(JSON.stringify(session.send(type,payload)),'*');}catch{setError('Use the plain answer field.');}};
 const init=()=>{if(!ready.current)return;const p=latest.current;const config=validWidget(p.config)?p.config:defaultConfig;send('INIT',{mode:config.mode,config,theme:'light',readOnly:!!p.readOnly||!p.visible,locale:'en',stepKey:p.stepKey});const restore=saved.current.get(p.stepKey)||initialState(config,p.stepKey,p.value);if(restore)send('SET_STATE',restore);};
 useEffect(()=>{const receive=(event:MessageEvent)=>{if(event.source!==frame.current?.contentWindow)return;const m=session.accept(event.data);if(!m)return;const p=latest.current;if(m.type==='READY'){if(m.payload.manifestHash!==manifest.contentHash){setError('Math asset version mismatch.');return;}ready.current=true;setError('');init();}else if(m.type==='ERROR'&&(!m.payload.stepKey||m.payload.stepKey===p.stepKey)){setError(m.payload.message);if(m.payload.code==='INVALID_ANSWER'&&m.payload.stepKey===p.stepKey&&!p.readOnly&&!p.config?.readonly&&p.visible){saved.current.delete(p.stepKey);p.onChange?.('');}}else if((['STATE_CHANGED','MATH_INPUT'].includes(m.type)||m.type==='ANSWER'&&m.payload.kind!=='expression')&&m.payload.stepKey===p.stepKey&&stateMatches(p.config,m.payload)&&!p.readOnly&&!p.config?.readonly&&p.visible){setError('');saved.current.set(p.stepKey,m.payload);if(saved.current.size>30)saved.current.delete(saved.current.keys().next().value!);p.onChange?.(stateValue(m.payload));}};window.addEventListener('message',receive);return()=>window.removeEventListener('message',receive);},[session]);
 useEffect(()=>{const timer=setTimeout(()=>{if(!ready.current)setError('Math renderer did not start. Use the plain answer field.');},8000);return()=>clearTimeout(timer);},[nonce]);
 useEffect(init,[props.stepKey,JSON.stringify(props.config),props.readOnly,props.visible]);
 useEffect(()=>{if(ready.current&&props.value!==undefined){const state=initialState(props.config,props.stepKey,props.value);if(state)send('SET_STATE',state);}},[props.value,props.stepKey]);
 return <>{chart&&<NativeChartView {...props}/>}<View style={props.visible&&!chart?{...(props.expanded?{flex:1}:{height:Math.min(420,Math.max(220,dimensions.height*.5))}),margin:12}:{position:'absolute',height:1,width:1,opacity:0,pointerEvents:'none'}}>
  {nonce?<iframe ref={frame} title="Offline SINAG math input" src={'/math_engine/index.html#nonce='+nonce} sandbox="allow-scripts" referrerPolicy="no-referrer" style={{width:'100%',height:'100%',border:0}}/>:null}
  {!!error&&props.visible&&<Text accessibilityRole="alert">{error}</Text>}
 </View></>;
}
