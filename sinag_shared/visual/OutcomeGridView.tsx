import React from 'react';
import {View,Text,Pressable} from 'react-native';
import Svg,{Rect,Text as SvgText} from 'react-native-svg';
import {MathEngineProps} from './bridge';
import NumericVisualAnswer from './NumericVisualAnswer';
const contract=require('./wave6.cjs');
export default function OutcomeGridView(props:MathEngineProps){
 const c=props.config!;if(!props.visible||!contract.widget(c))return null;
 const g=c.outcome_grid,disabled=!!(props.readOnly||c.readonly);let data=contract.initial(c);
 try{const parsed=JSON.parse(props.value||'');if(contract.matchesConfig(c,parsed))data=parsed;}catch{}
 const rows:number[][]=data.rows,total=rows.flat().reduce((a,b)=>a+b,0);
 const pick=(i:number,j:number,delta=1)=>{if(disabled)return;const next=rows.map(r=>[...r]);next[i][j]=g.selection==='event'?1-next[i][j]:Math.max(0,Math.min(1000000,next[i][j]+delta));props.onChange?.(JSON.stringify({rows:next}));};
 return <View style={{gap:10}}><Text>{g.selection==='frequency'?`Recorded observations: ${total}`:`Selected outcomes: ${total} of ${rows.length*g.column_labels.length}`}</Text>
 <Svg width="100%" height={Math.max(120,rows.length*42)} viewBox={`0 0 ${g.column_labels.length*70} ${rows.length*42}`} accessibilityLabel="Sample space grid">
 {rows.flatMap((r,i)=>r.map((v,j)=><React.Fragment key={`${i}-${j}`}><Rect x={j*70+2} y={i*42+2} width={66} height={38} rx={5} fill={v?'#eed698':'#f4ede6'} stroke="#b8a39a" onPress={()=>pick(i,j)}/><SvgText x={j*70+35} y={i*42+26} fontSize={13} textAnchor="middle" fill="#4d3544" onPress={()=>pick(i,j)}>{v}</SvgText></React.Fragment>))}
 </Svg>
 <Text>{g.experiment} • {g.selection==='frequency'?'Tap an observed outcome to count it. No observations are simulated.':'Tap an outcome to select or clear it.'}</Text>
 <View style={{flexDirection:'row',flexWrap:'wrap',gap:8}}>{rows.flatMap((r,i)=>r.map((v,j)=><View key={`${i}-${j}`}><Pressable disabled={disabled} accessibilityRole={g.selection==='event'?'checkbox':'button'} accessibilityLabel={`${g.row_labels[i]}, ${g.column_labels[j]}: ${v}`} accessibilityState={{disabled,checked:!!v}} onPress={()=>pick(i,j)} style={{minHeight:44,padding:10,borderWidth:1,borderColor:'#b8a39a',borderRadius:8}}><Text>{g.row_labels[i]} / {g.column_labels[j]}: {v}</Text></Pressable>{g.selection==='frequency'&&<Pressable disabled={disabled||!v} accessibilityRole="button" accessibilityLabel={`Remove observation ${g.row_labels[i]} ${g.column_labels[j]}`} onPress={()=>pick(i,j,-1)}><Text>Remove one</Text></Pressable>}</View>))}</View>
 <NumericVisualAnswer config={c} value={props.value||''} disabled={disabled} onChange={props.onChange||(()=>{})}/>
 </View>;
}
