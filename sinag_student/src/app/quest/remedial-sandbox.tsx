import React, { useCallback, useEffect, useState } from 'react';
import { View, Text, TouchableOpacity, ScrollView, ActivityIndicator } from 'react-native';
import StudentScreen from '../../components/StudentScreen';
import { MaterialIcons } from '@expo/vector-icons';
import { useRouter, useLocalSearchParams } from 'expo-router';
import api from '../../lib/api';
import MarkdownRenderer from '../../components/MarkdownRenderer';
import { useAuth } from '../../context/AuthContext';
import { sessionScope, matchesSession } from '../../lib/sessionScope';
import { RemediationPlan, canOpenAssignment, ownedPlan, recordedAccuracy, outcomeText, remediationRoute } from '../../lib/remediation';

export default function RemedialSandboxScreen() {
  const router = useRouter();
  const { attemptId, skillId, questId } = useLocalSearchParams<{ attemptId?: string; skillId?: string; questId?: string }>();
  const { user } = useAuth();
  const [loading, setLoading] = useState(true);
  const [lesson, setLesson] = useState('');
  const [topic, setTopic] = useState('');
  const [error, setError] = useState('');
  const [noMistakesInfo, setNoMistakesInfo] = useState(false);
  const [plan, setPlan] = useState<RemediationPlan | null>(null);
  const [planError, setPlanError] = useState('');

  const refreshPlan = useCallback(async (resolvedSkillId?: string) => {
    const scope = sessionScope();
    if (!scope.owner || !attemptId) return;
    const targetSkill = resolvedSkillId || skillId;
    try {
      const { data } = await api.get('/remediations/', { params: { attempt_id: attemptId } });
      if (!matchesSession(scope.owner, scope.epoch)) return;
      const list = Array.isArray(data) ? (data as RemediationPlan[]) : [];
      const matched =
        list.find(row => row.origin === 'struggle_event' && ownedPlan(row, scope.owner!, attemptId, targetSkill)) ||
        list.find(row => ownedPlan(row, scope.owner!, attemptId, targetSkill)) ||
        list.find(row => ownedPlan(row, scope.owner!, attemptId)) ||
        null;
      setPlan(matched);
      if (matched?.skill_name) setTopic(current => current || matched.micro_skill_name || matched.skill_name);
      if (matched?.origin === 'struggle_event') setLesson(matched.explanation || 'Your teacher is reviewing targeted practice for this micro-skill. Refresh after it is released.');
      setPlanError('');
    } catch {
      if (matchesSession(scope.owner, scope.epoch)) {
        setPlanError('Plan status could not be refreshed. Connect and try again.');
      }
    }
  }, [attemptId, skillId, user?.user_id]);

  const generate = useCallback(async () => {
    const scope = sessionScope();
    setLoading(true);
    setError('');
    setNoMistakesInfo(false);
    setLesson('');
    try {
      if (!attemptId || !scope.owner) throw new Error('Open targeted review from a submitted quest.');
      const existing = await api.get('/remediations/', { params: { attempt_id: attemptId } });
      if (!matchesSession(scope.owner, scope.epoch)) return;
      const targeted = (Array.isArray(existing.data) ? existing.data : []).find(
        (row: RemediationPlan) => row.origin === 'struggle_event' && ownedPlan(row, scope.owner!, attemptId, skillId));
      if (targeted) {
        setPlan(targeted);
        setTopic(targeted.micro_skill_name || targeted.skill_name);
        setLesson(targeted.explanation || 'Your teacher is reviewing targeted practice for this micro-skill. Refresh after it is released.');
        return;
      }
      if (skillId) {
        try {
          await api.post('/remediations/', { attempt_id: attemptId, skill_id: skillId });
        } catch {
          // Plan creation may already exist or be created by generate-lesson below
        }
      }
      const { data } = await api.post('/rag/generate-lesson/', {
        attempt_id: attemptId,
        ...(skillId ? { skill_id: skillId } : {}),
      });
      if (!matchesSession(scope.owner, scope.epoch)) return;
      if (typeof data.lesson !== 'string' || !data.lesson.trim()) {
        throw new Error('The review returned no lesson. Try again.');
      }
      setLesson(data.lesson);
      setTopic(data.topic || '');
    } catch (e: any) {
      if (scope.owner && matchesSession(scope.owner, scope.epoch)) {
        const msg =
          typeof e.response?.data?.detail === 'string'
            ? e.response.data.detail
            : e.response?.data?.error || e.message || 'The review could not be generated. Connect and try again.';
        if (/no recorded mistakes/i.test(msg)) {
          setNoMistakesInfo(true);
        } else {
          setError(msg);
        }
      }
    } finally {
      if (scope.owner && matchesSession(scope.owner, scope.epoch)) {
        setLoading(false);
        await refreshPlan(skillId);
      }
    }
  }, [attemptId, skillId, refreshPlan]);

  useEffect(() => {
    setPlan(null);
    setLesson('');
    setTopic('');
    void generate();
    const timer = setInterval(() => void refreshPlan(skillId), 8000);
    return () => clearInterval(timer);
  }, [generate, refreshPlan, skillId]);

  const planStateBadge = (state?: string, releasedAt?: string | null) => {
    if (state === 'followup_complete') {
      return { label: 'Follow-up Complete', bg: 'bg-emerald-100', text: 'text-emerald-800' };
    }
    if (state === 'followup_ready') {
      return { label: 'Step 2 Ready: Follow-up Check', bg: 'bg-sky-100', text: 'text-sky-800' };
    }
    if (state === 'practice_ready' || releasedAt) {
      return { label: 'Step 1 Ready: Practice Unlocked', bg: 'bg-emerald-100', text: 'text-emerald-800' };
    }
    return { label: 'Awaiting Teacher Review & Release', bg: 'bg-amber-100', text: 'text-amber-800' };
  };

  const badge = planStateBadge(plan?.state, plan?.released_at);

  return (
    <StudentScreen className="flex-1 bg-light-bg">
      {/* Header */}
      <View className="flex-row items-center justify-between px-5 py-4 bg-light-card border-b border-light-border">
        <View className="flex-row items-center flex-1">
          <TouchableOpacity accessibilityLabel="Return to results" onPress={() => router.back()} className="p-2 -ml-2 mr-2">
            <MaterialIcons name="arrow-back" size={24} color="#7A304A" />
          </TouchableOpacity>
          <View className="flex-1">
            <Text className="text-lg font-black text-light-heading">AI Tutor & BKT Remediation</Text>
            <Text className="text-xs font-bold text-light-primary" numberOfLines={1}>
              {plan?.micro_skill_name || topic || plan?.skill_name || 'Personalized Skill Support'}
            </Text>
          </View>
        </View>
        <TouchableOpacity accessibilityLabel="Refresh plan" onPress={() => void refreshPlan(skillId)} className="p-2">
          <MaterialIcons name="refresh" size={22} color="#7A304A" />
        </TouchableOpacity>
      </View>

      <ScrollView className="flex-1 px-5 pt-4" contentContainerStyle={{ paddingBottom: 40 }}>
        {/* How BKT Remediation Works Banner */}
        <View className="bg-light-soft/80 p-4 rounded-2xl border border-light-border mb-4 flex-row items-start">
          <MaterialIcons name="psychology" size={22} color="#7A304A" style={{ marginTop: 2 }} />
          <View className="ml-3 flex-1">
            <Text className="text-light-heading font-bold text-sm">How SINAG BKT Helps You Master This Topic</Text>
            <Text className="text-light-muted text-xs mt-1 leading-5">
              1. Read the AI Tutor walkthrough below for the exact steps you missed.{'\n'}
              2. Complete your teacher-approved Practice & Follow-up Check to raise your BKT Skill Mastery toward 95%.
            </Text>
          </View>
        </View>

        {/* 1. AI Tutor Explanation Card */}
        {loading ? (
          <View className="bg-light-card rounded-2xl border border-light-border p-8 items-center mb-5">
            <ActivityIndicator size="large" color="#7A304A" />
            <Text className="text-light-heading font-bold text-base text-center mt-4">
              SINAG AI Tutor is analyzing your quiz steps...
            </Text>
            <Text className="text-light-muted text-xs text-center mt-1.5">
              Building a step-by-step explanation tailored to the questions you missed.
            </Text>
          </View>
        ) : noMistakesInfo ? (
          <View className="bg-emerald-50 rounded-2xl border border-emerald-200 p-6 mb-5">
            <View className="flex-row items-center mb-2">
              <MaterialIcons name="check-circle" size={24} color="#15803d" />
              <Text className="text-lg font-black text-emerald-900 ml-2">No Mistakes in This Run!</Text>
            </View>
            <Text className="text-emerald-800 text-sm leading-5">
              You answered every graded step correctly in this run! Because BKT requires 95% confidence across multiple independent problems, continue with your next module activity or practice below to reach full mastery.
            </Text>
          </View>
        ) : error ? (
          <View className="bg-light-card rounded-2xl border border-light-border p-6 mb-5">
            <View className="flex-row items-center mb-2">
              <MaterialIcons name="info-outline" size={22} color="#b45309" />
              <Text className="text-base font-bold text-light-heading ml-2">AI Walkthrough Unavailable Right Now</Text>
            </View>
            <Text className="text-light-muted text-sm leading-5">{error}</Text>
            <Text className="text-light-muted text-xs mt-2">
              Your BKT Remediation Plan below is still active and sent to your teacher.
            </Text>
            <TouchableOpacity onPress={generate} className="bg-light-primary rounded-xl py-3 px-4 mt-4 self-start flex-row items-center">
              <MaterialIcons name="refresh" size={16} color="#ffffff" />
              <Text className="text-white font-bold text-xs ml-1.5">Retry AI Tutor Walkthrough</Text>
            </TouchableOpacity>
          </View>
        ) : (
          <View className="bg-light-card rounded-2xl border border-light-border p-5 mb-5 shadow-sm">
            <View className="flex-row items-center justify-between mb-3 pb-3 border-b border-light-border">
              <View className="flex-row items-center flex-1">
                <View className="w-8 h-8 rounded-full bg-amber-100 items-center justify-center mr-2.5">
                  <MaterialIcons name="auto-awesome" size={18} color="#d97706" />
                </View>
                <View className="flex-1">
                  <Text className="text-xs font-extrabold uppercase tracking-wider text-amber-700">
                    SINAG AI Tutor Walkthrough
                  </Text>
                  <Text className="text-base font-black text-light-heading" numberOfLines={2}>
                    {plan?.micro_skill_name || topic || plan?.skill_name || 'Step-by-Step Concept Review'}
                  </Text>
                </View>
              </View>
            </View>
            <MarkdownRenderer content={lesson} />
          </View>
        )}

        {/* 2. Teacher-Approved Practice & Follow-up Plan Card */}
        {planError ? <Text className="text-amber-700 text-xs mb-3">{planError}</Text> : null}

        {plan && (
          <View className="bg-light-card rounded-2xl border border-light-border p-5 shadow-sm">
            <View className="flex-row items-center justify-between flex-wrap gap-2 mb-3">
              <View className="flex-row items-center">
                <MaterialIcons name="route" size={20} color="#7A304A" />
                <Text className="text-base font-black text-light-heading ml-2">
                  BKT Mastery Recovery Plan
                </Text>
              </View>
              <View className={`px-3 py-1 rounded-full ${badge.bg}`}>
                <Text className={`text-xs font-extrabold ${badge.text}`}>{badge.label}</Text>
              </View>
            </View>

            {!plan.released_at ? (
              <View className="bg-amber-50 p-3.5 rounded-xl border border-amber-200 mb-3">
                <Text className="text-amber-900 font-bold text-xs">Sent to Your Teacher's Remediation Queue</Text>
                <Text className="text-amber-800 text-xs mt-1 leading-5">
                  Your teacher can see the steps you missed and approve a targeted Practice + Follow-up Check for you. Once your teacher releases it, the Start buttons will unlock right here!
                </Text>
              </View>
            ) : null}

            {([
              ['Step 1: Untimed Practice', 'Practice', plan.practice, plan.practice_attempt_id, 'Build confidence with hints and retries before the follow-up check.'],
              ['Step 2: Follow-up Mastery Check', 'Follow-up', plan.followup, plan.followup_attempt_id, 'Check this micro-skill with one fresh, independent question.'],
            ] as const).map(([stepTitle, label, assignment, run, subtitle]) => (
              <View
                key={label}
                className="p-4 rounded-xl bg-light-soft/50 border border-light-border mt-3"
              >
                <Text className="text-xs font-extrabold uppercase tracking-wider text-light-primary">
                  {stepTitle}
                </Text>
                <Text className="text-light-heading font-bold text-sm mt-0.5">
                  {assignment ? assignment.name : `${label} Activity (Pending Teacher Release)`}
                </Text>
                <Text className="text-light-muted text-xs mt-1">{subtitle}</Text>

                {assignment && canOpenAssignment(assignment) ? (
                  <TouchableOpacity
                    onPress={() =>
                      router.push({
                        pathname: remediationRoute(plan, label === 'Practice' ? 'practice' : 'followup'),
                        params: {
                          questId: assignment.quest_id,
                          assignmentId: assignment.id,
                          ...(run ? { attemptId: run } : {}),
                        },
                      } as any)
                    }
                    className="bg-light-primary rounded-xl py-3 px-4 mt-3 flex-row items-center justify-center"
                  >
                    <MaterialIcons name={run ? 'fact-check' : 'play-arrow'} size={18} color="#ffffff" />
                    <Text className="text-white font-bold text-sm ml-1.5">
                      {remediationRoute(plan, label === 'Practice' ? 'practice' : 'followup') === '/quest/adaptive' ? `Resume ${label}` : run ? `View ${label} Results` : `Start ${label}`}
                    </Text>
                  </TouchableOpacity>
                ) : assignment ? (
                  <View className="mt-2.5 flex-row items-center">
                    <MaterialIcons name="lock-clock" size={15} color="#707884" />
                    <Text className="text-light-muted text-xs ml-1.5">
                      {assignment.detail || 'Complete Step 1 Practice first to unlock Follow-up.'}
                    </Text>
                  </View>
                ) : null}
              </View>
            ))}

            {/* Progress Comparison Summary */}
            <View className="mt-4 pt-3 border-t border-light-border flex-row justify-between flex-wrap gap-2">
              <View>
                <Text className="text-[11px] font-bold uppercase text-light-muted">Original Quiz Accuracy</Text>
                <Text className="text-sm font-black text-light-heading mt-0.5">
                  {recordedAccuracy(plan.baseline_independent)}
                </Text>
              </View>
              <View className="items-end">
                <Text className="text-[11px] font-bold uppercase text-light-muted">Follow-up Accuracy</Text>
                <Text className="text-sm font-black text-light-primary mt-0.5">
                  {recordedAccuracy(plan.followup_independent)}
                </Text>
              </View>
            </View>
            <Text className="text-xs text-light-muted mt-2">{outcomeText(plan)}</Text>
          </View>
        )}
      </ScrollView>

      <View className="px-5 py-3 bg-light-card border-t border-light-border">
        <TouchableOpacity onPress={() => router.back()} className="bg-light-primary rounded-xl py-3.5 items-center justify-center flex-row">
          <MaterialIcons name="arrow-back" size={18} color="#ffffff" />
          <Text className="text-white font-bold text-sm ml-1.5">Back to Quiz Results</Text>
        </TouchableOpacity>
      </View>
    </StudentScreen>
  );
}
