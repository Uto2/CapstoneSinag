import React, { useEffect } from 'react';
import { View, Text, TouchableOpacity, ScrollView } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { MaterialIcons, FontAwesome5 } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import Animated, { useSharedValue, useAnimatedStyle, withTiming, withDelay, Easing, withRepeat, withSequence } from 'react-native-reanimated';

export default function VictoryScreen() {
  const router = useRouter();
  
  const progressWidth = useSharedValue(0);
  const glowOpacity = useSharedValue(0.5);

  useEffect(() => {
    progressWidth.value = withDelay(500, withTiming(85, { duration: 1500, easing: Easing.out(Easing.exp) }));
    
    glowOpacity.value = withRepeat(
      withSequence(
        withTiming(1, { duration: 1000 }),
        withTiming(0.5, { duration: 1000 })
      ),
      -1,
      true
    );
  }, []);

  const animatedProgressStyle = useAnimatedStyle(() => {
    return {
      width: `${progressWidth.value}%`,
    };
  });

  const animatedGlowStyle = useAnimatedStyle(() => {
    return {
      opacity: glowOpacity.value,
    };
  });

  return (
    <SafeAreaView className="flex-1 bg-[#130F24] relative">
      
      {/* Background decorations */}
      <View pointerEvents="none" className="absolute top-[-10%] left-[-10%] w-64 h-64 bg-[#493062] rounded-full opacity-20 blur-3xl z-0" />
      <View pointerEvents="none" className="absolute bottom-[-10%] right-[-10%] w-72 h-72 bg-[#B991F1] rounded-full opacity-10 blur-3xl z-0" />

      <ScrollView className="flex-1 px-5 pt-8 z-10" contentContainerStyle={{ paddingBottom: 100 }}>
        
        {/* Header */}
        <View className="items-center mb-10">
          <View className="w-16 h-16 rounded-full bg-[#493062] items-center justify-center mb-4 shadow-sm">
            <MaterialIcons name="stars" size={40} color="#C5A5F3" />
          </View>
          <Text className="text-3xl font-black text-[#C5A5F3] uppercase tracking-tighter mb-2 text-center">
            Quest Complete
          </Text>
          <Text className="text-lg text-[#D0C4DF] text-center">
            Outstanding work! You've mastered this challenge.
          </Text>
        </View>

        {/* Badge Unlocked Card */}
        <Animated.View style={[animatedGlowStyle]} className="bg-[#21192F] p-8 rounded-3xl items-center border border-[#9F71D3] shadow-lg shadow-[#7844B5] mb-6 overflow-hidden relative">
          <View className="absolute top-0 w-full h-1 bg-[#7844B5] opacity-50" />
          <Text className="text-[#C5A5F3] font-bold tracking-widest uppercase mb-6 text-xs">New Badge Unlocked</Text>
          
          <View className="w-32 h-32 rounded-full bg-[#493062] items-center justify-center border-4 border-[#C5A5F3] shadow-xl mb-4">
            <FontAwesome5 name="square-root-alt" size={48} color="#C5A5F3" />
          </View>
          
          <Text className="text-2xl font-black text-[#F2EAFD] text-center">Equation Master</Text>
        </Animated.View>

        {/* Stats Flex Row */}
        <View className="flex-row gap-4 mb-6">
          {/* XP Card */}
          <View className="flex-1 bg-[#21192F] p-5 rounded-2xl border border-[#3C2D50] items-center justify-center shadow-sm">
            <MaterialIcons name="local-fire-department" size={32} color="#E9CD83" className="mb-2" />
            <Text className="text-[#D0C4DF] text-xs font-bold uppercase tracking-widest mb-3">Experience</Text>
            <View className="bg-[#493B26] px-4 py-2 rounded-full border border-[#675332]">
              <Text className="text-on-primary font-bold text-sm">+150 XP Earned</Text>
            </View>
          </View>
        </View>

        {/* Mastery Progress Card */}
        <View className="w-full bg-[#21192F] p-6 rounded-2xl border border-[#3C2D50] shadow-sm mb-8">
          <View className="flex-row justify-between items-end mb-4">
            <View>
              <Text className="text-[#D0C4DF] text-xs font-bold uppercase tracking-widest mb-1">Skill Mastery</Text>
              <Text className="text-lg font-black text-[#F2EAFD]">Linear Equations</Text>
            </View>
            <Text className="text-3xl font-black text-[#C5A5F3]">85%</Text>
          </View>
          <View className="w-full h-4 bg-[#3C2D50] rounded-full overflow-hidden">
            <Animated.View style={animatedProgressStyle} className="h-full bg-[#7844B5] rounded-full shadow-sm shadow-[#7844B5]" />
          </View>
        </View>

      </ScrollView>

      {/* Action Footer */}
      <View className="absolute bottom-0 w-full p-5 bg-transparent justify-center items-center pb-8 z-20">
        <TouchableOpacity 
          className="w-full bg-[#7844B5] py-4 rounded-full flex-row justify-center items-center shadow-lg"
          onPress={() => router.replace('/quest/analytics')}
        >
          <Text className="text-white font-bold text-lg mr-2 uppercase tracking-widest">View Analytics</Text>
          <MaterialIcons name="insights" size={24} color="#ffffff" />
        </TouchableOpacity>
        
        <TouchableOpacity 
          className="w-full py-4 mt-2 rounded-full flex-row justify-center items-center"
          onPress={() => router.replace('/(tabs)' as any)}
        >
          <Text className="text-[#D0C4DF] font-bold text-sm uppercase tracking-widest">Return to Dashboard</Text>
        </TouchableOpacity>
      </View>
    </SafeAreaView>
  );
}
