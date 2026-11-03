/* Shared strict protocol; copied verbatim to the isolated page by the asset builder. */
(function(root, factory) { if (typeof module === 'object') module.exports=factory(); else root.SINAGProtocol=factory(); })(typeof globalThis!=='undefined'?globalThis:this,function(){
  'use strict';
  const wave=typeof module==='object'?require('./wave6.cjs'):rootWave();
  function rootWave(){return globalThis.SINAGWave6;}
  const MAX_BYTES=65536, layouts=['basic','fractions','exponents_radicals','inequalities','trigonometry','scientific_notation'];
  const obj=x=>x!==null&&typeof x==='object'&&!Array.isArray(x);
  const keys=(x,allowed,required=allowed)=>obj(x)&&Object.keys(x).every(k=>allowed.includes(k))&&required.every(k=>Object.hasOwn(x,k));
  const text=(x,n)=>typeof x==='string'&&x.length<=n;
  const safeLatex=x=>text(x,2048)&&!/[\u0000-\u0008]/.test(x)&&!(/\\(?:href|url|includegraphics|html[a-z]*|class|style|cssId|def|gdef|newcommand|require|input|include|write|openout|catcode)\b/i.test(x));
  function bytes(x){let n=0;for(const c of x){const p=c.codePointAt(0);n+=p<128?1:p<2048?2:p<65536?3:4;}return n;}
  function widget(x){if(wave&&wave.widget(x))return true;return keys(x,['schema_version','mode','keypad_layout','readonly','student_tools','accessibility'],['schema_version','mode','accessibility'])&&x.schema_version===1&&x.mode==='math_input'&&(!('keypad_layout'in x)||layouts.includes(x.keypad_layout))&&(!('readonly'in x)||typeof x.readonly==='boolean')&&(!('student_tools'in x)||(Array.isArray(x.student_tools)&&x.student_tools.length<=1&&x.student_tools.every(v=>v==='keypad')))&&keys(x.accessibility,['alt_text','numeric_fallback'])&&text(x.accessibility.alt_text,400)&&x.accessibility.alt_text.trim().length>0&&x.accessibility.numeric_fallback===true;}
  const structured=x=>keys(x,['stepKey','kind','data'])&&text(x.stepKey,240)&&wave.answer(x.kind,x.data);
  const state=x=>structured(x)||keys(x,['stepKey','latex','asciiMath'])&&text(x.stepKey,240)&&safeLatex(x.latex)&&text(x.asciiMath,128);
  const empty=x=>keys(x,[]);
  const schemas={
    INIT:x=>keys(x,['mode','config','theme','readOnly','locale','stepKey'])&&x.mode===x.config?.mode&&widget(x.config)&&['light','dark'].includes(x.theme)&&typeof x.readOnly==='boolean'&&['en','fil'].includes(x.locale)&&text(x.stepKey,240),
    SET_STATE:state,REQUEST_ANSWER:empty,SET_READONLY:x=>keys(x,['readOnly'])&&typeof x.readOnly==='boolean',RESET:empty,DESTROY:empty,
    READY:x=>keys(x,['engineVersion','manifestHash','initMs'])&&x.engineVersion==='1'&&/^[a-f0-9]{64}$/.test(x.manifestHash)&&Number.isFinite(x.initMs)&&x.initMs>=0&&x.initMs<=600000,
    STATE_CHANGED:state,MATH_INPUT:state,
    ANSWER:x=>structured(x)||keys(x,['stepKey','kind','expression'])&&text(x.stepKey,240)&&x.kind==='expression'&&text(x.expression,128),
    PERF:x=>keys(x,['fpsP50','fpsP5','longTasks'])&&['fpsP50','fpsP5','longTasks'].every(k=>Number.isFinite(x[k])&&x[k]>=0&&x[k]<=100000),
    ERROR:x=>keys(x,['code','message','stepKey'],['code','message'])&&text(x.code,64)&&text(x.message,160)&&(!('stepKey'in x)||text(x.stepKey,240))
  };
  const inbound=['READY','STATE_CHANGED','ANSWER','MATH_INPUT','PERF','ERROR'];
  function validate(raw,nonce,lastSeq,direction){
    try{const encoded=typeof raw==='string'?raw:JSON.stringify(raw);if(bytes(encoded)>MAX_BYTES)return null;const m=typeof raw==='string'?JSON.parse(raw):raw;
      if(!keys(m,['v','nonce','seq','type','payload'])||m.v!==1||typeof m.nonce!=='string'||!(/^[a-f0-9-]{32,64}$/i.test(m.nonce))||m.nonce!==nonce||!Number.isSafeInteger(m.seq)||m.seq<=lastSeq||!Object.hasOwn(schemas,m.type)||inbound.includes(m.type)!==(direction==='toNative')||!schemas[m.type](m.payload))return null;
      return m;
    }catch{return null;}
  }
  function channel(nonce,direction){let received=0,sent=0;return {accept(raw){const m=validate(raw,nonce,received,direction);if(m)received=m.seq;return m;},send(type,payload){const m={v:1,nonce,seq:sent+1,type,payload};if(!validate(m,nonce,sent,direction==='toNative'?'toWeb':'toNative'))throw Error('Invalid bridge message');sent++;return m;}};}
  return {MAX_BYTES,layouts,widget,state,safeLatex,bytes,validate,channel};
});
