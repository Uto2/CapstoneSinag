import React,{useEffect,useState} from 'react';
import {View,Text,Pressable,Modal,StyleSheet} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import Calculator from './Calculator';
import api from '../../lib/api';
import {sessionScope,matchesSession} from '../../lib/sessionScope';
import {calculatorAllowed} from '../../lib/visual/calculator';
export default function AssessmentCalculator({questId,attemptId,policy}:{questId:string;attemptId:string;policy?:any}){
 const [open,setOpen]=useState(false),[allowed,setAllowed]=useState(false),[message,setMessage]=useState('Checking teacher permission…');
 useEffect(()=>{
  if(!open)return;const scope=sessionScope();let active=true,expires=Infinity;
  setAllowed(false);setMessage('Checking teacher permission…');
  const current=()=>active&&!!scope.owner&&matchesSession(scope.owner,scope.epoch);
  const key=`@sinag:${scope.owner}:calculator:${questId}`;
  const apply=(p:any)=>{if(!current())return;const yes=calculatorAllowed(p,scope.owner!,questId);expires=Date.parse(p?.valid_until);setAllowed(yes);setMessage(yes?'':'Calculator is disabled for this class or its 5-minute permission lease has expired. Ask your teacher or reconnect.');};
  void (async()=>{try{const {data}=await api.get(`/quests/${questId}/workspace-policy/`,{params:{attempt_id:attemptId},_requireOnline:true,timeout:8000});if(!current())return;apply(data);try{await AsyncStorage.setItem(key,JSON.stringify(data));}catch{}}
   catch(error:any){if(!current())return;if(error.response&&error.response.status<500){apply(null);try{await AsyncStorage.removeItem(key);}catch{}return;}try{const cached=JSON.parse(await AsyncStorage.getItem(key)||'null');apply(calculatorAllowed(cached,scope.owner!,questId)?cached:policy);}catch{apply(null);}}})();
  const timer=setInterval(()=>{if(!current()||Date.now()>=expires){setAllowed(false);setMessage('Permission expired. Close and reopen to refresh.');}},1000);
  return()=>{active=false;clearInterval(timer);};
 },[open,questId,attemptId,policy]);
 return <>
  <View style={styles.barWrap}>
   <Pressable accessibilityRole="button" onPress={()=>setOpen(true)} style={styles.triggerBtn}>
    <Text style={styles.triggerIcon}>🧮</Text>
    <Text style={styles.triggerText}>Calculator · Teacher Permission</Text>
   </Pressable>
  </View>
  <Modal visible={open} transparent animationType="fade" onRequestClose={()=>setOpen(false)}>
   <View style={styles.backdrop}>
    <View style={styles.sheet}>
     {allowed?<Calculator/>:(
      <View style={styles.deniedBox}>
       <Text style={styles.deniedTitle}>Calculator Unavailable</Text>
       <Text accessibilityLiveRegion="polite" style={styles.deniedBody}>{message}</Text>
      </View>
     )}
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
