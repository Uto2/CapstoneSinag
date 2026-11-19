import React, { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Text, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import api from '../../lib/api';
import { apiErrorMessage } from '../../lib/availability';
import { topicTitle } from '../../lib/topicTitle';
import { Screen, Card, ChunkyButton, AppHeader } from '../../../../sinag_shared/ui';

export default function TopicEntry() {
  const { skillId, sessionId, completed } = useLocalSearchParams<{ skillId?: string; sessionId?: string; completed?: string }>();
  const router = useRouter();
  const [entry, setEntry] = useState<any>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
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
  const load = useCallback(async () => {
    setBusy(true); setError('');
    try {
      if (sessionId && completed) setEntry({ status: 'completed' });
      else if (sessionId) await next(sessionId);
      else if (skillId) setEntry((await api.get(`/topics/${skillId}/entry/`)).data);
      else throw new Error('Select a topic to begin.');
    } catch (e: any) { setError(apiErrorMessage(e, 'Could not open this topic. Try again.')); }
    finally { setBusy(false); }
  }, [skillId, sessionId, completed, next]);
  useEffect(() => { void load(); }, [load]);
  const start = async () => {
    setBusy(true); setError('');
    try { const { data } = await api.post(`/topics/${skillId}/entry/`); await next(data.session_id); }
    catch (e: any) { setError(apiErrorMessage(e, 'Could not start. Try again.')); }
    finally { setBusy(false); }
  };
  return <Screen>
    <AppHeader title={topicTitle(entry?.title)} onBack={() => router.replace('/(tabs)/skill-tree')} />
    {busy ? <ActivityIndicator /> : error ? <Card><Text>{error}</Text><ChunkyButton title="Retry" onPress={load} /></Card> : entry && <Card>
      <Text style={{ fontSize: 20, fontWeight: '700', marginBottom: 12 }}>
        {entry.status === 'completed' ? 'Questions complete' : entry.status === 'awaiting_teacher' ? 'Awaiting teacher approval.' : entry.status === 'mastered' ? 'Topic mastered' : 'About this topic'}
      </Text>
      {['start', 'continue'].includes(entry.status) && <>
        <Text style={{ fontSize: 15, lineHeight: 23, marginBottom: 20 }}>{/polygon/i.test(entry.title) ? 'Explore polygons, their sides, angles, and properties.' : `Explore the key ideas in ${topicTitle(entry.title).toLowerCase()} and build your understanding.`}</Text>
        <ChunkyButton title={entry.status === 'continue' ? 'Continue' : 'Start'} onPress={start} />
      </>}
      {entry.status === 'awaiting_teacher' && <ChunkyButton title="Refresh" onPress={load} />}
      {entry.status === 'completed' && <>
        <ChunkyButton title="Finish and review" onPress={() => router.replace({ pathname: '/quest/topic-summary', params: { sessionId, finish: '1' } } as any)} />
        <ChunkyButton title="Continue topic" onPress={async () => { setBusy(true); try { await next(sessionId!); } catch { setError('Could not continue. Try again.'); } finally { setBusy(false); } }} />
      </>}
    </Card>}
  </Screen>;
}
