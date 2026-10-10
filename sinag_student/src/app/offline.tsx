import React, { useCallback, useRef, useState } from 'react';
import { ActivityIndicator, ScrollView, Text, TouchableOpacity, View } from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import { MaterialIcons } from '@expo/vector-icons';
import StudentScreen from '../components/StudentScreen';
import { useAuth } from '../context/AuthContext';
import api from '../lib/api';
import { learningDownloads, LearningDownload, removeDownload } from '../lib/offlineLearning';
import { savedSubmissions, syncQueue, retrySavedSubmission, discardSavedSubmission } from '../lib/offlineSync';
import { subscribeOfflineChanges } from '../lib/offlineSignals';
import { sessionScope, matchesSession } from '../lib/sessionScope';

type Queue = Awaited<ReturnType<typeof savedSubmissions>>;
export default function OfflineLearningScreen() {
  const router = useRouter(), { user } = useAuth();
  const [downloads, setDownloads] = useState<LearningDownload[]>([]), [queue, setQueue] = useState<Queue>({ syncing: false, entries: [] });
  const [error, setError] = useState(''), [loading, setLoading] = useState(true), [confirmDiscard, setConfirmDiscard] = useState<string | null>(null);
  const [loadedOwner, setLoadedOwner] = useState('');
  const loadRevision = useRef(0);
  const load = useCallback(async () => {
    const revision = ++loadRevision.current;
    const scope = sessionScope(); if (!scope.owner) return;
    try {
      const [saved, outbox] = await Promise.all([learningDownloads(), savedSubmissions()]);
      if (!matchesSession(scope.owner, scope.epoch) || revision !== loadRevision.current) return;
      setDownloads(saved); setQueue(outbox); setLoadedOwner(scope.owner); setError('');
    } catch { if (matchesSession(scope.owner, scope.epoch) && revision === loadRevision.current) setError('Saved work could not be read. Its status is unknown; retry without clearing storage.'); }
    finally { if (matchesSession(scope.owner, scope.epoch) && revision === loadRevision.current) setLoading(false); }
  }, [user?.user_id]);
  useFocusEffect(useCallback(() => {
    void load(); const unsubscribe = subscribeOfflineChanges(change => { if (change.owner === user?.user_id) void load(); });
    return () => { unsubscribe(); loadRevision.current++; };
  }, [load, user?.user_id]));
  const action = async (work: () => Promise<unknown>) => { try { await work(); await load(); } catch (e: any) { setError(e.message || 'Could not update saved work.'); } };
  const open = (row: LearningDownload) => {
    if (row.kind === 'lesson') router.push({ pathname: '/quest/lesson', params: { itemId: row.lesson.id } } as any);
    else router.push({ pathname: '/quest/splash', params: row.context } as any);
  };
  const visibleDownloads = downloads.filter(row => row.owner === user?.user_id);
  const visibleQueue = loadedOwner === user?.user_id ? queue : { syncing: false, entries: [] };
  return <StudentScreen className="flex-1 bg-light-card/95">
    <View className="flex-row items-center p-5 gap-4"><TouchableOpacity accessibilityLabel="Go back" onPress={() => router.back()}><MaterialIcons name="arrow-back" size={25} color="#7A304A" /></TouchableOpacity><Text className="text-xl font-bold text-light-heading">Offline learning</Text></View>
    <ScrollView contentContainerStyle={{ padding: 20, paddingBottom: 60 }}>
      <Text className="text-light-muted mb-4">Your downloads and saved answers belong to this account. Logout retains them for your next sign-in. Answers earn grades, mastery and XP only after server validation.</Text>
      {!!error && <Text accessibilityRole="alert" className="text-light-heading mb-4">{error}</Text>}
      <TouchableOpacity accessibilityRole="button" disabled={queue.syncing || !user} className="bg-light-primary p-4 rounded-full mb-5" onPress={() => action(() => syncQueue(api, user!.user_id))}><Text className="text-white text-center font-bold">{queue.syncing ? 'Syncing saved work...' : 'Sync now'}</Text></TouchableOpacity>
      {loading && <ActivityIndicator color="#7A304A" />}
      <Text className="text-xl font-bold text-light-heading mb-3">Downloads ({visibleDownloads.length}/3)</Text>
      <Text className="text-light-muted mb-4">Prepare lessons or quests while connected. Downloads need an online refresh after seven days. External resource links and polls stay online.</Text>
      {!visibleDownloads.length && !loading && <Text className="text-light-muted mb-4">No activities downloaded yet.</Text>}
      {visibleDownloads.map(row => <View key={row.key} className="bg-light-card rounded-2xl border border-light-border p-4 mb-4">
        <Text className="text-light-heading font-bold">{row.title}</Text>
        <Text className="text-light-muted mt-2">{row.invalidReason || (row.validUntil <= Date.now() ? 'Online refresh needed' : `Ready on this device · saved ${new Date(row.savedAt).toLocaleString()}`)}</Text>
        {row.run?.expires_at && <Text className="text-light-muted mt-2">Assessment deadline: {new Date(row.run.expires_at).toLocaleString()}. Late replay can be rejected.</Text>}
        <TouchableOpacity accessibilityRole="button" className="py-3" onPress={() => open(row)}><Text className="text-light-primary font-bold">Open {row.kind === 'quest' ? 'activity' : 'lesson'}</Text></TouchableOpacity>
        <TouchableOpacity accessibilityRole="button" className="py-2" onPress={() => action(() => removeDownload(row.key))}><Text className="text-light-muted">Remove download · keep saved answers</Text></TouchableOpacity>
      </View>)}
      <Text className="text-xl font-bold text-light-heading mb-3">Saved submissions</Text>
      {!visibleQueue.entries.length && !loading && <Text className="text-light-muted">No pending submissions on this device. Confirmed results are available in each run's report.</Text>}
      {visibleQueue.entries.map(entry => <View key={entry.id} className="bg-light-card rounded-2xl border border-light-border p-4 mb-4">
        <Text className="text-light-heading font-bold">{entry.status === 'needs_attention' ? 'Needs attention' : queue.syncing ? 'Syncing' : 'Saved · pending validation'}</Text>
        <Text className="text-light-muted mt-2">Run {entry.attemptId?.slice(0, 8) || 'unavailable'} · {new Date(entry.savedAt).toLocaleString()}</Text>
        <Text className="text-light-muted mt-2">{entry.message}</Text>
        {entry.status === 'needs_attention' && <TouchableOpacity accessibilityRole="button" disabled={queue.syncing} className="py-3" onPress={() => action(async () => { await retrySavedSubmission(entry.id); await syncQueue(api, user!.user_id); })}><Text className="text-light-primary font-bold">Retry server validation</Text></TouchableOpacity>}
        {confirmDiscard === entry.id ? <View className="bg-light-soft rounded-xl p-3 mt-3"><Text className="text-light-heading">Discard this unsynced submission? This cannot undo any answer already received by the server.</Text><TouchableOpacity accessibilityRole="button" disabled={queue.syncing} onPress={() => action(async () => { await discardSavedSubmission(entry.id); setConfirmDiscard(null); })} className="py-3"><Text className="text-light-primary font-bold">Discard saved submission</Text></TouchableOpacity><TouchableOpacity accessibilityRole="button" onPress={() => setConfirmDiscard(null)}><Text className="text-light-heading">Keep saved work</Text></TouchableOpacity></View> : <TouchableOpacity accessibilityRole="button" disabled={queue.syncing} className="py-2" onPress={() => setConfirmDiscard(entry.id)}><Text className="text-light-muted">Discard...</Text></TouchableOpacity>}
      </View>)}
    </ScrollView>
  </StudentScreen>;
}
