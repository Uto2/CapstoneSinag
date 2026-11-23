import React, { useEffect, useRef } from 'react';
import {
  Animated,
  Easing,
  Image,
  ImageBackground,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { StatusBar } from 'expo-status-bar';
import Svg, { Circle, Line } from 'react-native-svg';

const RAY_ANGLES = [0, 30, 60, 90, 120, 150, 180, 210, 240, 270, 300, 330];

type AppSplashProps = {
  exiting?: boolean;
  onExitComplete?: () => void;
};

export default function AppSplash({ exiting = false, onExitComplete }: AppSplashProps) {
  const overlayOpacity = useRef(new Animated.Value(1)).current;
  const overlayScale = useRef(new Animated.Value(1)).current;

  const emblemScale = useRef(new Animated.Value(0.62)).current;
  const emblemOpacity = useRef(new Animated.Value(0)).current;
  const emblemTranslateY = useRef(new Animated.Value(22)).current;
  const emblemFloat = useRef(new Animated.Value(0)).current;

  const wordmarkOpacity = useRef(new Animated.Value(0)).current;
  const wordmarkTranslateY = useRef(new Animated.Value(16)).current;
  const wordmarkScale = useRef(new Animated.Value(0.94)).current;

  const footerOpacity = useRef(new Animated.Value(0)).current;
  const raysSpin = useRef(new Animated.Value(0)).current;
  const auraPulse = useRef(new Animated.Value(0)).current;
  const auraPulseDelayed = useRef(new Animated.Value(0)).current;

  const dot1 = useRef(new Animated.Value(0)).current;
  const dot2 = useRef(new Animated.Value(0)).current;
  const dot3 = useRef(new Animated.Value(0)).current;

  const exitStartedRef = useRef(false);

  useEffect(() => {
    const entranceAnim = Animated.parallel([
      Animated.spring(emblemScale, {
        toValue: 1,
        tension: 56,
        friction: 7,
        useNativeDriver: true,
      }),
      Animated.timing(emblemOpacity, {
        toValue: 1,
        duration: 420,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
      Animated.spring(emblemTranslateY, {
        toValue: 0,
        tension: 56,
        friction: 8,
        useNativeDriver: true,
      }),
      Animated.sequence([
        Animated.delay(240),
        Animated.parallel([
          Animated.timing(wordmarkOpacity, {
            toValue: 1,
            duration: 460,
            easing: Easing.out(Easing.cubic),
            useNativeDriver: true,
          }),
          Animated.timing(wordmarkTranslateY, {
            toValue: 0,
            duration: 480,
            easing: Easing.out(Easing.back(1.25)),
            useNativeDriver: true,
          }),
          Animated.timing(wordmarkScale, {
            toValue: 1,
            duration: 460,
            easing: Easing.out(Easing.cubic),
            useNativeDriver: true,
          }),
        ]),
      ]),
      Animated.sequence([
        Animated.delay(460),
        Animated.timing(footerOpacity, {
          toValue: 1,
          duration: 380,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: true,
        }),
      ]),
    ]);

    const floatLoop = Animated.loop(
      Animated.sequence([
        Animated.timing(emblemFloat, {
          toValue: 1,
          duration: 1400,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
        Animated.timing(emblemFloat, {
          toValue: 0,
          duration: 1400,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
      ])
    );

    const spinLoop = Animated.loop(
      Animated.timing(raysSpin, {
        toValue: 1,
        duration: 18000,
        easing: Easing.linear,
        useNativeDriver: true,
      })
    );

    const pulseLoop = Animated.loop(
      Animated.timing(auraPulse, {
        toValue: 1,
        duration: 2100,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      })
    );

    const pulseDelayedLoop = Animated.loop(
      Animated.sequence([
        Animated.delay(1050),
        Animated.timing(auraPulseDelayed, {
          toValue: 1,
          duration: 2100,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: true,
        }),
      ])
    );

    const makeDotLoop = (val: Animated.Value, delay: number) =>
      Animated.loop(
        Animated.sequence([
          Animated.delay(delay),
          Animated.timing(val, {
            toValue: 1,
            duration: 340,
            easing: Easing.out(Easing.sin),
            useNativeDriver: true,
          }),
          Animated.timing(val, {
            toValue: 0,
            duration: 340,
            easing: Easing.in(Easing.sin),
            useNativeDriver: true,
          }),
          Animated.delay(Math.max(0, 420 - delay)),
        ])
      );

    const d1 = makeDotLoop(dot1, 0);
    const d2 = makeDotLoop(dot2, 140);
    const d3 = makeDotLoop(dot3, 280);

    entranceAnim.start();
    floatLoop.start();
    spinLoop.start();
    pulseLoop.start();
    pulseDelayedLoop.start();
    d1.start();
    d2.start();
    d3.start();

    return () => {
      entranceAnim.stop();
      floatLoop.stop();
      spinLoop.stop();
      pulseLoop.stop();
      pulseDelayedLoop.stop();
      d1.stop();
      d2.stop();
      d3.stop();
    };
  }, [
    auraPulse,
    auraPulseDelayed,
    dot1,
    dot2,
    dot3,
    emblemFloat,
    emblemOpacity,
    emblemScale,
    emblemTranslateY,
    footerOpacity,
    raysSpin,
    wordmarkOpacity,
    wordmarkScale,
    wordmarkTranslateY,
  ]);

  useEffect(() => {
    if (!exiting || exitStartedRef.current) return;
    exitStartedRef.current = true;
    Animated.parallel([
      Animated.timing(overlayOpacity, {
        toValue: 0,
        duration: 340,
        easing: Easing.inOut(Easing.cubic),
        useNativeDriver: true,
      }),
      Animated.timing(overlayScale, {
        toValue: 1.06,
        duration: 340,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
    ]).start(({ finished }) => {
      if (finished) onExitComplete?.();
    });
  }, [exiting, onExitComplete, overlayOpacity, overlayScale]);

  const spinDeg = raysSpin.interpolate({
    inputRange: [0, 1],
    outputRange: ['0deg', '360deg'],
  });

  const floatY = emblemFloat.interpolate({
    inputRange: [0, 1],
    outputRange: [0, -6],
  });

  const floatScale = emblemFloat.interpolate({
    inputRange: [0, 1],
    outputRange: [1, 1.035],
  });

  const aura1Scale = auraPulse.interpolate({
    inputRange: [0, 1],
    outputRange: [0.85, 1.52],
  });
  const aura1Opacity = auraPulse.interpolate({
    inputRange: [0, 0.25, 1],
    outputRange: [0, 0.42, 0],
  });

  const aura2Scale = auraPulseDelayed.interpolate({
    inputRange: [0, 1],
    outputRange: [0.85, 1.52],
  });
  const aura2Opacity = auraPulseDelayed.interpolate({
    inputRange: [0, 0.25, 1],
    outputRange: [0, 0.34, 0],
  });

  const dotStyle = (val: Animated.Value) => ({
    opacity: val.interpolate({ inputRange: [0, 1], outputRange: [0.35, 1] }),
    transform: [
      { translateY: val.interpolate({ inputRange: [0, 1], outputRange: [0, -5] }) },
      { scale: val.interpolate({ inputRange: [0, 1], outputRange: [0.88, 1.18] }) },
    ],
  });

  return (
    <Animated.View
      pointerEvents={exiting ? 'none' : 'auto'}
      style={[
        styles.root,
        {
          opacity: overlayOpacity,
          transform: [{ scale: overlayScale }],
        },
      ]}
    >
      <ImageBackground
        source={require('../../assets/images/sinag-splash-background.png')}
        resizeMode="cover"
        style={styles.background}
      >
        <StatusBar style="dark" />
        <View style={styles.brand}>
          <View style={styles.emblemStage}>
            <Animated.View
              pointerEvents="none"
              style={[
                styles.auraRing,
                { opacity: aura1Opacity, transform: [{ scale: aura1Scale }] },
              ]}
            />
            <Animated.View
              pointerEvents="none"
              style={[
                styles.auraRing,
                { opacity: aura2Opacity, transform: [{ scale: aura2Scale }] },
              ]}
            />
            <Animated.View
              pointerEvents="none"
              style={[
                styles.raysWrap,
                { opacity: emblemOpacity, transform: [{ rotate: spinDeg }] },
              ]}
            >
              <Svg width={240} height={240} viewBox="0 0 240 240">
                <Circle
                  cx={120}
                  cy={120}
                  r={88}
                  fill="none"
                  stroke="rgba(255, 255, 255, 0.32)"
                  strokeWidth={1.5}
                  strokeDasharray="6 8"
                />
                {RAY_ANGLES.map((deg) => (
                  <Line
                    key={deg}
                    x1={120}
                    y1={120}
                    x2={120}
                    y2={12}
                    stroke={
                      deg % 60 === 0
                        ? 'rgba(255, 255, 255, 0.55)'
                        : 'rgba(255, 245, 210, 0.35)'
                    }
                    strokeWidth={deg % 60 === 0 ? 3 : 1.8}
                    strokeLinecap="round"
                    transform={`rotate(${deg} 120 120)`}
                  />
                ))}
              </Svg>
            </Animated.View>

            <Animated.View
              style={[
                styles.emblemShadowWrap,
                {
                  opacity: emblemOpacity,
                  transform: [
                    { translateY: emblemTranslateY },
                    { translateY: floatY },
                    { scale: emblemScale },
                    { scale: floatScale },
                  ],
                },
              ]}
            >
              <Image
                source={require('../../assets/images/sinag-icon-emblem.png')}
                resizeMode="contain"
                style={styles.emblem}
                accessibilityLabel="SINAG Logo"
              />
            </Animated.View>
          </View>

          <Animated.View
            style={[
              styles.wordmarkWrap,
              {
                opacity: wordmarkOpacity,
                transform: [
                  { translateY: wordmarkTranslateY },
                  { scale: wordmarkScale },
                ],
              },
            ]}
          >
            <Image
              source={require('../../assets/images/sinag-wordmark.png')}
              resizeMode="contain"
              style={styles.wordmark}
              accessibilityLabel="SINAG Learning"
            />
          </Animated.View>

          <Animated.View style={[styles.footerWrap, { opacity: footerOpacity }]}>
            <View style={styles.dotsRow} accessibilityLabel="Loading SINAG">
              <Animated.View style={[styles.dot, dotStyle(dot1)]} />
              <Animated.View style={[styles.dot, dotStyle(dot2)]} />
              <Animated.View style={[styles.dot, dotStyle(dot3)]} />
            </View>
            <Text style={styles.loadingText}>Adaptive Math Learning</Text>
          </Animated.View>
        </View>
      </ImageBackground>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
  background: {
    flex: 1,
    backgroundColor: '#FFD85A',
    alignItems: 'center',
    justifyContent: 'center',
  },
  brand: {
    width: '100%',
    alignItems: 'center',
    paddingHorizontal: 28,
    transform: [{ translateY: -12 }],
  },
  emblemStage: {
    width: 240,
    height: 196,
    alignItems: 'center',
    justifyContent: 'center',
  },
  auraRing: {
    position: 'absolute',
    width: 146,
    height: 146,
    borderRadius: 73,
    borderWidth: 2,
    borderColor: 'rgba(255, 255, 255, 0.78)',
    backgroundColor: 'rgba(255, 248, 220, 0.16)',
  },
  raysWrap: {
    position: 'absolute',
    width: 240,
    height: 240,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emblemShadowWrap: {
    width: 136,
    height: 136,
    borderRadius: 28,
    shadowColor: '#8B3E0A',
    shadowOffset: { width: 0, height: 12 },
    shadowOpacity: 0.28,
    shadowRadius: 20,
    elevation: 10,
  },
  emblem: {
    width: 136,
    height: 136,
    borderRadius: 26,
  },
  wordmarkWrap: {
    marginTop: 6,
    alignItems: 'center',
  },
  wordmark: {
    width: 210,
    height: 82,
  },
  footerWrap: {
    marginTop: 22,
    alignItems: 'center',
  },
  dotsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
    height: 18,
  },
  dot: {
    width: 9,
    height: 9,
    borderRadius: 5,
    backgroundColor: '#58233A',
  },
  loadingText: {
    color: '#58233A',
    fontSize: 13,
    fontWeight: '700',
    letterSpacing: 0.6,
    marginTop: 10,
    opacity: 0.88,
  },
});
