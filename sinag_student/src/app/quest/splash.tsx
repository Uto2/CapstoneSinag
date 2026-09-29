import React, { useCallback, useState } from 'react';
import { View, Text, TouchableOpacity, ScrollView, ActivityIndicator } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { MaterialIcons } from '@expo/vector-icons';
import { useLocalSearchParams, useRouter, useFocusEffect } from 'expo-router';
import api from '../../lib/api';

type QuestDetail = {
  id: string;
  name: string;
  skill_name: string;
  problems: any[];
};

export default function QuizSplashScreen() {
  const router = useRouter();
  const { questId, completionItemId } = useLocalSearchParams<{ questId: string; completionItemId?: string }>();
  
  const [quest, setQuest] = useState<QuestDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    if (!questId) {
      setError('No quest ID provided.');
      setLoading(false);
      return;
    }
    try {
      const { data } = await api.get<QuestDetail>(`/quests/${questId}/`);
      setQuest(data);
    } catch (e: any) {
      setError('Failed to load quest details.');
    } finally {
      setLoading(false);
    }
  }, [questId]);

  useFocusEffect(useCallback(() => { load(); }, [load]));

  if (loading) {
    return (
      <SafeAreaView className="flex-1 bg-surface-bright items-center justify-center">
        <ActivityIndicator size="large" color="#0061a5" />
        <Text className="mt-4 text-on-surface-variant">Loading Quest...</Text>
      </SafeAreaView>
    );
  }

  if (error || !quest) {
    return (
      <SafeAreaView className="flex-1 bg-surface-bright items-center justify-center p-5">
        <MaterialIcons name="error-outline" size={64} color="#cbd5e1" />
        <Text className="text-lg font-bold text-on-surface text-center mt-4">{error}</Text>
        <TouchableOpacity 
          className="mt-6 bg-primary px-6 py-3 rounded-full"
          onPress={() => router.back()}
        >
          <Text className="text-white font-bold">Go Back</Text>
        </TouchableOpacity>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView className="flex-1 bg-surface-bright">
      
      {/* Header */}
      <View className="flex-row items-center justify-between px-5 pt-4 pb-4">
        <TouchableOpacity onPress={() => router.back()} className="p-2 -ml-2">
          <MaterialIcons name="close" size={28} color="#707884" />
        </TouchableOpacity>
        <Text className="text-xl font-black text-primary tracking-tighter">SINAG</Text>
        <View className="w-10" />
      </View>

      <ScrollView className="flex-1 px-5 pt-10" contentContainerStyle={{ paddingBottom: 120 }} showsVerticalScrollIndicator={false}>
        
        {/* Title Section */}
        <View className="items-center mb-8">
          <View className="w-20 h-20 rounded-full bg-primary-container items-center justify-center mb-4 shadow-sm border border-primary/20">
            <MaterialIcons name="sports-esports" size={40} color="#0061a5" />
          </View>
          <Text className="text-3xl font-black text-on-surface text-center mb-2 tracking-tighter">{quest.name}</Text>
          <Text className="text-xl font-bold text-primary">{quest.skill_name || 'Quest'}</Text>
        </View>

        {/* Info Card */}
        <View className="bg-white rounded-2xl p-6 border border-surface-variant shadow-sm mb-8 relative overflow-hidden">
          <Text className="text-xl font-bold text-on-surface mb-6 border-b border-surface-variant pb-3">Quest Details</Text>
          
          <View className="flex-row gap-4 mb-6">
            <View className="flex-1 bg-surface-container-lowest p-4 rounded-xl border border-surface-variant items-center justify-center shadow-sm">
              <MaterialIcons name="format-list-numbered" size={32} color="#0061a5" className="mb-2" />
              <Text className="text-2xl font-black text-on-surface">{quest.problems.length}</Text>
              <Text className="text-sm font-bold text-on-surface-variant">Problems</Text>
            </View>
            <View className="flex-1 bg-surface-container-lowest p-4 rounded-xl border border-surface-variant items-center justify-center shadow-sm">
              <MaterialIcons name="stars" size={32} color="#f96800" className="mb-2" />
              <Text className="text-2xl font-black text-on-surface">XP</Text>
              <Text className="text-sm font-bold text-on-surface-variant">Rewards</Text>
            </View>
          </View>

          {/* Warning */}
          <View className="flex-row items-start gap-3 p-4 bg-primary-container/30 rounded-xl border border-primary/30">
            <MaterialIcons name="info" size={24} color="#0061a5" />
            <View className="flex-1">
              <Text className="font-bold text-base text-on-surface mb-1">Adaptive Learning</Text>
              <Text className="text-sm text-on-surface-variant leading-5">The AI will provide step-by-step scaffolds if you get stuck.</Text>
            </View>
          </View>
        </View>

        {/* Checklist */}
        <View className="px-2 mb-8">
          <Text className="font-bold text-sm text-on-surface-variant uppercase tracking-widest mb-4">What to expect</Text>
          
          <View className="space-y-4 gap-4">
            <View className="flex-row items-center gap-3">
              <View className="w-6 h-6 rounded-full bg-primary-container items-center justify-center">
                <MaterialIcons name="check" size={16} color="#0061a5" />
              </View>
              <Text className="text-on-surface text-base">Earn XP for correct answers.</Text>
            </View>
            <View className="flex-row items-center gap-3">
              <View className="w-6 h-6 rounded-full bg-primary-container items-center justify-center">
                <MaterialIcons name="check" size={16} color="#0061a5" />
              </View>
              <Text className="text-on-surface text-base">Complete the quest to unlock the next module.</Text>
            </View>
          </View>
        </View>

      </ScrollView>

      {/* Bottom Action */}
      <View className="absolute bottom-0 w-full px-5 py-6 bg-surface-bright border-t border-surface-container-highest">
        <TouchableOpacity 
          className="w-full bg-primary py-4 rounded-full flex-row items-center justify-center shadow-lg shadow-primary/30"
          onPress={() => router.replace({
            pathname: '/quest/quiz',
            params: { questId, completionItemId }
          } as any)}
        >
          <Text className="text-white font-bold text-xl tracking-widest mr-2 uppercase">Start Quest</Text>
          <MaterialIcons name="play-arrow" size={24} color="white" />
        </TouchableOpacity>
      </View>

    </SafeAreaView>
  );
}
