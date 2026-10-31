import React, { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, Text, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { MaterialIcons } from '@expo/vector-icons';
import StudentScreen from '../../components/StudentScreen';
import api from '../../lib/api';
import { apiErrorMessage } from '../../lib/availability';
import { latexToReadable } from '../../lib/latexToReadable';

type Step = {
  step_id: string;
  problem_text: string;
  instruction: string;
  student_answer?: string | null;
  expected_answer: string | null;
  is_correct: boolean | null;
  used_hint: boolean | null;
};

export default function ReviewScreen() {
  const { questId, attemptId } = useLocalSearchParams<{ questId: string; attemptId: string }>();
  const router = useRouter();
  const [steps, setSteps] = useState<Step[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [orderKnown, setOrderKnown] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const response = await api.get(`/quests/${questId}/review/`, { params: { attempt_id: attemptId } });
      setSteps(response.data.steps || []);
      setOrderKnown(['saved', 'current_matching_content'].includes(response.data.order_status));
      setError('');
    } catch (e) {
      setError(apiErrorMessage(e, 'Answer review could not be loaded.'));
    } finally {
      setLoading(false);
    }
  }, [questId, attemptId]);

  useEffect(() => {
    void load();
  }, [load]);

  const correctCount = steps.filter(s => s.is_correct === true).length;

  return (
    <StudentScreen className="flex-1 bg-light-bg">
      <View className="px-5 py-4 flex-row items-center justify-between bg-light-card border-b border-light-border">
        <View className="flex-row items-center flex-1">
          <Pressable
            style={{ minWidth: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center' }}
            accessibilityRole="button"
            accessibilityLabel="Go back"
            onPress={() => router.back()}
          >
            <MaterialIcons name="arrow-back" size={24} color="#7A304A" />
          </Pressable>
          <View className="ml-2 flex-1">
            <Text className="text-lg font-black text-light-heading">Submitted Answer Review</Text>
            {steps.length > 0 && (
              <Text className="text-xs font-bold text-light-primary">
                Score: {correctCount} / {steps.length} Correct
              </Text>
            )}
          </View>
        </View>
      </View>

      {loading ? (
        <View className="flex-1 items-center justify-center">
          <ActivityIndicator size="large" color="#7A304A" />
        </View>
      ) : error ? (
        <View className="p-5">
          <View className="bg-light-card rounded-2xl border border-light-border p-5">
            <Text className="text-light-heading font-bold">{error}</Text>
            <Pressable className="py-3 mt-2" onPress={() => void load()}>
              <Text className="text-light-primary font-bold">Retry</Text>
            </Pressable>
          </View>
        </View>
      ) : (
        <ScrollView contentContainerStyle={{ padding: 20, paddingBottom: 40 }}>
          {!steps.length && (
            <Text className="text-light-muted">This older run has no saved answer snapshot.</Text>
          )}
          {!!steps.length && !orderKnown && (
            <Text className="text-light-muted text-xs mb-4">
              The original step order was not saved for this older run. Answers below retain their recorded question and result.
            </Text>
          )}
          {steps.map((step, index) => {
            const correct = step.is_correct === true;
            return (
              <View
                key={step.step_id}
                className={`bg-light-card rounded-2xl border p-5 mb-4 ${
                  correct ? 'border-emerald-300' : 'border-rose-300'
                }`}
              >
                <View className="flex-row items-center justify-between mb-2">
                  <View className="flex-row items-center">
                    <MaterialIcons
                      name={correct ? 'check-circle' : 'cancel'}
                      size={18}
                      color={correct ? '#15803d' : '#be123c'}
                    />
                    <Text
                      className={`font-extrabold text-xs uppercase tracking-wider ml-1.5 ${
                        correct ? 'text-emerald-800' : 'text-rose-800'
                      }`}
                    >
                      {orderKnown ? 'Step' : 'Answer'} {index + 1} ·{' '}
                      {step.is_correct === null
                        ? 'Result unavailable'
                        : correct
                        ? 'Correct'
                        : 'Incorrect'}
                    </Text>
                  </View>
                  {step.used_hint && (
                    <View className="bg-amber-100 px-2.5 py-0.5 rounded-full">
                      <Text className="text-[10px] font-bold text-amber-800">Hint Used</Text>
                    </View>
                  )}
                </View>

                <Text className="text-light-heading font-bold text-base mb-1">
                  {latexToReadable(step.problem_text || '')}
                </Text>
                {step.instruction ? (
                  <Text className="text-light-muted text-sm mb-3">
                    {latexToReadable(step.instruction)}
                  </Text>
                ) : null}

                <View className="pt-3 border-t border-light-border flex-row flex-wrap gap-4">
                  <View className="flex-1 min-w-[120px]">
                    <Text className="text-[11px] font-bold uppercase text-light-muted">Your Answer</Text>
                    <Text
                      className={`text-sm font-bold mt-0.5 ${
                        correct ? 'text-emerald-800' : 'text-rose-700'
                      }`}
                    >
                      {step.student_answer || 'Recorded'}
                    </Text>
                  </View>
                  <View className="flex-1 min-w-[120px]">
                    <Text className="text-[11px] font-bold uppercase text-light-muted">Expected Answer</Text>
                    <Text className="text-sm font-bold text-light-heading mt-0.5">
                      {step.expected_answer || 'Verified by grading rule'}
                    </Text>
                  </View>
                </View>
              </View>
            );
          })}
        </ScrollView>
      )}
    </StudentScreen>
  );
}
