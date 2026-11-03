const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),ts=require('typescript'),vm=require('node:vm');
const root=path.resolve(__dirname,'../../sinag_shared/visual'),protocol=require(path.join(root,'protocol.cjs')),manifest=require('../..//sinag_shared/math_engine/manifest.json');
function compile(name,mocks){const mod={exports:{}};const source=ts.transpileModule(fs.readFileSync(path.join(root,name),'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.React,esModuleInterop:true,target:ts.ScriptTarget.ES2022}}).outputText;vm.runInNewContext(source,{module:mod,exports:mod.exports,require:n=>{if(n in mocks)return mocks[n];throw Error('Unexpected import '+n);},setTimeout:()=>1,clearTimeout:()=>{}});return mod.exports;}
const bridge=compile('bridge.ts',{'./protocol.cjs':protocol,'./wave6.cjs':require('../../sinag_shared/visual/wave6.cjs')});
let slots=[],at=0,effects=[],tree,props,counter=0,commands=[],changes=[];
const equal=(a,b)=>a&&b&&a.length===b.length&&a.every((v,i)=>Object.is(v,b[i]));
const react={createElement:(type,p,...children)=>({type,props:{...p,children}}),useRef:value=>{const i=at++;return slots[i]??(slots[i]={current:value});},useState:initial=>{const i=at++;if(!(i in slots))slots[i]=typeof initial==='function'?initial():initial;return [slots[i],v=>{slots[i]=typeof v==='function'?v(slots[i]):v;}];},useMemo:(fn,deps)=>{const i=at++;if(!slots[i]||!equal(slots[i].deps,deps))slots[i]={deps,value:fn()};return slots[i].value;},useEffect:(fn,deps)=>{const i=at++;if(!slots[i]||!equal(slots[i].deps,deps)){effects.push(fn);slots[i]={deps};}},useCallback:(fn,deps)=>react.useMemo(()=>fn,deps)};
const native={Platform:{OS:'android'},View:'View',Text:'Text',StyleSheet:{create:x=>x},useWindowDimensions:()=>({width:360,height:740})};
const Component=compile('MathEngineView.tsx',{'./NativeChartView':{default:'NativeChart',__esModule:true},react:{...react,default:react,__esModule:true},'react-native':native,'react-native-webview':{default:'WebView',__esModule:true},'expo-crypto':{randomUUID:()=>`12345678-1234-1234-1234-${String(++counter).padStart(12,'0')}`},'./bridge':bridge,'../math_engine/manifest.json':manifest}).default;
function nodes(node,tag){if(!node||typeof node!=='object')return [];return [...(node.type===tag?[node]:[]),...(node.props.children||[]).flat(Infinity).flatMap(n=>nodes(n,tag))];}
function render(next=props){props=next;at=0;effects=[];tree=Component(props);const view=nodes(tree,'WebView')[0];view.props.ref.current={injectJavaScript:code=>vm.runInNewContext(code,{window:{SINAG:{receive:m=>commands.push(m)}}})};effects.forEach(f=>f());return view;}
let view=render({stepKey:'A/run/one',visible:false,value:'',onChange:a=>changes.push(a)});const nonce=view.props.source.uri.split('nonce=')[1],page=protocol.channel(nonce,'toWeb');const message=(type,payload)=>view.props.onMessage({nativeEvent:{data:JSON.stringify(page.send(type,payload))}});
assert.equal(nodes(tree,'WebView').length,1);assert.equal(view.props.allowFileAccess,true);assert.equal(view.props.allowFileAccessFromFileURLs,false);assert.equal(view.props.allowUniversalAccessFromFileURLs,false);assert.equal(view.props.onShouldStartLoadWithRequest({url:'https://example.com'}),false);
message('READY',{engineVersion:'1',manifestHash:manifest.contentHash,initMs:25});assert.equal(commands.at(-2).type,'INIT');assert.equal(commands.at(-2).payload.readOnly,true);
view=render({...props,visible:true});message('MATH_INPUT',{stepKey:props.stepKey,latex:'\\frac{1}{2}',asciiMath:'(1)/(2)'});assert.deepEqual(changes,['(1)/(2)']);
view=render({...props,value:'(1)/(2)'});view.props.onRenderProcessGone();view=render();const newNonce=view.props.source.uri.split('nonce=')[1];assert.notEqual(newNonce,nonce);message('MATH_INPUT',{stepKey:props.stepKey,latex:'9',asciiMath:'9'});assert.equal(changes.length,1,'Old renderer cannot change the answer');const recovered=protocol.channel(newNonce,'toWeb');view.props.onMessage({nativeEvent:{data:JSON.stringify(recovered.send('READY',{engineVersion:'1',manifestHash:manifest.contentHash,initMs:25}))}});assert.equal(commands.at(-1).payload.latex,'\\frac{1}{2}','Snapshot survives renderer termination');
view=render({...props,stepKey:'B/run/two',value:''});view.props.onMessage({nativeEvent:{data:JSON.stringify(recovered.send('MATH_INPUT',{stepKey:'A/run/one',latex:'8',asciiMath:'8'}))}});assert.equal(changes.length,1,'Late messages cannot cross step/account');assert.equal(commands.at(-1).payload.asciiMath,'');
view=render({...props,readOnly:true});view.props.onMessage({nativeEvent:{data:JSON.stringify(recovered.send('MATH_INPUT',{stepKey:props.stepKey,latex:'7',asciiMath:'7'}))}});assert.equal(changes.length,1,'Read-only answer must not change');
console.log('Native math host checks passed: prewarm, navigation/file restrictions, recovery snapshot, stale nonce, account/step isolation and read-only feedback. Component mocks; not an Android device test.');

const examples=require('../../sinag_shared/adaptive/widget_vectors.json').examples;
const wave=require('../../sinag_shared/visual/wave6.cjs');
for(const [kind,config] of Object.entries(examples)){
 if(kind.startsWith('chart_')&&kind!=='chart_complete')continue;
 view=render({...props,stepKey:'A/run/'+kind,config,visible:true,readOnly:false,value:''});
 const initial=wave.initial(config);const before=changes.length;
 view.props.onMessage({nativeEvent:{data:JSON.stringify(recovered.send('STATE_CHANGED',{stepKey:props.stepKey,kind:config.response_kind,data:initial}))}});
 const wrong={stepKey:props.stepKey,kind:config.response_kind==='point'?'angle':'point',data:config.response_kind==='point'?{degrees:90}:{point:[0,0]}};
 view.props.onMessage({nativeEvent:{data:JSON.stringify(recovered.send('STATE_CHANGED',wrong))}});
 view.props.onMessage({nativeEvent:{data:JSON.stringify(recovered.send('ERROR',{stepKey:'old-account/run/step',code:'INVALID_ANSWER',message:'Old invalid input'}))}});
 assert.equal(changes.length,before+1,kind+' structured change');assert.deepEqual(JSON.parse(changes.at(-1)),initial);
 assert.equal(nodes(tree,'WebView').length,1,kind+' only one prewarmed WebView');
 assert.equal(nodes(tree,'NativeChart').length,['chart','stem_leaf','outcome_grid'].includes(config.mode)?1:0);
 view=render({...props,readOnly:true});
 view.props.onMessage({nativeEvent:{data:JSON.stringify(recovered.send('STATE_CHANGED',{stepKey:props.stepKey,kind:config.response_kind,data:initial}))}});
 assert.equal(changes.length,before+1,kind+' readonly');
}
console.log('Wave 6A native host mocks passed: all structured modes, chart/native dispatch, one renderer and read-only state.');

view=render({...props,readOnly:false});const savedKind=props.config.response_kind;view.props.onRenderProcessGone();view=render();
const finalNonce=view.props.source.uri.split('nonce=')[1],finalPage=protocol.channel(finalNonce,'toWeb');
view.props.onMessage({nativeEvent:{data:JSON.stringify(finalPage.send('READY',{engineVersion:'1',manifestHash:manifest.contentHash,initMs:30}))}});
assert.equal(commands.at(-1).type,'SET_STATE');assert.equal(commands.at(-1).payload.kind,savedKind);
assert.deepEqual(JSON.parse(JSON.stringify(commands.at(-1).payload.data)),wave.initial(props.config));
console.log('Structured snapshot recovery passed after native renderer termination.');

view.props.onMessage({nativeEvent:{data:JSON.stringify(finalPage.send('ERROR',{code:'INVALID_ANSWER',stepKey:props.stepKey,message:'Invalid numeric draft'}))}});
assert.equal(changes.at(-1),'');view=render({...props,value:''});commands=[];view.props.onRenderProcessGone();view=render();
const invalidPage=protocol.channel(view.props.source.uri.split('nonce=')[1],'toWeb');view.props.onMessage({nativeEvent:{data:JSON.stringify(invalidPage.send('READY',{engineVersion:'1',manifestHash:manifest.contentHash,initMs:30}))}});
assert.ok(!commands.some(m=>m.type==='SET_STATE'),'Invalidated answer must not reappear after renderer recovery');
console.log('Invalid-draft recovery passed: no stale answer restored.');
