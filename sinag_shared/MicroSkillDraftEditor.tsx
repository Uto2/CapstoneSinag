import React from 'react';
import {View,Text,TextInput,StyleSheet} from 'react-native';
import {teacherColors} from './teacherTheme';

type Payload = Record<string, any>;
export function blankMicroSkillDraft(purpose: 'practice' | 'followup'): Payload {
  const step=()=>({instruction:'',answer_plain:'',step_type:'text_input',options:[]});
  return {quest_name:'', ...(purpose==='practice'?{concept_refresher:''}:{}),
    problems:Array.from({length:purpose==='practice'?4:1},()=>({problem_text:'',steps:purpose==='practice'?[step(),step()]:[step()]}))};
}
export default function MicroSkillDraftEditor({payload,onChange}:{payload:Payload;onChange:(value:Payload)=>void}) {
  const problems=payload.problems || [payload];
  const update=(index:number,value:Payload)=>onChange({...payload,problems:problems.map((p:Payload,i:number)=>i===index?value:p)});
  return <View style={{gap:14}}>
    {'concept_refresher' in payload&&<View><Text style={styles.label}>Concept refresher (Markdown, reviewed with practice)</Text><TextInput accessibilityLabel="Concept refresher" multiline style={styles.input} value={payload.concept_refresher} onChangeText={concept_refresher=>onChange({...payload,concept_refresher})}/></View>}
    {problems.map((p:Payload,index:number)=><View key={index} style={{gap:8}}>
      <Text style={styles.label}>Problem {index+1} · {problems.length===1||index>=2?'Medium':'Easy'}</Text>
      <TextInput accessibilityLabel={`Problem ${index+1}`} multiline style={styles.input} value={p.problem_text} onChangeText={problem_text=>update(index,{...p,problem_text})}/>
      {p.steps.map((step:Payload,j:number)=><View key={j} style={{gap:6}}>
        <Text>{j===p.steps.length-1?'Independent answer':'Scaffold '+(j+1)}</Text>
        <TextInput accessibilityLabel={`Problem ${index+1} step ${j+1} instruction`} multiline style={styles.input} value={step.instruction} onChangeText={instruction=>update(index,{...p,steps:p.steps.map((s:Payload,k:number)=>k===j?{...s,instruction}:s)})}/>
        <TextInput accessibilityLabel={`Problem ${index+1} step ${j+1} expected answer`} style={styles.input} value={step.answer_plain || step.expected_display || ''} placeholder="Expected answer" onChangeText={answer_plain=>update(index,{...p,steps:p.steps.map((s:Payload,k:number)=>k===j?{...s,answer_plain,answer_latex:''}:s)})}/>
        {step.step_type==='multiple_choice'&&(step.options || []).map((option:string,k:number)=><TextInput key={k} accessibilityLabel={`Problem ${index+1} step ${j+1} option ${k+1}`} style={styles.input} value={option} onChangeText={text=>update(index,{...p,steps:p.steps.map((s:Payload,n:number)=>n===j?{...s,options:s.options.map((o:string,l:number)=>l===k?text:o)}:s)})}/>)}
      </View>)}
    </View>)}
  </View>;
}
const styles=StyleSheet.create({label:{fontWeight:'700',color:teacherColors.ink,marginBottom:6},input:{borderWidth:1,borderColor:teacherColors.border,borderRadius:10,padding:12,backgroundColor:'#fff',color:teacherColors.ink,textAlignVertical:'top'}});
