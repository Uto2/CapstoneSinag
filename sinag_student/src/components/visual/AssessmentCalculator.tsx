import React,{useEffect,useState} from 'react';
import {View,Text,Pressable,Modal,StyleSheet} from 'react-native';
import Calculator,{getSavedCalculatorState,hydrateCalculatorState,subscribeCalculatorState} from './Calculator';
export default function AssessmentCalculator({questId,attemptId,policy}:{questId:string;attemptId:string;policy?:any}){
 const scopeId=attemptId?`quiz:${questId}:${attemptId}`:'';
 const [open,setOpen]=useState(false);
 const [saved,setSaved]=useState(()=>getSavedCalculatorState(scopeId));
 useEffect(()=>{
  let active=true;
  if(!scopeId){setSaved({expression:'',result:'0'});return;}
  void hydrateCalculatorState(scopeId).then(state=>{if(active)setSaved(state);});
  return subscribeCalculatorState(()=>{if(active)setSaved(getSavedCalculatorState(scopeId));});
 },[scopeId]);
 const preview=saved.result&&saved.result!=='0'&&saved.result.length<=18?`= ${saved.result}`:saved.expression?saved.expression.slice(-18):'';
 return <>
  <View style={styles.barWrap}>
   <Pressable accessibilityRole="button" onPress={()=>setOpen(true)} style={styles.triggerBtn}>
    <Text style={styles.triggerIcon}>🧮</Text>
    <Text style={styles.triggerText} numberOfLines={1}>
     {preview?`Calculator  ·  ${preview}`:'Calculator'}
    </Text>
   </Pressable>
  </View>
  <Modal visible={open} transparent animationType="fade" onRequestClose={()=>setOpen(false)}>
   <View style={styles.backdrop}>
    <View style={styles.sheet}>
     <Calculator scopeId={scopeId||undefined}/>
     <Pressable accessibilityRole="button" onPress={()=>setOpen(false)} style={styles.closeBtn}>
      <Text style={styles.closeBtnText}>Close Calculator</Text>
     </Pressable>
    </View>
   </View>
  </Modal>
 </>;
}
const styles=StyleSheet.create({
 barWrap:{paddingHorizontal:16,paddingVertical:6,backgroundColor:'rgba(255, 250, 235, 0.96)',borderTopWidth:1,borderColor:'#E9BC58'},
 triggerBtn:{flexDirection:'row',alignItems:'center',justifyContent:'center',gap:8,paddingVertical:10,paddingHorizontal:14,minHeight:44,borderRadius:12,backgroundColor:'#FFF6E5',borderWidth:1.5,borderColor:'#E9BC58'},
 triggerIcon:{fontSize:16},
 triggerText:{color:'#7A304A',fontWeight:'800',fontSize:13},
 backdrop:{flex:1,justifyContent:'center',padding:18,backgroundColor:'rgba(28, 25, 23, 0.55)'},
 sheet:{padding:16,borderRadius:22,backgroundColor:'#FFF4DD',borderWidth:2,borderColor:'#E9BC58',gap:12},
 deniedBox:{padding:16,borderRadius:16,backgroundColor:'#FFFDF8',borderWidth:1.5,borderColor:'#E9BC58',gap:6},
 deniedTitle:{fontSize:16,fontWeight:'900',color:'#3D2230'},
 deniedBody:{fontSize:13,fontWeight:'600',color:'#6E5A4F',lineHeight:19},
 closeBtn:{paddingVertical:13,minHeight:46,borderRadius:14,backgroundColor:'#7A304A',alignItems:'center',justifyContent:'center'},
 closeBtnText:{color:'#FFFFFF',fontWeight:'900',fontSize:14},
});
