import React, { useCallback, useState } from 'react';
import { ActivityIndicator, RefreshControl, ScrollView, Text, TouchableOpacity, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { MaterialIcons } from '@expo/vector-icons';
import { useFocusEffect, useRouter } from 'expo-router';
import api from '../lib/api';

type Ranking = {
  user_id: string;
  rank: number;
  first_name: string;
  last_name: string;
  username: string;
  xp: number;
  is_me: boolean;
};

type LeaderboardResponse = {
  class_id: string;
  class_name: string;
  rankings: Ranking[];
};

export default function LeaderboardScreen() {
  const router = useRouter();
  const [leaderboard, setLeaderboard] = useState<LeaderboardResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');

  const loadLeaderboard = useCallback(async (refresh = false) => {
    refresh ? setRefreshing(true) : setLoading(true);
    setError('');
    try {
      const response = await api.get<LeaderboardResponse>('/classes/my-leaderboard/');
      setLeaderboard(response.data);
    } catch (requestError: any) {
      setLeaderboard(null);
      setError(requestError.response?.data?.error || 'Unable to load your class ranking.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useFocusEffect(useCallback(() => {
    loadLeaderboard();
  }, [loadLeaderboard]));

  return (
    <SafeAreaView className="flex-1 bg-surface-bright" edges={['top']}>
      <View className="flex-row items-center px-5 pt-4 pb-4 bg-surface">
        <TouchableOpacity onPress={() => router.back()} className="p-2 -ml-2">
          <MaterialIcons name="arrow-back-ios" size={24} color="#707884" />
        </TouchableOpacity>
        <View className="flex-1 items-center mr-8">
          <Text className="text-xl font-black text-on-surface uppercase tracking-widest">Class Rank</Text>
          {leaderboard && <Text className="text-xs text-on-surface-variant mt-1">{leaderboard.class_name}</Text>}
        </View>
      </View>

      {loading ? (
        <View className="flex-1 items-center justify-center">
          <ActivityIndicator size="large" color="#0061a5" />
          <Text className="text-on-surface-variant mt-3">Loading classmates...</Text>
        </View>
      ) : error ? (
        <View className="flex-1 items-center justify-center px-8">
          <MaterialIcons name="groups" size={64} color="#9ca3af" />
          <Text className="text-lg font-bold text-on-surface text-center mt-4">{error}</Text>
          <TouchableOpacity onPress={() => loadLeaderboard()} className="mt-5 bg-primary px-6 py-3 rounded-full">
            <Text className="text-white font-bold">Try Again</Text>
          </TouchableOpacity>
        </View>
      ) : (
        <ScrollView
          className="flex-1 px-5"
          contentContainerStyle={{ paddingTop: 20, paddingBottom: 100 }}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => loadLeaderboard(true)} />}
        >
          <View className="bg-primary rounded-3xl p-5 mb-5 flex-row items-center">
            <View className="w-12 h-12 rounded-full bg-white/20 items-center justify-center mr-4">
              <MaterialIcons name="groups" size={28} color="#ffffff" />
            </View>
            <View className="flex-1">
              <Text className="text-white font-black text-lg">{leaderboard?.class_name}</Text>
              <Text className="text-white/80 text-sm">
                {leaderboard?.rankings.length || 0} enrolled student{leaderboard?.rankings.length === 1 ? '' : 's'}
              </Text>
            </View>
          </View>

          <View className="gap-3">
            {leaderboard?.rankings.map((student) => (
              <View
                key={student.user_id}
                className={`flex-row items-center p-4 rounded-2xl border ${student.is_me ? 'bg-primary-container/30 border-primary' : 'bg-white border-surface-variant/50'}`}
              >
                <View className={`w-11 h-11 rounded-full items-center justify-center ${student.rank <= 3 ? 'bg-secondary-fixed' : 'bg-surface-container'}`}>
                  {student.rank === 1 ? (
                    <MaterialIcons name="emoji-events" size={26} color="#d97706" />
                  ) : (
                    <Text className={`text-lg font-black ${student.is_me ? 'text-primary' : 'text-on-surface-variant'}`}>{student.rank}</Text>
                  )}
                </View>
                <View className="flex-1 ml-4">
                  <Text className={`font-black text-base ${student.is_me ? 'text-primary' : 'text-on-surface'}`}>
                    {[student.first_name, student.last_name].filter(Boolean).join(' ') || student.username}
                    {student.is_me ? ' (You)' : ''}
                  </Text>
                  <Text className="text-xs text-on-surface-variant">@{student.username}</Text>
                </View>
                <View className={student.is_me ? 'bg-primary px-3 py-1.5 rounded-full' : 'bg-surface-container px-3 py-1.5 rounded-full'}>
                  <Text className={student.is_me ? 'text-white font-bold' : 'text-secondary font-bold'}>{student.xp} XP</Text>
                </View>
              </View>
            ))}
          </View>
        </ScrollView>
      )}
    </SafeAreaView>
  );
}
