import React, { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Text, View } from 'react-native';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import api from '../../lib/api';
import { apiErrorMessage } from '../../lib/availability';
import { learningDownloads, LearningDownload, recoverableConnectionError } from '../../lib/offlineLearning';
import { topicTitle } from '../../lib/topicTitle';
import OfflineDownloadButton from '../../components/OfflineDownloadButton';
import { Screen, Card, ChunkyButton, AppHeader } from '../../../../sinag_shared/ui';

export default function TopicEntry() {
  const { skillId, sessionId, completed } = useLocalSearchParams<{ skillId?: string; sessionId?: string; completed?: string }>();
  const router = useRouter();
  const [entry, setEntry] = useState<any>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [offlineError, setOfflineError] = useState(false);
  const [offlineMatch, setOfflineMatch] = useState<LearningDownload | null>(null);
  const next = useCallback(async (id: string) => {
    const { data } = await api.post(`/topic-sessions/${id}/`, { action: 'next' });
    if (data.status === 'ended') {
      router.replace({ pathname: '/quest/topic-summary', params: { sessionId: id } } as any);
    } else {
      router.replace({ pathname: data.delivery_mode === 'adaptive' ? '/quest/adaptive' : '/quest/quiz', params: {
        questId: data.quest_id, topicSessionId: id,
        ...(data.assignment_id ? { assignmentId: data.assignment_id } : {}),
        ...(data.completion_item_id ? { completionItemId: data.completion_item_id } : {}),
      } } as any);
    }
  }, [router]);
  const load = useCallback(async (silent = false) => {
    if (!silent) { setBusy(true); setError(''); setOfflineError(false); setOfflineMatch(null); }
    try {
      if (sessionId && completed) setEntry({ status: 'completed' });
      else if (sessionId) await next(sessionId);
      else if (skillId) {
        setEntry((await api.get(`/topics/${skillId}/entry/`)).data);
        setError('');
      }
      else throw new Error('Select a topic to begin.');
    } catch (e: any) {
      if (silent) return;
      const isOffline = recoverableConnectionError(e);
      setOfflineError(isOffline);
      if (isOffline && skillId) {
        try {
          const saved = await learningDownloads();
          const match = saved.find((row) =>
            row.kind === 'quest' &&
            !row.invalidReason &&
            row.validUntil > Date.now() &&
            row.context &&
            String(row.quest?.skill ?? row.quest?.skill_id ?? '') === String(skillId),
          ) ?? null;
          setOfflineMatch(match);
        } catch {
          setOfflineMatch(null);
        }
      }
      setError(isOffline ? 'You appear to be offline.' : apiErrorMessage(e, 'Could not open this topic. Try again.'));
    }
    finally { if (!silent) setBusy(false); }
  }, [skillId, sessionId, completed, next]);
  useFocusEffect(useCallback(() => { void load(); }, [load]));
  useEffect(() => {
    if (entry?.status !== 'awaiting_teacher' || !skillId || sessionId) return;
    const timer = setInterval(() => { void load(true); }, 5000);
    return () => clearInterval(timer);
  }, [entry?.status, skillId, sessionId, load]);
  const start = async () => {
    setBusy(true); setError('');
    try { const { data } = await api.post(`/topics/${skillId}/entry/`); await next(data.session_id); }
    catch (e: any) { setError(apiErrorMessage(e, 'Could not start. Try again.')); }
    finally { setBusy(false); }
  };
  return <Screen>
    <AppHeader title={topicTitle(entry?.title ?? offlineMatch?.title)} onBack={() => router.replace('/(tabs)/skill-tree')} />
    {busy ? <ActivityIndicator /> : error ? <Card>
      <Text style={{ fontSize: 16, fontWeight: '600', marginBottom: 12 }}>{error}</Text>
      {offlineError && offlineMatch?.context && (
        <View style={{ marginBottom: 10 }}>
          <ChunkyButton
            title={`Play downloaded: ${offlineMatch.title}`}
            onPress={() => router.push({ pathname: '/quest/splash', params: offlineMatch.context } as any)}
          />
        </View>
      )}
      {offlineError && (
        <View style={{ marginBottom: 10 }}>
          <ChunkyButton
            title="Open Offline Learning"
            variant="surface"
            onPress={() => router.push('/offline' as any)}
          />
        </View>
      )}
      <ChunkyButton title="Retry" variant={offlineError ? 'ghost' : 'primary'} onPress={() => void load()} />
    </Card> : entry && <Card>
      <Text style={{ fontSize: 20, fontWeight: '700', marginBottom: 12 }}>
        {entry.status === 'completed'
          ? 'Questions complete'
          : entry.status === 'awaiting_teacher'
            ? entry.awaiting_kind === 'remedial_required'
              ? 'Remedial required — awaiting teacher approval'
              : 'Additional mastery questions requested'
            : entry.status === 'mastered'
              ? 'Topic mastered'
              : 'About this topic'}
      </Text>
      {['start', 'continue'].includes(entry.status) && <>
        <Text style={{ fontSize: 15, lineHeight: 23, marginBottom: entry.quest_name ? 10 : 20 }}>{/polygon/i.test(entry.title) ? 'Explore polygons, their sides, angles, and properties.' : `Explore the key ideas in ${topicTitle(entry.title).toLowerCase()} and build your understanding.`}</Text>
        {!!entry.quest_name && (
          <Text style={{ fontSize: 13, fontWeight: '700', color: '#7A304A', marginBottom: 16 }}>
            Next quiz: {entry.quest_name}
          </Text>
        )}
        <ChunkyButton title={entry.status === 'continue' ? 'Continue' : 'Start'} onPress={start} />
        {!!entry.quest_id && (
          <View style={{ marginTop: 8 }}>
            <OfflineDownloadButton
              quest={{
                questId: entry.quest_id,
                ...(entry.assignment_id ? { assignmentId: entry.assignment_id } : {}),
                ...(entry.completion_item_id ? { completionItemId: entry.completion_item_id } : {}),
              }}
            />
          </View>
        )}
      </>}
      {entry.status === 'awaiting_teacher' && <>
        <Text style={{ fontSize: 14, lineHeight: 20, color: '#6E554B', marginBottom: 16 }}>
          {entry.awaiting_kind === 'remedial_required'
            ? 'Your teacher is reviewing a targeted remedial lesson and quiz for this topic. You can still read lessons while waiting.'
            : 'You have finished all currently available questions for this topic. Your teacher has been notified to approve additional mastery questions (not a remedial).'}
        </Text>
        <ChunkyButton title="Refresh" onPress={() => void load()} />
      </>}
      {entry.status === 'completed' && <>
        <ChunkyButton title="Finish and review" onPress={() => router.replace({ pathname: '/quest/topic-summary', params: { sessionId, finish: '1' } } as any)} />
        <ChunkyButton title="Continue topic" onPress={async () => { setBusy(true); try { await next(sessionId!); } catch { setError('Could not continue. Try again.'); } finally { setBusy(false); } }} />
      </>}
    </Card>}
  </Screen>;
}
