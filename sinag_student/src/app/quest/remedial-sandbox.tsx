import React, { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Text, TouchableOpacity, View } from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import api from '../../lib/api';
import { Screen, Card, ChunkyButton, AppHeader } from '../../../../sinag_shared/ui';
import { topicTitle } from '../../lib/topicTitle';

export default function Remediation() {
  const { skillId, attemptId, questId } = useLocalSearchParams<{ skillId?: string; attemptId?: string; questId?: string }>();
  const router = useRouter();
  const [topic, setTopic] = useState<any>(null);
  const [explanation, setExplanation] = useState('');
  const [miniLessonOpen, setMiniLessonOpen] = useState(false);
  const [error, setError] = useState('');

  const load = useCallback(async (silent = false) => {
    if (!silent) setError('');
    try {
      const id = skillId || (await api.get(`/quests/${questId}/results/`, { params: { attempt_id: attemptId } })).data.skills[0]?.skill_id;
      if (!id) throw new Error('Missing skill');
      const [entryRes, remRes] = await Promise.all([
        api.get(`/topics/${id}/entry/`),
        api.get('/remediations/').catch(() => ({ data: [] })),
      ]);
      setTopic(entryRes.data);
      const matchingPlan = Array.isArray(remRes.data)
        ? remRes.data.find((p: any) => String(p.skill_id) === String(id) && p.released_at && p.explanation)
        : null;
      setExplanation(matchingPlan?.explanation ? String(matchingPlan.explanation).trim() : '');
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
    }, 15000);
    return () => clearInterval(timer);
  }, [topic?.status, load]);

  return <Screen><AppHeader title="Topic review" onBack={() => router.back()} />
    {error ? <Card><Text>{error}</Text><ChunkyButton title="Retry" onPress={() => void load()} /></Card> : !topic ? <ActivityIndicator /> : <Card>
      <Text style={{ fontSize: 22, fontWeight: '800' }}>{topicTitle(topic.title)}</Text>
      <Text style={{ marginVertical: 14, lineHeight: 21 }}>
        {topic.status === 'awaiting_teacher'
          ? 'Remedial required — awaiting teacher approval. You can still read lessons for this topic while waiting.'
          : topic.status === 'mastered'
            ? '100% — Mastered'
            : 'Your targeted remedial package is ready. Open the mini-lesson below if you want a quick recap, then start your Remedial Quiz.'}
      </Text>
      {topic.status !== 'awaiting_teacher' && explanation ? (
        <View style={{ backgroundColor: '#FAF5FF', borderColor: '#D8B4FE', borderWidth: 1, borderRadius: 12, padding: 12, marginBottom: 16 }}>
          <TouchableOpacity
            accessibilityRole="button"
            accessibilityState={{ expanded: miniLessonOpen }}
            activeOpacity={0.8}
            onPress={() => setMiniLessonOpen((prev) => !prev)}
            style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}
          >
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
              <MaterialIcons name="menu-book" size={16} color="#6B21A8" />
              <Text style={{ fontSize: 11, fontWeight: '900', color: '#6B21A8', letterSpacing: 0.6 }}>
                TARGETED MINI-LESSON
              </Text>
            </View>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
              <Text style={{ fontSize: 11, fontWeight: '700', color: '#7E22CE' }}>
                {miniLessonOpen ? 'Hide' : 'Open'}
              </Text>
              <MaterialIcons
                name={miniLessonOpen ? 'keyboard-arrow-up' : 'keyboard-arrow-down'}
                size={20}
                color="#6B21A8"
              />
            </View>
          </TouchableOpacity>
          {miniLessonOpen ? (
            <Text style={{ fontSize: 13.5, lineHeight: 20, color: '#3B0764', marginTop: 8 }}>{explanation}</Text>
          ) : null}
        </View>
      ) : null}
      <ChunkyButton
        title={topic.status === 'awaiting_teacher' ? 'Refresh status' : 'Start Remedial Quiz'}
        onPress={() => topic.status === 'awaiting_teacher'
          ? void load()
          : router.replace({ pathname: '/quest/topic', params: { skillId: topic.skill_id } } as any)}
      />
    </Card>}
  </Screen>;
}
