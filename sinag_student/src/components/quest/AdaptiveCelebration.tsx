import React,{useEffect,useRef} from 'react';
import {Animated,Text,AccessibilityInfo} from 'react-native';
export default function AdaptiveCelebration({result,onUnlock}:{result:{tier_path:string[];terminal_reason:string|null;skipped_direct_items:number;unlocked_skill_ids:string[]};onUnlock?:(ids:string[])=>void}) {
 const opacity=useRef(new Animated.Value(1)).current;
 useEffect(()=>{let live=true;void AccessibilityInfo.isReduceMotionEnabled().then(reduced=>{if(live&&!reduced){opacity.setValue(0);Animated.timing(opacity,{toValue:1,duration:400,useNativeDriver:true}).start();}});if(result.unlocked_skill_ids?.length)onUnlock?.(result.unlocked_skill_ids);return()=>{live=false;opacity.stopAnimation();};},[result,onUnlock,opacity]);
 return <Animated.View style={{opacity,padding:16,borderRadius:16,backgroundColor:'#fff4db',marginBottom:16}} accessibilityLiveRegion="polite"><Text style={{fontWeight:'700',fontSize:18}}>{result.terminal_reason==='fast_track'?'Fast-Track confirmed':'Adaptive run complete'}</Text><Text>{result.tier_path.join(' → ')}</Text>{result.terminal_reason==='fast_track'&&<Text>{result.skipped_direct_items} questions skipped · {result.unlocked_skill_ids?.length||0} prerequisite paths unlocked</Text>}</Animated.View>;
}
