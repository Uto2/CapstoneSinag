import React, { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Text } from 'react-native';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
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
  const [entryStatus, setEntryStatus] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [expanded, setExpanded] = useState(false);

  const load = useCallback(async (silent = false) => {
    if (!silent) setError('');
    try {
      if (finish && !silent) {
        const owner = sessionScope().owner;
        if (owner) await syncQueue(api, owner);
        await api.post(`/topic-sessions/${sessionId}/`, { action: 'finish' });
      }
      const sessionData = (await api.get(`/topic-sessions/${sessionId}/`)).data;
      setReport(sessionData);
      if (sessionData?.skill_id && !sessionData?.mastered) {
        try {
          const entry = (await api.get(`/topics/${sessionData.skill_id}/entry/`)).data;
          setEntryStatus(entry?.status ?? null);
        } catch {}
      }
    } catch {
      if (!silent) setError('Connect to save and view your session summary.');
    }
  }, [sessionId, finish]);

  useFocusEffect(useCallback(() => { void load(); }, [load]));

  useEffect(() => {
    const waiting = !report?.mastered && (entryStatus === 'awaiting_teacher' || (entryStatus === null && report?.end_reason === 'awaiting_teacher'));
    if (!waiting || !report?.skill_id) return;
    const timer = setInterval(() => { void load(true); }, 5000);
    return () => clearInterval(timer);
  }, [report?.mastered, report?.end_reason, report?.skill_id, entryStatus, load]);

  const effectiveWaiting = !report?.mastered && (entryStatus ? entryStatus === 'awaiting_teacher' : report?.end_reason === 'awaiting_teacher');
  const nextReady = !report?.mastered && (entryStatus === 'start' || entryStatus === 'continue');

  return <Screen>
    <AppHeader title="Session summary" onBack={() => router.replace('/(tabs)/skill-tree')} />
    {error ? <Card><Text>{error}</Text><ChunkyButton title="Retry" onPress={() => void load()} /></Card> : !report ? <ActivityIndicator /> : <>
      <Card><Text style={{ fontSize: 24, fontWeight: '800' }}>{topicTitle(report.title)}</Text>
        <Text style={{ marginVertical: 10 }}>
          {report.mastered
            ? 'Topic mastered'
            : nextReady
              ? 'Your next quiz is ready!'
              : effectiveWaiting
                ? 'Awaiting teacher approval.'
                : 'Progress saved'}
        </Text>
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
      {!report.mastered && <ChunkyButton title={nextReady ? 'Start approved quiz' : 'Continue topic'} onPress={() => router.replace({ pathname: '/quest/topic', params: { skillId: report.skill_id } } as any)} />}
      <ChunkyButton title={report.mastered ? 'Next topic' : 'Back to topics'} onPress={() => router.replace('/(tabs)/skill-tree')} />
    </>}
  </Screen>;
}
