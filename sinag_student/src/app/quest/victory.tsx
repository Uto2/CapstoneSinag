import React, { useEffect, useState } from 'react';
import { View, Text, TouchableOpacity, ScrollView, Alert } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { MaterialIcons, FontAwesome5 } from '@expo/vector-icons';
import { useRouter, useLocalSearchParams } from 'expo-router';
import Animated, { useSharedValue, useAnimatedStyle, withTiming, withDelay, Easing, withRepeat, withSequence } from 'react-native-reanimated';
import api from '../../lib/api';

export default function VictoryScreen() {
  const router = useRouter();
  const { questId, completionItemId, failedTopics } = useLocalSearchParams<{ questId: string; completionItemId?: string; failedTopics?: string }>();
  
  const progressWidth = useSharedValue(0);
  const glowOpacity = useSharedValue(0.5);

  const [moduleCompleted, setModuleCompleted] = useState(false);
  const [stats, setStats] = useState({
    skill_name: 'Skill Mastery',
    mastery_percentage: 0,
    xp_earned: 0,
    badge_name: 'Quest Completed'
  });

  useEffect(() => {
    // progressWidth will be animated after data fetch
    
    
    glowOpacity.value = withRepeat(
      withSequence(
        withTiming(1, { duration: 1000 }),
        withTiming(0.5, { duration: 1000 })
      ),
      -1,
      true
    );

    // Fetch dynamic victory stats
    api.get(`/quests/${questId}/victory_stats/`)
      .then(({ data }) => {
        setStats(data);
        progressWidth.value = withDelay(500, withTiming(data.mastery_percentage, { duration: 1500, easing: Easing.out(Easing.exp) }));
      })
      .catch(() => {
        progressWidth.value = withDelay(500, withTiming(85, { duration: 1500, easing: Easing.out(Easing.exp) }));
      });
      
    // If this quest was launched from a curriculum module, mark the item as complete
    if (completionItemId) {
      api.post(`/items/${completionItemId}/complete/`)
        .then(({ data }) => {
          if (data.module_complete) {
            setModuleCompleted(true);
            Alert.alert('🎉 Module Complete!', `You've finished the module and earned a 50 XP bonus!`);
          }
        })
        .catch(() => {
          // Silent failure if network issue, student can just open the module again to trigger it
        });
    }

  }, [completionItemId]);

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
    <SafeAreaView className="flex-1 bg-surface-bright relative">
      
      {/* Background decorations */}
      <View pointerEvents="none" className="absolute top-[-10%] left-[-10%] w-64 h-64 bg-primary-container rounded-full opacity-20 blur-3xl z-0" />
      <View pointerEvents="none" className="absolute bottom-[-10%] right-[-10%] w-72 h-72 bg-secondary rounded-full opacity-10 blur-3xl z-0" />

      <ScrollView className="flex-1 px-5 pt-8 z-10" contentContainerStyle={{ paddingBottom: 40 }}>
        
        {/* Header */}
        <View className="items-center mb-10">
          <View className="w-16 h-16 rounded-full bg-primary-container items-center justify-center mb-4 shadow-sm">
            <MaterialIcons name="stars" size={40} color="#0061a5" />
          </View>
          <Text className="text-3xl font-black text-primary uppercase tracking-tighter mb-2 text-center">
            Quest Complete
          </Text>
          <Text className="text-lg text-on-surface-variant text-center">
            Outstanding work! You've mastered this challenge.
          </Text>
        </View>

        {moduleCompleted && (
          <View className="bg-success-container p-4 rounded-xl border border-success/30 mb-6 flex-row items-center justify-center">
             <MaterialIcons name="emoji-events" size={24} color="#15803d" />
             <Text className="text-on-success-container font-bold ml-2">Module Completed! +50 XP</Text>
          </View>
        )}

        {/* Badge Unlocked Card */}
        <Animated.View style={[animatedGlowStyle]} className="bg-surface-container-lowest p-8 rounded-3xl items-center border border-primary-fixed shadow-lg shadow-primary-container mb-6 overflow-hidden relative">
          <View className="absolute top-0 w-full h-1 bg-primary opacity-50" />
          <Text className="text-primary font-bold tracking-widest uppercase mb-6 text-xs">New Badge Unlocked</Text>
          
          <View className="w-32 h-32 rounded-full bg-primary-fixed items-center justify-center border-4 border-white shadow-xl mb-4">
            <FontAwesome5 name="square-root-alt" size={48} color="#0061a5" />
          </View>
          
          <Text className="text-2xl font-black text-on-surface text-center">{stats.badge_name}</Text>
        </Animated.View>

        {/* Stats Flex Row */}
        <View className="flex-row gap-4 mb-6">
          {/* XP Card */}
          <View className="flex-1 bg-white p-5 rounded-2xl border border-surface-variant items-center justify-center shadow-sm">
            <MaterialIcons name="local-fire-department" size={32} color="#f96800" className="mb-2" />
            <Text className="text-on-surface-variant text-xs font-bold uppercase tracking-widest mb-3">Experience</Text>
            <View className="bg-tertiary-container px-4 py-2 rounded-full border border-tertiary-container">
              <Text className="text-on-tertiary-container font-bold text-sm">+{stats.xp_earned} XP Earned</Text>
            </View>
          </View>
        </View>

        {/* Mastery Progress Card */}
        <View className="w-full bg-white p-6 rounded-2xl border border-surface-variant shadow-sm mb-8">
          <View className="flex-row justify-between items-end mb-4">
            <View>
              <Text className="text-on-surface-variant text-xs font-bold uppercase tracking-widest mb-1">Skill Mastery</Text>
              <Text className="text-lg font-black text-on-surface">{stats.skill_name}</Text>
            </View>
            <Text className="text-3xl font-black text-primary">{stats.mastery_percentage}%</Text>
          </View>
          <View className="w-full h-4 bg-surface-container-highest rounded-full overflow-hidden">
            <Animated.View style={animatedProgressStyle} className="h-full bg-primary rounded-full shadow-sm shadow-primary" />
          </View>
        </View>

      </ScrollView>

      {/* Action Footer */}
      <View className="w-full p-5 bg-surface-bright border-t border-surface-container-highest pb-8">
        
        {failedTopics && failedTopics.length > 0 && (
          <TouchableOpacity 
            className="w-full bg-amber-500 py-4 rounded-full flex-row justify-center items-center shadow-lg shadow-amber-500/30 mb-3"
            onPress={() => router.push({ pathname: '/quest/remedial-sandbox', params: { problemText: failedTopics } } as any)}
          >
            <Text className="text-white font-bold text-lg mr-2 uppercase tracking-widest">AI Targeted Review</Text>
            <MaterialIcons name="auto-awesome" size={24} color="#ffffff" />
          </TouchableOpacity>
        )}

        <TouchableOpacity 
          className="w-full bg-primary py-4 rounded-full flex-row justify-center items-center shadow-lg shadow-primary/30"
          onPress={() => router.replace('/quest/analytics')}
        >
          <Text className="text-white font-bold text-lg mr-2 uppercase tracking-widest">View Analytics</Text>
          <MaterialIcons name="insights" size={24} color="#ffffff" />
        </TouchableOpacity>
        
        <TouchableOpacity 
          className="w-full py-4 mt-2 rounded-full flex-row justify-center items-center bg-surface-container-highest"
          onPress={() => {
            if (completionItemId) {
              // Go back to the module detail screen
              router.back();
            } else {
              router.replace('/(tabs)' as any);
            }
          }}
        >
          <Text className="text-on-surface font-bold text-sm uppercase tracking-widest">
            {completionItemId ? 'Return to Module' : 'Return to Dashboard'}
          </Text>
        </TouchableOpacity>
      </View>
    </SafeAreaView>
  );
}
