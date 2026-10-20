import React, { useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, AppState, Easing, Image, View } from 'react-native';

const artwork = require('../../assets/images/avatar-border-music-v1.png');

export default function AnimatedMusicFrame({ size }: { size: number }) {
  const progress = useRef(new Animated.Value(0)).current;
  const [reduceMotion, setReduceMotion] = useState(true);
  const [active, setActive] = useState(AppState.currentState === 'active');
  useEffect(() => {
    let mounted = true;
    void AccessibilityInfo.isReduceMotionEnabled().then(value => { if (mounted) setReduceMotion(value); });
    const motion = AccessibilityInfo.addEventListener('reduceMotionChanged', setReduceMotion);
    const app = AppState.addEventListener('change', state => setActive(state === 'active'));
    return () => { mounted = false; motion.remove(); app.remove(); };
  }, []);
  useEffect(() => {
    if (reduceMotion || !active) { progress.setValue(0); return; }
    const animation = Animated.loop(Animated.sequence([
      Animated.timing(progress, { toValue: 1, duration: 2200, easing: Easing.inOut(Easing.sin), useNativeDriver: true, isInteraction: false }),
      Animated.timing(progress, { toValue: 0, duration: 2200, easing: Easing.inOut(Easing.sin), useNativeDriver: true, isInteraction: false }),
    ]));
    animation.start();
    return () => animation.stop();
  }, [active, reduceMotion, progress]);
  return <View pointerEvents="none" accessible={false} style={{ width: size, height: size }}>
    <Animated.View style={{ width: size, height: size, transform: [{ rotate: progress.interpolate({ inputRange: [0, 1], outputRange: ['-2deg', '2deg'] }) }] }}>
      <Image source={artwork} resizeMode="contain" style={{ width: size, height: size }} />
      {!reduceMotion && <Animated.Image source={artwork} resizeMode="contain" style={{ position: 'absolute', width: size, height: size, opacity: progress.interpolate({ inputRange: [0, 1], outputRange: [0, 0.25] }), transform: [{ scale: 1.025 }] }} />}
    </Animated.View>
    {!reduceMotion && [{ x: 0.14, y: 0.25 }, { x: 0.84, y: 0.32 }, { x: 0.72, y: 0.83 }].map((point, index) => <Animated.Text key={index} style={{ position: 'absolute', left: size * point.x, top: size * point.y, color: index === 1 ? '#FFB1F1' : '#9CFFFF', fontSize: Math.max(7, size * 0.10), opacity: progress.interpolate({ inputRange: [0, 1], outputRange: index === 1 ? [1, 0.25] : [0.25, 1] }), transform: [{ translateY: progress.interpolate({ inputRange: [0, 1], outputRange: [0, -size * 0.04] }) }] }}>✦</Animated.Text>)}
  </View>;
}
