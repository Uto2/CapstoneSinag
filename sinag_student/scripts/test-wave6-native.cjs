const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),ts=require('typescript'),vm=require('node:vm');
const contract=require('../../sinag_shared/visual/wave6.cjs'),examples=require('../../sinag_shared/adaptive/widget_vectors.json').examples;
let slots=[],at=0,effects=[];
const react={createElement:(type,props,...children)=>({type,props:{...props,children}}),useState:v=>{const i=at++;if(!(i in slots))slots[i]=typeof v==='function'?v():v;return [slots[i],v=>slots[i]=typeof v==='function'?v(slots[i]):v];},useRef:v=>{const i=at++;return slots[i]??(slots[i]={current:v});},useEffect:(f,deps)=>{const i=at++;if(!slots[i]||!deps||deps.some((d,n)=>d!==slots[i][n])){slots[i]=deps;effects.push(f);}}};
const rn={View:'View',Text:'Text',TextInput:'TextInput',Pressable:'Pressable',ScrollView:'ScrollView',StyleSheet:{create:x=>x}};
const base=path.resolve(__dirname,'../../sinag_shared/visual');
function compile(name,mocks={}){const m={exports:{}};const source=ts.transpileModule(fs.readFileSync(path.join(base,name),'utf8'),{compilerOptions:{module:1,target:9,jsx:2,esModuleInterop:true}}).outputText;vm.runInNewContext(source,{module:m,exports:m.exports,require:n=>{if(n==='react')return {...react,default:react,__esModule:true};if(n==='react-native')return rn;if(n==='./wave6.cjs')return contract;if(n==='react-native-svg'&&!(n in mocks))return {default:'Svg',Polyline:'Polyline',__esModule:true};if(n in mocks)return mocks[n];throw Error('Unexpected '+n);}});return m.exports.default;}
function nodes(tree,type){if(!tree||typeof tree!=='object')return [];return [...(tree.type===type?[tree]:[]),...(tree.props?.children||[]).flat(Infinity).flatMap(t=>nodes(t,type))];}
const Numeric=compile('NumericVisualAnswer.tsx');
let changes=[],props={config:examples.point,value:'',onChange:v=>changes.push(v)},tree;
function render(){at=0;effects=[];tree=Numeric(props);effects.forEach(f=>f());}
render();assert.equal(changes.length,0,'Default handles do not fabricate an answered step');
nodes(tree,'TextInput')[0].props.onChangeText('sqrt(2)');render();assert.ok(Math.abs(JSON.parse(changes.at(-1)).point[0]-Math.sqrt(2))<1e-12);
nodes(tree,'TextInput')[0].props.onChangeText('NaN');render();assert.equal(changes.at(-1),'','Invalid input clears submit readiness');
nodes(tree,'TextInput')[1].props.onChangeText('3');render();assert.equal(changes.at(-1),'','Another field must not restore a stale valid answer while invalid text remains');
nodes(tree,'TextInput')[0].props.onChangeText('1/2');render();assert.deepEqual(JSON.parse(changes.at(-1)),{point:[.5,3]});
props={...props,disabled:true};render();assert.ok(nodes(tree,'TextInput').every(n=>n.props.editable===false));
const Chart=compile('NativeChartView.tsx',{'./OutcomeGridView':{default:'OutcomeGrid',__esModule:true},'./NumericVisualAnswer':{default:'Numeric',__esModule:true},'react-native-gifted-charts':{BarChart:'BarChart',LineChart:'LineChart',PieChart:'PieChart'},'react-native-svg':{default:'Svg',Line:'Line',Rect:'Rect',Text:'SvgText',__esModule:true}});
const renderChart=p=>{slots=[];at=0;return Chart(p);};
for(const [name,type] of [['value_read','BarChart'],['chart_line','LineChart'],['chart_pie','PieChart'],['chart_histogram','BarChart'],['chart_ogive','LineChart'],['chart_box','Svg'],['table_cells','View']]){
 const config=examples[name],seen=[];const p={stepKey:'owner/run/'+name,visible:true,config,value:'',onChange:v=>seen.push(v)};
 const t=renderChart(p);assert.ok(nodes(t,type).length,name+' native renderer');assert.equal(nodes(t,'Numeric').length,1,name+' numeric accessibility');
 if(config.mode==='chart'){const select=nodes(t,'Pressable').find(n=>n.props.accessibilityRole==='button');select.props.onPress();assert.equal(JSON.parse(seen.at(-1)).value,config.chart.values[0]);const locked=renderChart({...p,readOnly:true});nodes(locked,'Pressable')[0].props.onPress();assert.equal(seen.length,1,'Read only chart cannot modify answer');}
}
const changed=renderChart({stepKey:'x',visible:true,config:examples.chart_complete,value:'{"values":[3,4,8]}'});assert.deepEqual(JSON.parse(JSON.stringify(nodes(changed,'BarChart')[0].props.data.map(d=>d.value))),[3,4,8]);
console.log('Wave 6A native component mocks passed: six chart types, stem-leaf, completion data, read-only, accessible numeric input, rational/root parsing and invalid-input credit prevention. Not a device rendering measurement.');

