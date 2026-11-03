import { LightArt } from '../../../../sinag_shared/mobileUI';
import React, { useCallback, useState } from 'react';
import { View, Text, TouchableOpacity, ScrollView, ActivityIndicator } from 'react-native';
import StudentScreen from '../../components/StudentScreen';
import { MaterialIcons } from '@expo/vector-icons';
import { useLocalSearchParams, useRouter, useFocusEffect } from 'expo-router';
import api from '../../lib/api';
import { apiErrorMessage } from '../../lib/availability';
import { useAuth } from '../../context/AuthContext';
import { matchesSession, sessionScope } from '../../lib/sessionScope';
import { loadQuestDetail, savedQuest } from '../../lib/offlineLearning';
import OfflineDownloadButton from '../../components/OfflineDownloadButton';

type QuestDetail = {
  id: string;
  name: string;
  skill_name: string;
  problems: any[];
  adaptive_pack?: any;
};

export default function QuizSplashScreen() {
  const router = useRouter();
  const { user } = useAuth();
  const { questId, completionItemId, assignmentId } = useLocalSearchParams<{ questId: string; completionItemId?: string; assignmentId?: string }>();
  
  const [quest, setQuest] = useState<QuestDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [runs, setRuns] = useState<{ attempt_id: string; state: string; started_at: string; completed_at: string | null }[]>([]);
  const [historyError, setHistoryError] = useState('');
  const [loadedScope, setLoadedScope] = useState<ReturnType<typeof sessionScope> | null>(null);

  const load = useCallback(async () => {
    const scope = sessionScope();
    if (!scope.owner) return;
    setLoadedScope(scope); setLoading(true); setQuest(null); setRuns([]); setHistoryError('');
    if (!questId) {
      setError('No quest ID provided.');
      setLoading(false);
      return;
    }
    try {
      setError('');
      const { data, offline } = await loadQuestDetail(api, { questId, assignmentId, completionItemId });
      if (!matchesSession(scope.owner, scope.epoch)) return;
      if (data?.adaptive_pack) {
        router.replace({ pathname: '/quest/adaptive', params: { questId, completionItemId, assignmentId } } as any);
        return;
      }
      setQuest(data);
      if (offline) {
        const saved = await savedQuest({ questId, assignmentId, completionItemId });
        if (!matchesSession(scope.owner, scope.epoch)) return;
        setRuns([{ attempt_id: saved.run.attempt_id, state: saved.run.state, started_at: saved.run.started_at || new Date(saved.savedAt).toISOString(), completed_at: null }]);
        setHistoryError('Downloaded run. Results and access are rechecked when connected.');
        return;
      }
      try {
        const history = await api.get(`/quests/${questId}/attempts/`, { params: { assignment_id: assignmentId, completion_item_id: completionItemId } });
        if (!matchesSession(scope.owner, scope.epoch)) return;
        setRuns(history.data.attempts); setHistoryError('');
      } catch {
        if (!matchesSession(scope.owner, scope.epoch)) return;
        setRuns([]); setHistoryError('Saved results could not be loaded. Reconnect and reopen this quest to try again.');
      }
    } catch (e: any) {
      if (!matchesSession(scope.owner, scope.epoch)) return;
      try {
        const { cachedCoreGrant } = await import('../../lib/content/coreOffline');
        if (await cachedCoreGrant({ questId, assignmentId, completionItemId })) {
          if (matchesSession(scope.owner, scope.epoch)) {
            router.replace({ pathname: '/quest/adaptive', params: { questId, completionItemId, assignmentId } } as any);
          }
          return;
        }
      } catch {}
      setError(apiErrorMessage(e, 'Failed to load quest details.'));
    } finally {
      if (matchesSession(scope.owner, scope.epoch)) setLoading(false);
    }
  }, [questId, assignmentId, completionItemId, user?.user_id, router]);

  useFocusEffect(useCallback(() => { load(); }, [load]));

  if (loading || !loadedScope?.owner || loadedScope.owner !== user?.user_id || !matchesSession(loadedScope.owner, loadedScope.epoch)) {
    return (
      <StudentScreen className="flex-1 bg-light-card/95 items-center justify-center">
        <ActivityIndicator size="large" color="#7A304A" />
        <Text className="mt-4 text-light-muted">Loading Quest...</Text>
      </StudentScreen>
    );
  }

  if (error || !quest) {
    return (
      <StudentScreen className="flex-1 bg-light-card/95 items-center justify-center p-5">
        <MaterialIcons name="error-outline" size={64} color="#EFCB76" />
        <Text className="text-lg font-bold text-light-heading text-center mt-4">{error}</Text>
        <TouchableOpacity 
          className="mt-6 bg-light-primary px-6 py-3 rounded-full"
          onPress={() => router.back()}
        >
          <Text className="text-white font-bold">Go Back</Text>
        </TouchableOpacity>
      </StudentScreen>
    );
  }

  return (
    <StudentScreen className="flex-1 bg-light-card/95">
      
      {/* Header */}
      <View className="flex-row items-center justify-between px-5 pt-4 pb-4 bg-light-card/95 border border-light-border rounded-2xl mx-3.5 mt-2.5">
        <TouchableOpacity onPress={() => router.back()} className="p-2 -ml-2">
          <MaterialIcons name="close" size={28} color="#707884" />
        </TouchableOpacity>
        <Text className="text-xl font-black text-light-primary tracking-tighter">SINAG</Text>
        <View className="w-10" />
      </View>

      <ScrollView className="flex-1 px-5 pt-4" contentContainerStyle={{ paddingBottom: 24 }} showsVerticalScrollIndicator={false}>
        
        {/* Title Section */}
        <View className="items-center mb-5">
          <LightArt size={104} />
          <Text className="text-2xl font-bold text-light-heading text-center mb-2 tracking-tighter">{quest.name}</Text>
          <Text className="text-base font-bold text-light-primary">{quest.skill_name || 'Quest'}</Text>
        </View>

        {/* Info Card */}
        <View className="bg-light-card rounded-2xl p-6 border border-light-border shadow-sm mb-5 relative overflow-hidden">
          <Text className="text-xl font-bold text-light-heading mb-6 border-b border-light-border pb-3">Quest Details</Text>
          
          <View className="flex-row gap-4 mb-6">
            <View className="flex-1 bg-light-card p-4 rounded-xl border border-light-border items-center justify-center shadow-sm">
              <MaterialIcons name="format-list-numbered" size={32} color="#7A304A" className="mb-2" />
              <Text className="text-2xl font-black text-light-heading">{quest.problems?.length ?? 0}</Text>
              <Text className="text-sm font-bold text-light-muted">Problems</Text>
            </View>
            <View className="flex-1 bg-light-card p-4 rounded-xl border border-light-border items-center justify-center shadow-sm">
              <MaterialIcons name="stars" size={32} color="#f96800" className="mb-2" />
              <Text className="text-2xl font-black text-light-heading">XP</Text>
              <Text className="text-sm font-bold text-light-muted">Rewards</Text>
            </View>
          </View>

          {/* Warning */}
          <View className="flex-row items-start gap-3 p-4 bg-light-soft/30 rounded-xl border border-light-primary/30">
            <MaterialIcons name="info" size={24} color="#7A304A" />
            <View className="flex-1">
              <Text className="font-bold text-base text-light-heading mb-1">Adaptive Learning</Text>
              <Text className="text-sm text-light-muted leading-5">Hints are optional. Assisted answers are graded and saved, but do not add independent mastery evidence.</Text>
            </View>
          </View>
        </View>

        {/* Checklist */}
        {(runs.length > 0 || historyError) && <View className="bg-light-card p-5 rounded-2xl border border-light-border mb-6">
          <Text className="text-lg font-bold text-light-heading">Your saved runs</Text>
          {historyError ? <Text className="text-light-muted mt-3">{historyError}</Text> : null}
          {runs.map(run => <TouchableOpacity key={run.attempt_id} className="bg-light-track p-4 rounded-xl mt-3" onPress={() => router.push({ pathname: '/quest/analytics', params: { questId, attemptId: run.attempt_id } } as any)}>
            <Text className="text-light-heading font-bold">{run.completed_at || run.state === 'finalized' ? 'View submitted results' : 'View saved progress'} · {new Date(run.started_at).toLocaleString()}</Text>
          </TouchableOpacity>)}
        </View>}

        <OfflineDownloadButton quest={{ questId, assignmentId, completionItemId }} />

        <View className="p-5 mb-5 bg-light-card/95 border border-light-border rounded-2xl">
          <Text className="font-bold text-sm text-light-muted uppercase tracking-widest mb-4">What to expect</Text>
          
          <View className="space-y-4 gap-4">
            <View className="flex-row items-center gap-3">
              <View className="w-6 h-6 rounded-full bg-light-soft items-center justify-center">
                <MaterialIcons name="check" size={16} color="#7A304A" />
              </View>
              <Text className="text-light-heading text-sm flex-1">Earn XP for the first correct completion of each step.</Text>
            </View>
            <View className="flex-row items-center gap-3">
              <View className="w-6 h-6 rounded-full bg-light-soft items-center justify-center">
                <MaterialIcons name="check" size={16} color="#7A304A" />
              </View>
              <Text className="text-light-heading text-sm flex-1">Completion is separate from mastery and teacher release rules.</Text>
            </View>
          </View>
        </View>

      </ScrollView>

      {/* Bottom Action */}
      <View className="w-full px-5 py-3 bg-light-card/95 border-t border-light-border">
        <TouchableOpacity 
          className="w-full bg-light-primary py-3 rounded-xl flex-row items-center justify-center shadow-sm shadow-light-primary/30"
          onPress={() => router.replace({
            pathname: '/quest/quiz',
            params: { questId, completionItemId, assignmentId }
          } as any)}
        >
          <Text className="text-white font-bold text-base mr-2 uppercase">Start Quest</Text>
          <MaterialIcons name="play-arrow" size={24} color="white" />
        </TouchableOpacity>
      </View>

    </StudentScreen>
  );
}
