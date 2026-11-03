import React,{useState} from 'react';
import {View,Text,TextInput,Pressable,StyleSheet} from 'react-native';
import {calculate} from '../../lib/visual/calculator';
const KEYS=[
 ['7','8','9','/','sqrt('],
 ['4','5','6','*','^'],
 ['1','2','3','-','('],
 ['0','.','%','+',')'],
];
export default function Calculator(){
 const [expression,setExpression]=useState(''),[result,setResult]=useState('');
 const append=(token:string)=>{setExpression(prev=>(prev+token).slice(0,128));setResult('');};
 const runCalc=()=>{try{setResult(String(calculate(expression)));}catch(e:any){setResult(e.message);}};
 return <View style={styles.card}>
  <View style={styles.headerRow}>
   <View>
    <Text style={styles.eyebrow}>BOUNDED ARITHMETIC HELPER</Text>
    <Text style={styles.title}>Scientific Calculator</Text>
   </View>
   <View style={styles.privatePill}><Text style={styles.privatePillText}>PRIVATE</Text></View>
  </View>
  <Text style={styles.note}>Private working only. Results are never submitted as answers.</Text>
  <View style={styles.displayBox}>
   <TextInput accessibilityLabel="Calculator expression" value={expression} maxLength={128} onChangeText={v=>{setExpression(v);setResult('');}} autoCapitalize="none" autoCorrect={false} placeholder="e.g. (3 + 5) / 2 or sqrt(81)" placeholderTextColor="#9A8478" style={styles.input}/>
   {!!result&&<Text accessibilityLiveRegion="polite" selectable style={styles.result}>= {result}</Text>}
  </View>
  <View style={styles.keypad}>
   {KEYS.map((row,rIdx)=>(
    <View key={rIdx} style={styles.keyRow}>
     {row.map(k=>(
      <Pressable key={k} accessibilityRole="button" onPress={()=>append(k)} style={[styles.keyBtn,['/','*','-','+','^','sqrt(','(',')','%'].includes(k)&&styles.keyBtnOp]}>
       <Text style={[styles.keyText,['/','*','-','+','^','sqrt(','(',')','%'].includes(k)&&styles.keyTextOp]}>{k==='sqrt('?'√(':k}</Text>
      </Pressable>
     ))}
    </View>
   ))}
  </View>
  <View style={styles.actionRow}>
   <Pressable accessibilityRole="button" onPress={runCalc} style={[styles.button,styles.calcBtn]}><Text style={styles.calcBtnText}>Calculate</Text></Pressable>
   <Pressable accessibilityRole="button" onPress={()=>{setExpression(prev=>prev.slice(0,-1));setResult('');}} style={styles.button}><Text style={styles.title}>⌫</Text></Pressable>
   <Pressable accessibilityRole="button" onPress={()=>{setExpression('');setResult('');}} style={styles.button}><Text style={styles.title}>Clear</Text></Pressable>
  </View>
 </View>;
}
const styles=StyleSheet.create({
 card:{padding:16,gap:10,backgroundColor:'#FFFDF8',borderRadius:18,borderWidth:1.5,borderColor:'#E9BC58'},
 headerRow:{flexDirection:'row',alignItems:'center',justifyContent:'space-between'},
 eyebrow:{fontSize:10,fontWeight:'900',color:'#8C4A27',letterSpacing:0.6},
 title:{fontWeight:'900',fontSize:15,color:'#3D2230'},
 privatePill:{paddingHorizontal:9,paddingVertical:4,borderRadius:999,backgroundColor:'#FFE9CF',borderWidth:1,borderColor:'#E9BC58'},
 privatePillText:{fontSize:10,fontWeight:'900',color:'#7A304A'},
 note:{fontSize:12,color:'#6E5A4F',lineHeight:17,fontWeight:'600'},
 displayBox:{backgroundColor:'#FFF6E5',borderRadius:14,borderWidth:1.5,borderColor:'#E9BC58',padding:10,gap:6},
 input:{minHeight:40,fontSize:16,fontWeight:'800',color:'#3D2230'},
 result:{fontSize:22,fontWeight:'900',color:'#7A304A',textAlign:'right'},
 keypad:{gap:6},
 keyRow:{flexDirection:'row',gap:6},
 keyBtn:{flex:1,minHeight:42,borderRadius:10,backgroundColor:'#FFF9EE',borderWidth:1,borderColor:'#EAD7B7',alignItems:'center',justifyContent:'center'},
 keyBtnOp:{backgroundColor:'#FFE9CF',borderColor:'#E9BC58'},
 keyText:{fontSize:15,fontWeight:'800',color:'#3D2230'},
 keyTextOp:{color:'#7A304A',fontWeight:'900'},
 actionRow:{flexDirection:'row',gap:8,marginTop:2},
 button:{backgroundColor:'#FFE9CF',paddingHorizontal:14,paddingVertical:11,borderRadius:12,minHeight:44,alignItems:'center',justifyContent:'center',borderWidth:1,borderColor:'#E9BC58'},
 calcBtn:{flex:1,backgroundColor:'#7A304A',borderColor:'#7A304A'},
 calcBtnText:{color:'#FFFFFF',fontWeight:'900',fontSize:14},
});
