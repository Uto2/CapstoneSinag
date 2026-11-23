import React, { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Text } from 'react-native';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import api from '../../lib/api';
import { Screen, Card, ChunkyButton, AppHeader } from '../../../../sinag_shared/ui';
import { topicTitle } from '../../lib/topicTitle';

export default function Remediation() {
  const { skillId, attemptId, questId } = useLocalSearchParams<{ skillId?: string; attemptId?: string; questId?: string }>();
  const router = useRouter();
  const [topic, setTopic] = useState<any>(null);
  const [error, setError] = useState('');

  const load = useCallback(async (silent = false) => {
    if (!silent) setError('');
    try {
      const id = skillId || (await api.get(`/quests/${questId}/results/`, { params: { attempt_id: attemptId } })).data.skills[0]?.skill_id;
      if (!id) throw new Error('Missing skill');
      setTopic((await api.get(`/topics/${id}/entry/`)).data);
      setError('');
    } catch {
      if (!silent) setError('Unable to load this topic.');
    }
  }, [skillId, attemptId, questId]);

  useFocusEffect(useCallback(() => {
    void load();
  }, [load]));

  useEffect(() => {
    if (topic?.status !== 'awaiting_teacher') return;
    const timer = setInterval(() => {
      void load(true);
    }, 5000);
    return () => clearInterval(timer);
  }, [topic?.status, load]);

  return <Screen><AppHeader title="Topic review" onBack={() => router.back()} />
    {error ? <Card><Text>{error}</Text><ChunkyButton title="Retry" onPress={() => void load()} /></Card> : !topic ? <ActivityIndicator /> : <Card>
      <Text style={{ fontSize: 22, fontWeight: '800' }}>{topicTitle(topic.title)}</Text>
      <Text style={{ marginVertical: 16 }}>
        {topic.status === 'awaiting_teacher'
          ? 'A remedial lesson is required. Awaiting teacher approval.'
          : topic.status === 'mastered'
            ? '100% — Mastered'
            : 'Your remedial lesson is ready.'}
      </Text>
      <ChunkyButton
        title={topic.status === 'awaiting_teacher' ? 'Refresh status' : 'Start Review'}
        onPress={() => topic.status === 'awaiting_teacher'
          ? void load()
          : router.replace({ pathname: '/quest/topic', params: { skillId: topic.skill_id } } as any)}
      />
    </Card>}
  </Screen>;
}
