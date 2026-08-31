import React, { useEffect } from 'react';
import { View, Text, TouchableOpacity, ScrollView, StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { MaterialIcons, FontAwesome5 } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import Animated, { useSharedValue, useAnimatedStyle, withTiming, Easing, withDelay } from 'react-native-reanimated';

export default function AnalyticsScreen() {
  const router = useRouter();
  
  const scoreAnimation = useSharedValue(0);
  const masteryWidth1 = useSharedValue(0);
  const masteryWidth2 = useSharedValue(0);

  useEffect(() => {
    scoreAnimation.value = withTiming(1, { duration: 1000, easing: Easing.out(Easing.back(1.5)) });
    masteryWidth1.value = withDelay(500, withTiming(100, { duration: 1000, easing: Easing.out(Easing.exp) }));
    masteryWidth2.value = withDelay(700, withTiming(40, { duration: 1000, easing: Easing.out(Easing.exp) }));
  }, []);

  const animatedScoreStyle = useAnimatedStyle(() => {
    return {
      transform: [{ scale: scoreAnimation.value }],
      opacity: scoreAnimation.value,
    };
  });

  const animatedMastery1 = useAnimatedStyle(() => {
    return { width: `${masteryWidth1.value}%` };
  });

  const animatedMastery2 = useAnimatedStyle(() => {
    return { width: `${masteryWidth2.value}%` };
  });

  return (
    <SafeAreaView className="flex-1 bg-surface-bright">
      
      {/* Header */}
      <View className="flex-row items-center justify-between px-5 pt-4 pb-4 bg-white border-b border-surface-container-highest shadow-sm z-10">
        <TouchableOpacity onPress={() => router.back()} className="p-2 rounded-full bg-surface-container-high">
          <MaterialIcons name="arrow-back" size={24} color="#0061a5" />
        </TouchableOpacity>
        <Text className="text-lg font-bold text-on-surface flex-1 text-center mr-10">Quiz Analytics</Text>
      </View>

      <ScrollView className="flex-1 px-5 pt-8" contentContainerStyle={{ paddingBottom: 120 }}>
        
        {/* Score Section */}
        <Animated.View style={animatedScoreStyle} className="items-center mb-10 bg-white p-8 rounded-3xl border border-surface-container-highest shadow-sm relative overflow-hidden">
          <View className="absolute top-0 right-0 w-32 h-32 bg-primary rounded-bl-full opacity-5" />
          
          <Text className="text-6xl font-black text-primary-container tracking-tighter mb-2">90%</Text>
          <Text className="text-xl font-bold text-on-surface-variant mb-6">18 / 20 Correct</Text>
          
          <View className="flex-row gap-3">
            <View className="bg-tertiary-container px-4 py-2 rounded-full flex-row items-center">
              <MaterialIcons name="bolt" size={16} color="#f96800" />
              <Text className="text-on-primary font-bold ml-1">+150 XP</Text>
            </View>
            <View className="bg-[#4caf50] px-4 py-2 rounded-full flex-row items-center">
              <MaterialIcons name="stars" size={16} color="#ffffff" />
              <Text className="text-white font-bold ml-1">Great Job</Text>
            </View>
          </View>
        </Animated.View>

        {/* Mastered Topics */}
        <View className="bg-white rounded-2xl p-6 border border-surface-variant shadow-sm mb-6">
          <View className="flex-row items-center mb-6">
            <MaterialIcons name="check-circle" size={24} color="#4caf50" className="mr-2" />
            <Text className="text-lg font-bold text-on-surface">Mastered Topics</Text>
          </View>
          
          <View className="mb-4">
            <View className="flex-row justify-between mb-1">
              <Text className="text-on-surface-variant font-bold text-sm">Linear Equations</Text>
              <Text className="text-[#4caf50] font-bold text-sm">100%</Text>
            </View>
            <View className="w-full h-2 bg-surface-container rounded-full overflow-hidden">
              <Animated.View style={animatedMastery1} className="h-full bg-[#4caf50] rounded-full" />
            </View>
          </View>
        </View>

        {/* Areas for Improvement */}
        <View className="bg-white rounded-2xl p-6 border border-surface-variant shadow-sm mb-6">
          <View className="flex-row items-center justify-between mb-6">
            <View className="flex-row items-center">
              <MaterialIcons name="error-outline" size={24} color="#ba1a1a" className="mr-2" />
              <Text className="text-lg font-bold text-on-surface">Needs Practice</Text>
            </View>
          </View>
          
          <View className="mb-4">
            <View className="flex-row justify-between mb-1">
              <Text className="text-on-surface-variant font-bold text-sm">Factoring Quadratics</Text>
              <Text className="text-[#ba1a1a] font-bold text-sm">40%</Text>
            </View>
            <View className="w-full h-2 bg-surface-container rounded-full overflow-hidden">
              <Animated.View style={animatedMastery2} className="h-full bg-[#ba1a1a] rounded-full" />
            </View>
          </View>

          <TouchableOpacity 
            className="w-full mt-4 bg-primary-fixed py-3 rounded-xl flex-row items-center justify-center border border-primary-container"
            onPress={() => router.push('/quest/remedial-sandbox')}
          >
            <MaterialIcons name="auto-awesome" size={20} color="#0061a5" />
            <Text className="text-primary font-bold ml-2">Generate RAG Remedial Review</Text>
          </TouchableOpacity>
        </View>

      </ScrollView>

      {/* Action Footer */}
      <View className="absolute bottom-0 w-full p-5 bg-white border-t border-surface-container-highest shadow-[0_-10px_20px_rgba(0,0,0,0.05)] z-20">
        <TouchableOpacity 
          className="w-full bg-primary py-4 rounded-full flex-row justify-center items-center shadow-lg"
          onPress={() => router.replace('/(tabs)' as any)}
        >
          <Text className="text-white font-bold text-lg mr-2 uppercase tracking-widest">Return to Dashboard</Text>
          <MaterialIcons name="home" size={24} color="#ffffff" />
        </TouchableOpacity>
      </View>
    </SafeAreaView>
  );
}
