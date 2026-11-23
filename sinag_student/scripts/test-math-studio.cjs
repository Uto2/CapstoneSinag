const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),ts=require('typescript'),vm=require('node:vm');
let slots=[],index=0,back=0;
const React={createElement:(type,props,...children)=>({type,props:{...props,children}}),useMemo:fn=>fn(),useState:initial=>{const i=index++;if(!(i in slots))slots[i]=initial;return[slots[i],v=>slots[i]=typeof v==='function'?v(slots[i]):v];}};
const examples=require('../../sinag_shared/adaptive/widget_vectors.json'),protocol=require('../../sinag_shared/visual/protocol.cjs');
const mocks={react:{...React,default:React,__esModule:true},'react-native':{View:'View',Text:'Text',Pressable:'Pressable',ScrollView:'ScrollView',Modal:'Modal',StyleSheet:{create:x=>x}},'react-native-safe-area-context':{SafeAreaView:'SafeAreaView'},'expo-router':{useRouter:()=>({back:()=>back++})},'../components/StudentScreen':{default:'Screen',__esModule:true},'../components/visual/Calculator':{default:'Calculator',__esModule:true},'../components/visual/MathEngineView':{default:'Engine',__esModule:true},'../../../sinag_shared/visual/NumericVisualAnswer':{default:'Numeric',__esModule:true},'../../../sinag_shared/MobileChoiceSheet':{CompactChoiceField:'Choice'},'../../../sinag_shared/adaptive/widget_vectors.json':examples};
const mod={exports:{}};
vm.runInNewContext(ts.transpileModule(fs.readFileSync(path.resolve(__dirname,'../src/app/math-tools.tsx'),'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.React,esModuleInterop:true}}).outputText,{module:mod,exports:mod.exports,require:n=>{if(!(n in mocks))throw Error('Unexpected dependency: '+n);return mocks[n];}});
const nodes=(node,type)=>!node||typeof node!=='object'?[]:[...(node.type===type?[node]:[]),...(node.props.children||[]).flat(Infinity).flatMap(c=>nodes(c,type))];
const text=node=>typeof node==='string'?node:(node?.props?.children||[]).flat(Infinity).map(text).join('');
const render=()=>{index=0;return mod.exports.default();};
let tree=render();assert.equal(nodes(tree,'Engine').length,1);assert.equal(nodes(tree,'Calculator').length,1);assert.equal(nodes(nodes(tree,'ScrollView')[0],'Engine').length,0,'No gesture conflict with page scroll');assert.equal(nodes(nodes(tree,'Modal')[0],'Engine').length,1,'Single renderer in focused workspace');
for(const label of ['Plot points','Straight lines','Measure angles','Number line','Venn diagrams']){
 const choice=nodes(tree,'Choice')[0],option=choice.props.options.find(o=>o.name===label);choice.props.onChange(option.id);tree=render();let engine=nodes(tree,'Engine')[0];assert.ok(protocol.widget(engine.props.config),label);
 engine.props.onChange('private exploration');tree=render();assert.equal(nodes(tree,'Engine')[0].props.value,'private exploration');
 const key=nodes(tree,'Engine')[0].props.stepKey;
 nodes(tree,'Pressable').find(n=>text(n)==='Reset').props.onPress();tree=render();assert.equal(nodes(tree,'Engine')[0].props.value,'');assert.notEqual(nodes(tree,'Engine')[0].props.stepKey,key);
 assert.equal(nodes(tree,'Engine').length,1);
}
nodes(tree,'Pressable').find(n=>n.props.accessibilityLabel==='Open interactive canvas').props.onPress();tree=render();
assert.equal(nodes(tree,'Modal')[0].props.visible,true);assert.equal(nodes(tree,'Engine')[0].props.expanded,true);
nodes(tree,'Engine')[0].props.onChange('retained exploration');tree=render();
nodes(tree,'Pressable').find(n=>n.props.accessibilityLabel==='Close interactive canvas').props.onPress();tree=render();
assert.equal(nodes(tree,'Modal')[0].props.visible,false);assert.equal(nodes(tree,'Engine')[0].props.value,'retained exploration');
nodes(tree,'Pressable').find(n=>n.props.accessibilityLabel==='Open interactive canvas').props.onPress();tree=render();
assert.equal(nodes(tree,'Engine')[0].props.value,'retained exploration');nodes(tree,'Modal')[0].props.onRequestClose();tree=render();assert.equal(nodes(tree,'Modal')[0].props.visible,false);
assert.ok(!text(tree).includes('Demonstration sandbox'));
console.log('Math Studio passed: validated interactive modes, one engine, private state, actual reset and no API dependency. Component mocks, not device interaction.');
