import React, { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, Text, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { MaterialIcons } from '@expo/vector-icons';
import StudentScreen from '../../components/StudentScreen';
import api from '../../lib/api';
import { apiErrorMessage } from '../../lib/availability';

type Step = { step_id: string; problem_text: string; instruction: string; expected_answer: string | null; is_correct: boolean | null; used_hint: boolean | null };
export default function ReviewScreen() {
  const { questId, attemptId } = useLocalSearchParams<{ questId: string; attemptId: string }>();
  const router = useRouter();
  const [steps, setSteps] = useState<Step[]>([]), [loading, setLoading] = useState(true), [error, setError] = useState('');
  const [orderKnown, setOrderKnown] = useState(false);
  const load = useCallback(async () => {
    setLoading(true);
    try {
      const response = await api.get(`/quests/${questId}/review/`, { params: { attempt_id: attemptId } });
      setSteps(response.data.steps); setOrderKnown(['saved', 'current_matching_content'].includes(response.data.order_status)); setError('');
    } catch (e) { setError(apiErrorMessage(e, 'Answer review could not be loaded.')); }
    finally { setLoading(false); }
  }, [questId, attemptId]);
  useEffect(() => { void load(); }, [load]);
  return <StudentScreen className="flex-1 bg-light-bg">
    <View className="px-5 pt-4 pb-4 flex-row items-center gap-3"><Pressable style={{ minWidth: 48, minHeight: 48, alignItems: 'center', justifyContent: 'center' }} accessibilityRole="button" accessibilityLabel="Go back" onPress={() => router.back()}><MaterialIcons name="arrow-back" size={25} color="#7A304A" /></Pressable><Text style={{ flex: 1 }} className="text-xl font-bold text-light-heading">Submitted answer review</Text></View>
    {loading ? <ActivityIndicator color="#7A304A" /> : error ? <View className="px-5"><Text className="text-light-heading">{error}</Text><Pressable className="py-4" onPress={() => void load()}><Text className="text-light-primary font-bold">Retry</Text></Pressable></View> : <ScrollView contentContainerStyle={{ padding: 20, paddingBottom: 40 }}>
      <Text className="text-light-muted mb-5">These are the answers and first-response results recorded for this run. Reviewing them does not add mastery evidence.</Text>
      {!steps.length && <Text className="text-light-muted">This older run has no saved answer snapshot.</Text>}
      {!!steps.length && !orderKnown && <Text className="text-light-muted mb-5">The original step order was not saved for this older run. Answers below retain their recorded question and result.</Text>}
      {steps.map((step, index) => <View key={step.step_id} className="bg-light-card rounded-2xl border border-light-border p-5 mb-4">
        <Text className="text-light-primary font-bold mb-2">{orderKnown ? 'Step' : 'Answer'} {index + 1} · {step.is_correct === null ? 'Result unavailable' : step.is_correct ? 'First response correct' : 'First response incorrect'}{step.used_hint ? ' · Hint used' : ''}</Text>
        <Text className="text-light-heading font-bold mb-2">{step.problem_text}</Text><Text className="text-light-muted mb-3">{step.instruction}</Text>
        <Text className="text-light-heading">Expected answer: {step.expected_answer || 'Answer text was not supplied by the teacher.'}</Text>
      </View>)}
    </ScrollView>}
  </StudentScreen>;
}
