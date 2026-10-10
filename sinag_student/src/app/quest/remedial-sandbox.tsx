import React, { useCallback, useEffect, useState } from 'react';
import { View, Text, TouchableOpacity, ScrollView, ActivityIndicator } from 'react-native';
import StudentScreen from '../../components/StudentScreen';
import { MaterialIcons } from '@expo/vector-icons';
import { useRouter, useLocalSearchParams } from 'expo-router';
import api from '../../lib/api';
import MarkdownRenderer from '../../components/MarkdownRenderer';
import { useAuth } from '../../context/AuthContext';
import { sessionScope, matchesSession } from '../../lib/sessionScope';
import { RemediationPlan, canOpenAssignment, ownedPlan, recordedAccuracy, outcomeText } from '../../lib/remediation';

export default function RemedialSandboxScreen() {
  const router = useRouter();
  const { attemptId, skillId } = useLocalSearchParams<{ attemptId?: string; skillId?: string }>();
  const { user } = useAuth();
  const [loading, setLoading] = useState(true);
  const [lesson, setLesson] = useState('');
  const [topic, setTopic] = useState('');
  const [error, setError] = useState('');
  const [plan, setPlan] = useState<RemediationPlan | null>(null);
  const [planError, setPlanError] = useState('');
  const refreshPlan = useCallback(async () => {
    const scope = sessionScope();
    if (!scope.owner || !attemptId) return;
    try {
      const { data } = await api.get('/remediations/', { params: { attempt_id: attemptId } });
      if (!matchesSession(scope.owner, scope.epoch)) return;
      setPlan((data as RemediationPlan[]).find(row => ownedPlan(row, scope.owner!, attemptId, skillId)) || null);
      setPlanError('');
    } catch { if (matchesSession(scope.owner, scope.epoch)) setPlanError('Plan status could not be refreshed. Connect and try again.'); }
  }, [attemptId, skillId, user?.user_id]);

  const generate = useCallback(async () => {
    const scope = sessionScope();
    setLoading(true); setError(''); setLesson('');
    try {
      if (!attemptId || !scope.owner) throw new Error('Open targeted review from a submitted quest.');
      if (skillId) await api.post('/remediations/', { attempt_id: attemptId, skill_id: skillId });
      const { data } = await api.post('/rag/generate-lesson/', { attempt_id: attemptId, skill_id: skillId });
      if (!matchesSession(scope.owner, scope.epoch)) return;
      if (typeof data.lesson !== 'string' || !data.lesson.trim()) throw new Error('The review returned no lesson. Try again.');
      setLesson(data.lesson); setTopic(data.topic || '');
    } catch (e: any) {
      if (scope.owner && matchesSession(scope.owner, scope.epoch)) setError(typeof e.response?.data?.detail === 'string' ? e.response.data.detail : e.response?.data?.error || e.message || 'The review could not be generated. Connect and try again.');
    } finally { if (scope.owner && matchesSession(scope.owner, scope.epoch)) { setLoading(false); await refreshPlan(); } }
  }, [attemptId, skillId, refreshPlan]);

  useEffect(() => { setPlan(null); setLesson(''); setTopic(''); generate(); const timer = setInterval(refreshPlan, 8000); return () => clearInterval(timer); }, [generate, refreshPlan]);

  return (
    <StudentScreen className="flex-1">
      <View className="flex-row items-center p-5">
        <TouchableOpacity accessibilityLabel="Return to results" onPress={() => router.back()} className="p-2 mr-3">
          <MaterialIcons name="arrow-back" size={24} color="#7A304A" />
        </TouchableOpacity>
        <Text className="text-xl font-bold text-light-heading">AI Targeted Review</Text>
      </View>
      <ScrollView className="flex-1 px-5" contentContainerStyle={{ paddingBottom: 40 }}>
        <Text className="text-light-muted mb-4">This explanation is advisory. Complete teacher-approved practice and a new-question follow-up to record progress. Reading alone never updates mastery.</Text>
        {loading ? <View className="items-center py-16">
          <ActivityIndicator size="large" color="#7A304A" />
          <Text className="text-light-muted text-center mt-5">Preparing an explanation for the mistakes recorded in this quest.</Text>
        </View> : error ? <View className="bg-light-card rounded-2xl border border-light-border p-6">
          <Text className="text-lg font-bold text-light-heading">Review unavailable</Text>
          <Text className="text-light-muted mt-3">{error}</Text>
          <TouchableOpacity onPress={generate} className="bg-light-primary rounded-xl p-4 mt-5">
            <Text className="text-white font-bold text-center">Try again</Text>
          </TouchableOpacity>
        </View> : <View className="bg-light-card rounded-2xl border border-light-border p-6">
          <Text className="text-lg font-bold text-light-heading mb-4">{topic}</Text>
          <MarkdownRenderer content={lesson} />
        </View>}
        {planError ? <Text className="text-light-muted mt-4">{planError}</Text> : null}
        {plan && <View className="bg-light-card rounded-2xl border border-light-border p-6 mt-5">
          <Text className="text-lg font-bold text-light-heading">Approved practice & follow-up · {plan.skill_name}</Text>
          <Text className="text-light-muted mt-3">{plan.state.replace(/_/g, ' ')}</Text>
          {!plan.released_at && <Text className="text-light-muted mt-3">Your teacher can see this recorded plan and choose approved material. Nothing is assigned until the teacher releases it.</Text>}
          {([['Practice', plan.practice, plan.practice_attempt_id], ['Follow-up', plan.followup, plan.followup_attempt_id]] as const).map(([label, assignment, run]) => assignment && <View key={label}>
            <Text className="text-light-heading font-bold mt-4">{label}: {assignment.name}</Text>
            {canOpenAssignment(assignment) ? <TouchableOpacity onPress={() => router.push({ pathname: run ? '/quest/analytics' : '/quest/splash', params: { questId: assignment.quest_id, assignmentId: assignment.id, ...(run ? { attemptId: run } : {}) } } as any)} className="bg-light-primary rounded-xl p-4 mt-3"><Text className="text-white font-bold text-center">{run ? `Open ${label.toLowerCase()} run` : `Start ${label.toLowerCase()}`}</Text></TouchableOpacity> : <Text className="text-light-muted mt-2">{assignment.detail || 'Wait for release.'}</Text>}
          </View>)}
          <Text className="text-light-muted mt-4">Source independent accuracy: {recordedAccuracy(plan.baseline_independent)}</Text>
          <Text className="text-light-muted mt-2">Follow-up independent accuracy: {recordedAccuracy(plan.followup_independent)}</Text>
          <Text className="text-light-muted mt-3">{outcomeText(plan)}</Text>
          <TouchableOpacity onPress={refreshPlan} className="p-3 mt-3"><Text className="text-light-primary font-bold text-center">Refresh plan status</Text></TouchableOpacity>
        </View>}
      </ScrollView>
      <TouchableOpacity onPress={() => router.back()} className="bg-light-primary rounded-xl p-4 m-5">
        <Text className="text-white font-bold text-center">Return to results</Text>
      </TouchableOpacity>
    </StudentScreen>
  );
}
