import React,{useState} from 'react';
import {View,Text,Pressable,ScrollView} from 'react-native';
import {BarChart,LineChart,PieChart} from 'react-native-gifted-charts';
import Svg,{Line,Rect,Text as SvgText} from 'react-native-svg';
import {MathEngineProps} from './bridge';
import OutcomeGridView from './OutcomeGridView';
import NumericVisualAnswer from './NumericVisualAnswer';
const contract=require('./wave6.cjs');
export default function NativeChartView(props:MathEngineProps){
 const [width,setWidth]=useState(300);const c=props.config!;if(!props.visible||!contract.widget(c))return null;
 let answer:any;try{answer=JSON.parse(props.value||'');}catch{}const d=c.chart,values=c.response_kind==='chart_complete'&&contract.answer(c.response_kind,answer)?answer.values:d?.values;
 const pick=(value:number)=>{if(!props.readOnly&&!c.readonly&&c.response_kind==='value_read')props.onChange?.(JSON.stringify({value}));};
 const data=values?.map((value:number,i:number)=>({value,label:d.labels[i],onPress:()=>pick(value),frontColor:'#9c6179',color:['#9c6179','#d6a341','#629b91','#7787b5'][i%4]}));
 const box=values?.length===5&&c.response_kind==='chart_complete'?values:d?.box;
 const plotWidth=Math.max(160,width-70);
 return <ScrollView style={{maxHeight:420,margin:12,borderWidth:1,borderColor:'#e4d7c9',borderRadius:14,backgroundColor:'#fffaf1'}} contentContainerStyle={{padding:12,gap:10}} onLayout={e=>setWidth(e.nativeEvent.layout.width)}><Text accessibilityRole="header">{c.accessibility.alt_text}</Text>
 {c.mode==='outcome_grid'?<OutcomeGridView {...props}/>:c.mode==='stem_leaf'?<><Text>{c.table.key}</Text>{c.table.stems.map((stem:number,i:number)=><View key={i} style={{flexDirection:'row',gap:12,borderBottomWidth:1,borderColor:'#e4d7c9',padding:8}}><Text accessibilityLabel={`Stem ${stem}`} style={{fontWeight:'700',width:45}}>{stem} |</Text><Text>{(answer?.rows?.[i]||c.table.leaves[i]).join(' ')||'—'}</Text></View>)}</>:
 <View accessibilityLabel={`${d.type} chart`}>
 {['bar','histogram'].includes(d.type)&&<BarChart data={data} width={plotWidth} height={170} barWidth={Math.max(8,Math.min(28,plotWidth/data.length-6))} spacing={6} isAnimated={false}/>}
 {['line','ogive'].includes(d.type)&&<LineChart data={data} width={plotWidth} height={170} adjustToWidth color="#8e4762" isAnimated={false}/>}
 {d.type==='pie'&&<PieChart data={data.map((p:any)=>({...p,value:Math.max(0,p.value)}))} radius={Math.min(110,plotWidth/2)} onPress={(item:any)=>pick(item.value)} />}
 {d.type==='box'&&box&&<Svg width="100%" height={130} viewBox="0 0 320 130" accessibilityLabel="Five-number summary box and whisker plot">{(()=>{const [lo,q1,median,q3,hi]=box,scale=(v:number)=>20+(v-lo)*280/(hi-lo||1);return <><Line x1={scale(lo)} x2={scale(hi)} y1={50} y2={50} stroke="#68334c"/><Rect x={scale(q1)} y={25} width={Math.max(0,scale(q3)-scale(q1))} height={50} fill="#f2dec2" stroke="#68334c"/>{box.map((v:number,i:number)=><React.Fragment key={i}><Line x1={scale(v)} x2={scale(v)} y1={i===2?25:35} y2={i===2?75:65} stroke="#68334c"/><SvgText x={scale(v)} y={95} fontSize={11} textAnchor="middle">{String(v)}</SvgText></React.Fragment>)}</>;})()}</Svg>}
 <View style={{gap:4}}>{data.map((p:any,i:number)=><Pressable key={i} disabled={props.readOnly||c.readonly||c.response_kind!=='value_read'} accessibilityRole="button" accessibilityLabel={`${p.label}: ${p.value}`} onPress={()=>pick(p.value)}><Text>{p.label}: {p.value}</Text></Pressable>)}</View>
 </View>}
 {c.mode!=='outcome_grid'&&<NumericVisualAnswer key={props.stepKey} config={c} value={props.value||''} onChange={v=>props.onChange?.(v)} disabled={props.readOnly||c.readonly}/>}</ScrollView>;
}
