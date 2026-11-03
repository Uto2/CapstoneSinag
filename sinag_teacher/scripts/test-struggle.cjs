const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const ts=require('typescript');
let queryOptions,queryResult={data:{events:[],reteach:[]}},changed;
const React={createElement:(type,props,...children)=>({type,props:props||{},children:children.flat(Infinity)}),useMemo:fn=>fn(),useRef:x=>({current:x}),useState:x=>[x,()=>{}],useEffect:()=>{}};
function load(name){
 const source=ts.transpileModule(fs.readFileSync(path.resolve(__dirname,'../../sinag_shared/'+name),'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.React}}).outputText;
 const mod={exports:{}};
 new Function('require','module','exports',source)(id=>id==='react'?React:id==='react-native'?{View:'View',Text:'Text',TextInput:'TextInput',Pressable:'Pressable',StyleSheet:{create:x=>x}}:id==='./teacherTheme'?{teacherColors:{}}:id==='@tanstack/react-query'?{QueryClient:class{},useQuery:opts=>{queryOptions=opts;return queryResult;}}:(()=>{throw Error(id)})(),mod,mod.exports);
 return mod.exports;
}
function nodes(tree,type){if(!tree||typeof tree!=='object')return [];return [...(tree.type===type?[tree]:[]),...(tree.children||[]).flatMap(x=>nodes(x,type))];}
const editor=load('MicroSkillDraftEditor.tsx');
const payload=editor.blankMicroSkillDraft('practice');
assert.equal(payload.problems.length,4);assert.ok(payload.problems.every(p=>p.steps.length===2));
payload.problems[3].steps[1].answer_plain='original';
const tree=editor.default({payload,onChange:x=>{changed=x;}});
const inputs=nodes(tree,'TextInput');
assert.equal(inputs.filter(x=>/^Problem [1-4]$/.test(x.props.accessibilityLabel)).length,4);
inputs.find(x=>x.props.accessibilityLabel==='Problem 4 step 2 expected answer').props.onChangeText('42');
assert.equal(changed.problems[3].steps[1].answer_plain,'42');assert.equal(payload.problems[3].steps[1].answer_plain,'original');
inputs.find(x=>x.props.accessibilityLabel==='Concept refresher').props.onChangeText('Teacher-approved note');
assert.equal(changed.concept_refresher,'Teacher-approved note');
const follow=editor.blankMicroSkillDraft('followup');assert.equal(follow.problems.length,1);assert.equal(follow.problems[0].steps.length,1);
const alerts=load('TeacherStruggleAlerts.tsx').default;
const api={get:async()=>({data:{events:[],reteach:[]}})};
alerts({api,viewerId:'teacher-a',classId:'class-a'});assert.equal(queryOptions.refetchInterval,60000);assert.deepEqual(queryOptions.queryKey,['struggle-alerts','teacher-a','class-a']);
alerts({api,viewerId:''});assert.equal(queryOptions.enabled,false);
assert.equal(alerts({api,viewerId:'teacher-a',reteachOnly:true}),null);
queryResult={isError:true};assert.ok(nodes(alerts({api,viewerId:'teacher-a'}),'Text').some(x=>x.props.accessibilityRole==='alert'));
console.log('Struggle UI checks passed: all four editable problems, independent follow-up shape, reviewed note editing, immutable edits, owner/class query keys, 60-second polling and honest errors.');
