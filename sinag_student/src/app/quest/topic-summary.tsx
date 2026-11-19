import React, { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Text, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import api from '../../lib/api';
import { topicTitle } from '../../lib/topicTitle';
import { latexToReadable } from '../../lib/latexToReadable';
import { Screen, Card, ChunkyButton, AppHeader } from '../../../../sinag_shared/ui';
import { syncQueue } from '../../lib/offlineSync';
import { sessionScope } from '../../lib/sessionScope';

export default function TopicSummary() {
  const { sessionId, finish } = useLocalSearchParams<{ sessionId: string; finish?: string }>();
  const router = useRouter();
  const [report, setReport] = useState<any>(null);
  const [error, setError] = useState('');
  const [expanded, setExpanded] = useState(false);
  const load = useCallback(async () => {
    setError('');
    try {
      if (finish) {
        const owner = sessionScope().owner;
        if (owner) await syncQueue(api, owner);
        await api.post(`/topic-sessions/${sessionId}/`, { action: 'finish' });
      }
      setReport((await api.get(`/topic-sessions/${sessionId}/`)).data);
    } catch { setError('Connect to save and view your session summary.'); }
  }, [sessionId, finish]);
  useEffect(() => { void load(); }, [load]);
  return <Screen>
    <AppHeader title="Session summary" onBack={() => router.replace('/(tabs)/skill-tree')} />
    {error ? <Card><Text>{error}</Text><ChunkyButton title="Retry" onPress={load} /></Card> : !report ? <ActivityIndicator /> : <>
      <Card><Text style={{ fontSize: 24, fontWeight: '800' }}>{topicTitle(report.title)}</Text>
        <Text style={{ marginVertical: 10 }}>{report.mastered ? 'Topic mastered' : report.end_reason === 'awaiting_teacher' ? 'Awaiting teacher approval.' : 'Progress saved'}</Text>
        <Text style={{ fontSize: 18 }}>{report.correct}/{report.answered} correct · +{report.xp} XP</Text>
        <Text style={{ marginTop: 10 }}>Mastery: {report.mastery == null ? 'Not assessed' : `${Math.round(report.mastery * 100)}%`}</Text>
      </Card>
      <ChunkyButton title={expanded ? 'Hide answers' : 'Review answers'} onPress={() => setExpanded(!expanded)} />
      {expanded && report.review.map((row: any, i: number) => <Card key={row.id}>
        <Text style={{ fontWeight: '700' }}>Question {i + 1} · {row.correct ? 'Correct' : 'Incorrect'}</Text>
        <Text>{latexToReadable(row.question)}</Text>
        <Text>Your answer: {latexToReadable(row.answer || '—')}</Text>
        {row.expected && <Text>Correct answer: {latexToReadable(row.expected)}</Text>}
      </Card>)}
      {!report.mastered && <ChunkyButton title="Continue topic" onPress={() => router.replace({ pathname: '/quest/topic', params: { skillId: report.skill_id } } as any)} />}
      <ChunkyButton title={report.mastered ? 'Next topic' : 'Back to topics'} onPress={() => router.replace('/(tabs)/skill-tree')} />
    </>}
  </Screen>;
}
