import React from 'react';
import { Text, TouchableOpacity, View, ScrollView, ActivityIndicator } from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import { useRouter, useLocalSearchParams } from 'expo-router';
import StudentScreen from '../../components/StudentScreen';
import { useAttemptReport } from '../../lib/useAttemptReport';
import { formatAccuracy } from '../../lib/attemptReport';

const probability = (value: number | null) => value === null ? 'Not assessed' : `${(value * 100).toFixed(1)}%`;
const xp = (value: number | null) => value === null ? 'Unavailable' : `${value} XP`;

export default function AnalyticsScreen() {
  const router = useRouter();
  const { questId, attemptId, returnToQuiz } = useLocalSearchParams<{ questId?: string; attemptId?: string; returnToQuiz?: string }>();
  const { report, error, queueError, loading, queued, reload } = useAttemptReport(questId, attemptId);

  const correctCount = report?.first_response_accuracy.correct ?? 0;
  const totalSteps = report?.first_response_accuracy.denominator || report?.required_steps || 0;
  const missedCount = Math.max(0, totalSteps - correctCount);

  return (
    <StudentScreen className="flex-1 bg-light-bg">
      <View className="flex-row items-center justify-between px-5 py-4 bg-light-card border-b border-light-border">
        <TouchableOpacity accessibilityLabel="Go back" onPress={() => router.canGoBack() ? router.back() : router.replace('/(tabs)' as any)}>
          <MaterialIcons name="arrow-back" size={26} color="#7A304A" />
        </TouchableOpacity>
        <Text className="text-lg font-black text-light-heading">Detailed Attempt Log</Text>
        <TouchableOpacity accessibilityLabel="Refresh results" onPress={() => void reload()}>
          <MaterialIcons name="refresh" size={24} color="#7A304A" />
        </TouchableOpacity>
      </View>

      <ScrollView contentContainerStyle={{ padding: 20, paddingBottom: 48 }}>
        {loading && !report && <ActivityIndicator color="#7A304A" size="large" />}
        {!questId || !attemptId ? <Text className="text-light-muted">Open a saved run from its quest to view its results.</Text> : null}

        {error ? (
          <View className="p-4 mb-4 rounded-2xl bg-light-soft border border-light-border">
            <Text className="text-light-heading font-bold">{report ? 'Showing last confirmed results' : 'Results unavailable'}</Text>
            <Text className="text-light-muted mt-2">{error}</Text>
            <TouchableOpacity onPress={() => void reload()} className="mt-3"><Text className="text-light-primary font-bold">Retry</Text></TouchableOpacity>
          </View>
        ) : null}

        {(queued.pending.length > 0 || queued.needsAttention.length > 0 || queueError) && (
          <View className="p-5 mb-4 rounded-2xl bg-amber-50 border border-amber-200">
            <Text className="text-amber-900 font-bold">Saved on this device</Text>
            <Text className="text-amber-800 text-xs mt-1">{queued.pending.length} pending server validation · {queued.needsAttention.length} need attention</Text>
            <Text className="text-amber-800 text-xs mt-1">Pending answers refresh automatically once synchronized.</Text>
            {queued.needsAttention.length > 0 && <Text className="text-amber-900 text-xs mt-2">Some saved submissions could not be verified. Return to the activity or ask your teacher.</Text>}
            {queueError ? <Text className="text-amber-900 text-xs mt-2">{queueError}</Text> : null}
          </View>
        )}

        {report && (
          <>
            {/* Overview & Score Card */}
            <View className="bg-light-card rounded-2xl p-5 mb-4 border border-light-border shadow-sm">
              <View className="flex-row items-center justify-between flex-wrap gap-2">
                <Text className="text-xl font-black text-light-heading flex-1">{report.quest_name}</Text>
                <View className="bg-light-soft px-3 py-1 rounded-full">
                  <Text className="text-light-primary font-extrabold text-xs uppercase">
                    {report.mode === 'practice' ? 'Practice' : 'Assessment'} · {report.state === 'finalized' ? 'Completed' : report.state.replace(/_/g, ' ')}
                  </Text>
                </View>
              </View>
              <Text className="text-light-muted text-xs mt-2">
                Started {new Date(report.started_at).toLocaleString()} · {report.graded_steps} of {report.required_steps} steps graded
              </Text>

              <View className="flex-row gap-3 mt-4 pt-4 border-t border-light-border">
                <View className="flex-1 bg-light-soft/50 p-3.5 rounded-xl">
                  <Text className="text-[11px] font-bold uppercase text-light-muted">Quiz Accuracy</Text>
                  <Text className="text-xl font-black text-light-heading mt-1">
                    {formatAccuracy(report.first_response_accuracy)}
                  </Text>
                </View>
                <View className="flex-1 bg-light-soft/50 p-3.5 rounded-xl">
                  <Text className="text-[11px] font-bold uppercase text-light-muted">Total XP Earned</Text>
                  <Text className="text-xl font-black text-light-primary mt-1">
                    {xp(report.rewards.earned_xp)}
                  </Text>
                </View>
              </View>
            </View>

            {/* BKT Skill Mastery Breakdown */}
            {report.skills.map(skill => {
              const afterPct = skill.mastery_after != null ? Math.round(skill.mastery_after * 100) : null;
              return (
                <View key={skill.skill_id} className="bg-light-card rounded-2xl p-5 mb-4 border border-light-border shadow-sm">
                  <View className="flex-row items-center justify-between">
                    <View className="flex-1 mr-3">
                      <Text className="text-xs font-extrabold uppercase tracking-wider text-light-primary">BKT Skill Mastery</Text>
                      <Text className="text-lg font-black text-light-heading mt-0.5">{skill.skill_name}</Text>
                    </View>
                    <Text className="text-2xl font-black text-light-primary">
                      {afterPct !== null ? `${afterPct}%` : '--'}
                    </Text>
                  </View>

                  <View className="w-full h-3 bg-light-track rounded-full overflow-hidden mt-3">
                    <View style={{ width: `${Math.min(100, Math.max(0, afterPct ?? 0))}%` }} className="h-full bg-light-primary rounded-full" />
                  </View>

                  <Text className="text-light-heading font-bold text-xs mt-3">
                    Before → After Quiz: {probability(skill.mastery_before)} → {probability(skill.mastery_after)}
                  </Text>
                  <Text className="text-light-muted text-xs mt-1">
                    {skill.eligible_observations} independent step(s) updated BKT ·{' '}
                    {skill.mastery_change === null
                      ? 'No mastery change'
                      : `${skill.mastery_change >= 0 ? '+' : ''}${(skill.mastery_change * 100).toFixed(1)} percentage points`}
                  </Text>
                  {Object.entries(skill.excluded_observations).map(([reason, count]) => (
                    <Text key={reason} className="text-light-muted text-xs mt-1">
                      Note: {count} step(s) excluded from BKT update ({reason.replace(/_/g, ' ')})
                    </Text>
                  ))}

                  {missedCount > 0 && report.state === 'finalized' && report.mode === 'assessment' && (
                    <TouchableOpacity
                      className="bg-amber-500 rounded-xl py-2.5 px-4 mt-3.5 flex-row items-center justify-center"
                      onPress={() => router.push({ pathname: '/quest/remedial-sandbox', params: { attemptId, skillId: skill.skill_id, questId } } as any)}
                    >
                      <MaterialIcons name="auto-awesome" size={16} color="#ffffff" />
                      <Text className="text-white text-center font-bold text-xs ml-1.5">Open AI Tutor & BKT Remediation</Text>
                    </TouchableOpacity>
                  )}

                  {skill.next_action?.kind === 'practice' ? (
                    <TouchableOpacity
                      className="bg-light-primary rounded-xl p-3.5 mt-3"
                      onPress={() =>
                        router.push({
                          pathname: '/quest/splash',
                          params: {
                            questId: skill.next_action!.quest_id,
                            assignmentId: skill.next_action!.assignment_id,
                            completionItemId: skill.next_action!.completion_item_id,
                          },
                        } as any)
                      }
                    >
                      <Text className="text-white text-center font-bold">{skill.next_action.label}</Text>
                    </TouchableOpacity>
                  ) : null}
                </View>
              );
            })}

            {/* Reward Ledger Summary */}
            <View className="bg-light-card rounded-2xl p-5 mb-4 border border-light-border shadow-sm">
              <Text className="text-base font-black text-light-heading">Reward Breakdown</Text>
              <Text className="text-light-muted text-xs mt-2">
                Step XP: {xp(report.rewards.step_xp)} · Module Bonus: {xp(report.rewards.module_xp)} · Hint Cost: {xp(report.rewards.hint_cost)}
              </Text>
              {report.rewards.new_badges.map(badge => (
                <View key={badge.award_id} className="bg-light-soft p-3.5 rounded-xl mt-3">
                  <Text className="text-light-heading font-bold text-sm">Badge Unlocked: {badge.name}</Text>
                </View>
              ))}
            </View>
          </>
        )}

        {/* Navigation Actions */}
        <View className="w-full max-w-[480px] self-center mt-1">
          {report && report.review_available && (
            <TouchableOpacity
              className="bg-light-primary rounded-xl py-2.5 px-4 mb-2.5 flex-row items-center justify-center"
              onPress={() => router.push({ pathname: '/quest/review', params: { questId, attemptId } } as any)}
            >
              <MaterialIcons name="assignment-turned-in" size={16} color="#ffffff" />
              <Text className="text-white text-center font-bold text-sm ml-1.5">Review Submitted Answers</Text>
            </TouchableOpacity>
          )}

          {report && !report.review_available && report.state !== 'cancelled' && (
            <TouchableOpacity
              className="bg-light-primary rounded-xl py-2.5 px-4 mb-2.5 flex-row items-center justify-center"
              onPress={() => {
                if (returnToQuiz === '1' && router.canGoBack()) router.back();
                else router.replace({ pathname: '/quest/splash', params: { questId, completionItemId: report.completion_item_id, assignmentId: report.assignment_id } } as any);
              }}
            >
              <Text className="text-white text-center font-bold text-sm">Return to Activity</Text>
            </TouchableOpacity>
          )}

          <View className="flex-row gap-2.5">
            {report?.module_id ? (
              <TouchableOpacity
                className="flex-1 bg-light-card py-2.5 px-3 rounded-xl border border-light-border flex-row items-center justify-center"
                onPress={() => router.replace({ pathname: '/curriculum/module/[moduleId]', params: { moduleId: report.module_id } } as any)}
              >
                <MaterialIcons name="menu-book" size={16} color="#7A304A" />
                <Text className="text-light-heading text-center font-bold text-xs ml-1.5">Return to Module</Text>
              </TouchableOpacity>
            ) : null}

            <TouchableOpacity
              onPress={() => router.replace('/(tabs)' as any)}
              className="flex-1 bg-light-card py-2.5 px-3 rounded-xl border border-light-border flex-row items-center justify-center"
            >
              <MaterialIcons name="home" size={16} color="#7A304A" />
              <Text className="text-light-heading text-center font-bold text-xs ml-1.5">Return to Home</Text>
            </TouchableOpacity>
          </View>
        </View>
      </ScrollView>
    </StudentScreen>
  );
}
