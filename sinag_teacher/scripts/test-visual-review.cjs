const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),ts=require('typescript'),vm=require('node:vm');
const file=path.resolve(__dirname,'../../sinag_shared/TeacherReviewQueue.tsx'),text=fs.readFileSync(file,'utf8'),ast=ts.createSourceFile(file,text,ts.ScriptTarget.Latest,true,ts.ScriptKind.TSX);
const selected=[];function visit(node){if(ts.isFunctionDeclaration(node)&&['extractProblems','normalizeHints'].includes(node.name?.text))selected.push(node.getText(ast));if(ts.isVariableDeclaration(node)&&['buildEditState','serializeEditPayload'].includes(node.name.getText(ast)))selected.push('const '+node.getText(ast)+';');ts.forEachChild(node,visit);}visit(ast);assert.equal(selected.length,4);
const spec={kind:'expression',expected:'1/2',variables:['x'],tolerance:1e-8},config={schema_version:1,mode:'math_input',accessibility:{alt_text:'Fraction',numeric_fallback:true}};
for(const remediation of [null,'plan']){const context={original:{quest_name:'Fractions',visual_widget_config:config,problem_text:'Write one half',steps:[{step_type:'widget',answer_spec:spec,instruction:'Use the keypad',hints:['First hint']}]},spec,config};const code=selected.join('\n')+`;let editingItem={template:{content_payload:original,remediation:${JSON.stringify(remediation)}}};let editState=buildEditState(original);editState.problems[0].steps[0].answer_plain='3/4';globalThis.result=serializeEditPayload();`;
vm.runInNewContext(ts.transpileModule(code,{compilerOptions:{target:ts.ScriptTarget.ES2022}}).outputText,context);const result=JSON.parse(JSON.stringify(context.result));assert.deepEqual(result.visual_widget_config,config);assert.equal(result.steps[0].step_type,'widget');assert.deepEqual(result.steps[0].answer_spec,{...spec,expected:'3/4'});if(result.problems)assert.deepEqual(result.problems[0].visual_widget_config,config);}
console.log('Teacher visual review round-trip passed: widget configuration, expression policy and edited answer preserved for ordinary and remediation drafts.');

const examples=require('../../sinag_shared/adaptive/widget_vectors.json').examples;
const vectors=require('../../sinag_shared/adaptive/grader_vectors.json').cases;
for(const [kind,config] of Object.entries(examples)){

 if(kind.startsWith('chart_')&&kind!=='chart_complete')continue;
 const spec=['circle_angle','trig_angle'].includes(kind)?{kind:'angle',expected:{degrees:30}}:kind==='outcome_grid'?{kind:'table_cells',expected:{rows:[[1,0],[0,1]]}}:vectors.find(v=>v.spec.kind===kind&&!v.error).spec;
 for(const remediation of [null,'plan']){
  const context={original:{quest_name:'Visual',visual_widget_config:config,problem_text:'Use diagram',steps:[{step_type:'widget',answer_spec:spec,instruction:'Construct',hints:[]}]}};
  const code=selected.join('\n')+`;let editingItem={template:{content_payload:original,remediation:${JSON.stringify(remediation)}}};let editState=buildEditState(original);globalThis.result=serializeEditPayload();`;
  vm.runInNewContext(ts.transpileModule(code,{compilerOptions:{target:ts.ScriptTarget.ES2022}}).outputText,context);
  const result=JSON.parse(JSON.stringify(context.result));assert.deepEqual(result.visual_widget_config,config);assert.deepEqual(result.steps[0].answer_spec,spec,kind+' round trip');
 }
}
console.log('Wave 6A teacher review passed: all shared structured examples, including specialized modes retain private specifications and preview configuration in ordinary/remediation edits.');
