const protocol = require('./protocol.cjs');
export type WidgetConfig={schema_version:1;mode:'math_input'|'cartesian'|'geometry'|'chart'|'stem_leaf'|'number_line'|'circle'|'trig'|'tree'|'venn'|'solid3d'|'outcome_grid';response_kind?:string;board?:any;givens?:any[];initial?:any;circle_scene?:any;trig_scene?:any;tree?:any;venn?:any;solid?:any;outcome_grid?:any;chart?:any;table?:any;keypad_layout?:'basic'|'fractions'|'exponents_radicals'|'inequalities'|'trigonometry'|'scientific_notation';readonly?:boolean;student_tools?:string[];accessibility:{alt_text:string;numeric_fallback:true}};
export type EngineState={stepKey:string;latex?:string;asciiMath?:string;kind?:string;data?:any};
export const stateValue=(state:EngineState)=>state.kind?JSON.stringify(state.data):state.asciiMath||'';
export function initialState(config:WidgetConfig|undefined|null,stepKey:string,value=''):EngineState|null{if(!config||config.mode==='math_input')return {stepKey,latex:value,asciiMath:value};try{const data=JSON.parse(value);const wave=require('./wave6.cjs');return wave.matchesConfig(config,data)?{stepKey,kind:config.response_kind,data}:null;}catch{return null;}}
export type Envelope={v:1;nonce:string;seq:number;type:string;payload:any};
export const defaultConfig:WidgetConfig={schema_version:1,mode:'math_input',keypad_layout:'basic',accessibility:{alt_text:'Enter a mathematical expression',numeric_fallback:true}};
export const validWidget=(value:unknown):value is WidgetConfig=>protocol.widget(value);
export const safeLatex=(value:unknown):boolean=>protocol.safeLatex(value);
export function createSession(nonce:string){return protocol.channel(nonce,'toNative') as {accept:(raw:unknown)=>Envelope|null;send:(type:string,payload:unknown)=>Envelope};}
export function injection(envelope:Envelope):string{return 'window.SINAG && window.SINAG.receive('+JSON.stringify(envelope).replace(/\u2028/g,'\\u2028').replace(/\u2029/g,'\\u2029')+'); true;';}
export const ANDROID_ENGINE='file:///android_asset/math_engine/index.html';
export function allowedNavigation(url:string,base=ANDROID_ENGINE){return url===base||(url.startsWith(base+'#nonce=')&&/^[a-f0-9-]{32,64}$/i.test(url.slice((base+'#nonce=').length)));}
export type MathEngineProps={stepKey:string;config?:WidgetConfig|null;value?:string;readOnly?:boolean;visible?:boolean;expanded?:boolean;onChange?:(asciiMath:string)=>void;onError?:(message:string)=>void};

export function stateMatches(config:WidgetConfig|null|undefined,state:EngineState){return !config||config.mode==='math_input'?!state.kind:state.kind===config.response_kind&&require('./wave6.cjs').matchesConfig(config,state.data);}
