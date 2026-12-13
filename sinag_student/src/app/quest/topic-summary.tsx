import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Text } from 'react-native';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import api from '../../lib/api';
import { apiErrorMessage } from '../../lib/availability';
import { topicTitle } from '../../lib/topicTitle';
import { latexToReadable } from '../../lib/latexToReadable';
import { Screen, Card, ChunkyButton, AppHeader } from '../../../../sinag_shared/ui';
import { syncQueue } from '../../lib/offlineSync';
import { sessionScope } from '../../lib/sessionScope';

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

export default function TopicSummary() {
  const { sessionId, finish } = useLocalSearchParams<{ sessionId: string; finish?: string }>();
  const router = useRouter();
  const [report, setReport] = useState<any>(null);
  const [entryStatus, setEntryStatus] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [expanded, setExpanded] = useState(false);
  const loadingRef = useRef(false);
  const finishedRef = useRef(false);

  const load = useCallback(async (silent = false) => {
    if (loadingRef.current) return;
    loadingRef.current = true;
    if (!silent) setError('');
    try {
      let sessionData: any = null;
      const maxAttempts = silent ? 1 : 3;
      let lastErr: any = null;
      for (let attempt = 0; attempt < maxAttempts; attempt++) {
        try {
          if (finish && !silent && !finishedRef.current) {
            const owner = sessionScope().owner;
            if (owner) await syncQueue(api, owner);
            const finRes = await api.post(`/topic-sessions/${sessionId}/`, { action: 'finish' });
            finishedRef.current = true;
            if (finRes.data?.summary) {
              sessionData = finRes.data.summary;
            }
          }
          if (!sessionData) {
            sessionData = (await api.get(`/topic-sessions/${sessionId}/`)).data;
          }
          lastErr = null;
          break;
        } catch (err: any) {
          lastErr = err;
          const status = err?.response?.status;
          const isTransient = !status || status >= 500 || status === 429;
          if (!isTransient || attempt === maxAttempts - 1) throw err;
          await sleep(800 * (attempt + 1));
        }
      }
      if (lastErr) throw lastErr;
      if (sessionData?.ended) finishedRef.current = true;
      setReport(sessionData);
      if (sessionData?.skill_id && !sessionData?.mastered) {
        try {
          const entry = (await api.get(`/topics/${sessionData.skill_id}/entry/`)).data;
          setEntryStatus(entry?.status ?? null);
        } catch {}
      }
    } catch (err: any) {
      if (!silent) {
        const status = err?.response?.status;
        if (status && status >= 500) {
          setError('Server is momentarily busy. Tap Retry to view your session summary.');
        } else if (status && status >= 400 && status < 500) {
          setError(apiErrorMessage(err, 'Could not load your session summary.'));
        } else {
          setError('Connect to save and view your session summary.');
        }
      }
    } finally {
      loadingRef.current = false;
    }
  }, [sessionId, finish]);

  useFocusEffect(useCallback(() => { void load(); }, [load]));

  useEffect(() => {
    const waiting = !report?.mastered && (entryStatus === 'awaiting_teacher' || (entryStatus === null && report?.end_reason === 'awaiting_teacher'));
    if (!waiting || !report?.skill_id) return;
    const timer = setInterval(() => { void load(true); }, 10000);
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
      {!report.mastered && <ChunkyButton title={nextReady ? 'Start approved quiz' : 'Continue adaptive questions'} onPress={() => router.replace({ pathname: '/quest/play', params: { skillId: report.skill_id } } as any)} />}
      <ChunkyButton title={report.mastered ? 'Next topic' : 'Back to topics'} onPress={() => router.replace('/(tabs)/skill-tree')} />
    </>}
  </Screen>;
}