const Grid=compile('OutcomeGridView.tsx',{'./NumericVisualAnswer':{default:'Numeric',__esModule:true},'react-native-svg':{default:'Svg',Rect:'Rect',Text:'SvgText',__esModule:true}});
for(const selection of ['event','frequency']){
 const config={...examples.outcome_grid,outcome_grid:{...examples.outcome_grid.outcome_grid,selection}},seen=[];
 const p={visible:true,stepKey:'owner/run/grid',config,value:'',onChange:v=>seen.push(v)};
 let t=Grid(p);assert.equal(seen.length,0);assert.equal(nodes(t,'Rect').length,4);nodes(t,'Pressable')[0].props.onPress();assert.deepEqual(JSON.parse(seen.at(-1)).rows,[[1,0],[0,0]]);
 t=Grid({...p,value:seen.at(-1)});nodes(t,'Pressable')[0].props.onPress();assert.equal(JSON.parse(seen.at(-1)).rows[0][0],selection==='event'?0:2);
 const count=seen.length;t=Grid({...p,readOnly:true});nodes(t,'Pressable')[0].props.onPress();nodes(t,'Rect')[0].props.onPress();assert.equal(seen.length,count);
 assert.equal(nodes(renderChart(p),'OutcomeGrid').length,1);assert.equal(nodes(renderChart(p),'Numeric').length,0);
}
for(const key of ['arc','sector','trig_ratio','tree_outcomes','venn_regions','dimension','net_match','outcome_grid','circle_angle','trig_angle']){
 slots=[];changes=[];props={config:examples[key],value:'',onChange:v=>changes.push(v)};render();assert.equal(changes.length,0,key+' starts unanswered');
 assert.ok(nodes(tree,'TextInput').length||nodes(tree,'Pressable').length,key+' accessible inputs');
 props={...props,disabled:true};render();assert.ok(nodes(tree,'TextInput').every(n=>n.props.editable===false));
}
console.log('Wave 6B native component checks passed: bounded event/frequency grids, all specialized numeric alternatives, no automatic credit and read-only behavior. Component mocks, not device measurements.');

// Continuous SVG strokes replace bead-like View sequences in every plotted alternative.
for(const name of ['line','parabola','angle','polygon','arc','trig_ratio']){
 slots=[];props={config:examples[name],value:'',onChange:()=>{}};render();
 function collect(n){if(!n||typeof n!=='object')return [];return [...(typeof n.type==='function'&&n.type.name==='VectorStroke'?[n]:[]),...(n.props?.children||[]).flat(Infinity).flatMap(collect)];}
 const paths=collect(tree);assert.ok(paths.length,name+' has connected strokes');
 for(const p of paths){const svg=p.type(p.props),line=nodes(svg,'Polyline')[0];assert.ok(line.props.points.split(' ').length>1);assert.equal(line.props.fill,'none');assert.equal(line.props.vectorEffect,'non-scaling-stroke');}
}
console.log('Native vector stroke checks passed: lines, curves, angles, polygons, arcs and triangle sides.');

slots=[];props={config:examples.polygon,value:'',onChange:()=>{}};render();
const shortLabels=nodes(tree,'Text').filter(n=>n.props.children?.length===2&&n.props.children[0]==='V');
assert.equal(shortLabels.length,5,'Only short vertex identifiers are painted on the polygon');
console.log('Polygon labels passed: compact vertex IDs; coordinate controls retained separately.');
