import AdaptiveCelebration from '../../components/quest/AdaptiveCelebration';
import { LightArt } from '../../../../sinag_shared/mobileUI';
import React, { useEffect, useState } from 'react';
import { View, Text, TouchableOpacity, ScrollView, ActivityIndicator } from 'react-native';
import StudentScreen from '../../components/StudentScreen';
import { MaterialIcons, FontAwesome5 } from '@expo/vector-icons';
import { useRouter, useLocalSearchParams } from 'expo-router';
import api from '../../lib/api';
import { latexToReadable } from '../../lib/latexToReadable';
import { useAttemptReport } from '../../lib/useAttemptReport';

type ReviewStep = {
  step_id: string;
  problem_text: string;
  instruction: string;
  student_answer?: string | null;
  expected_answer: string | null;
  is_correct: boolean | null;
  used_hint: boolean | null;
};

export default function VictoryScreen() {
  const router = useRouter();
  const { questId, completionItemId, attemptId } = useLocalSearchParams<{
    questId: string;
    completionItemId?: string;
    attemptId?: string;
    failedTopics?: string;
  }>();
  const { report, error, queueError, queued, loading, reload } = useAttemptReport(questId, attemptId);
  const questConfirmed = report?.state === 'finalized';

  const [reviewSteps, setReviewSteps] = useState<ReviewStep[]>([]);
  const [reviewLoading, setReviewLoading] = useState(false);
  const [showAllSteps, setShowAllSteps] = useState(true);

  useEffect(() => {
    if (!questConfirmed || !questId || !attemptId) return;
    let cancelled = false;
    setReviewLoading(true);
    api
      .get(`/quests/${questId}/review/`, { params: { attempt_id: attemptId } })
      .then(res => {
        if (!cancelled && Array.isArray(res.data?.steps)) {
          setReviewSteps(res.data.steps);
        }
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setReviewLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [questConfirmed, questId, attemptId]);

  const moduleCompleted = report?.rewards.module_complete === true;
  const moduleReward = report?.rewards.module_xp ?? null;
  const skill = report?.skills[0];

  const correctCount = report?.first_response_accuracy.correct ?? 0;
  const totalSteps = report?.first_response_accuracy.denominator || report?.required_steps || 0;
  const scorePct =
    report?.first_response_accuracy.value != null
      ? Math.round(report.first_response_accuracy.value * 100)
      : null;
  const missedCount = Math.max(0, totalSteps - correctCount);
  const hasMistakes = missedCount > 0;

  const beforePct = skill?.mastery_before != null ? Math.round(skill.mastery_before * 100) : null;
  const afterPct = skill?.mastery_after != null ? Math.round(skill.mastery_after * 100) : null;
  const deltaPct =
    skill?.mastery_change != null
      ? Math.round(skill.mastery_change * 100)
      : beforePct != null && afterPct != null
      ? afterPct - beforePct
      : null;
  const goalPct = Math.round((report?.mastery_threshold ?? 0.95) * 100);
  const isMastered = report?.adaptive ? skill?.mastery_status === 'mastered' : afterPct != null && afterPct >= goalPct;

  const totalXpEarned =
    report?.rewards.earned_xp ??
    (report?.rewards.step_xp != null ? report.rewards.step_xp + (report.rewards.module_xp ?? 0) : null);
  const badgeName = report?.rewards.new_badges[0]?.name ?? null;

  const excludedReasons = skill?.excluded_observations ? Object.keys(skill.excluded_observations) : [];
  const excludedExplain =
    report?.mode === 'practice'
      ? 'Practice mode builds confidence without changing your formal BKT mastery rating.'
      : excludedReasons.includes('hinted')
      ? 'Steps where an AI Hint was used do not change independent BKT mastery.'
      : excludedReasons.includes('previously_seen')
      ? 'Repeating previously seen steps records your quiz score above without inflating BKT mastery.'
      : excludedReasons.length > 0
      ? 'This run awaits teacher evidence review before updating BKT mastery.'
      : null;

  return (
    <StudentScreen className="flex-1 bg-light-bg relative">
      <ScrollView className="flex-1 px-5 pt-6 z-10" contentContainerStyle={{ paddingBottom: 40 }}>
        {questConfirmed && report?.adaptive && <AdaptiveCelebration result={report.adaptive} />}
        {/* Header Banner */}
        <View className="items-center mb-6">
          {questConfirmed && <LightArt kind="seal" size={84} />}
          <View
            className={`px-3.5 py-1 rounded-full mt-2 mb-2 ${
              !questConfirmed
                ? 'bg-amber-100'
                : scorePct === 100
                ? 'bg-emerald-100'
                : (scorePct ?? 0) >= 70
                ? 'bg-sky-100'
                : 'bg-amber-100'
            }`}
          >
            <Text
              className={`text-xs font-extrabold uppercase tracking-wider ${
                !questConfirmed
                  ? 'text-amber-800'
                  : scorePct === 100
                  ? 'text-emerald-800'
                  : (scorePct ?? 0) >= 70
                  ? 'text-sky-800'
                  : 'text-amber-800'
              }`}
            >
              {!questConfirmed
                ? loading
                  ? 'Checking Results...'
                  : 'Syncing Submission'
                : report?.mode === 'practice'
                ? 'Practice Complete'
                : scorePct === 100
                ? 'Perfect Quiz Score!'
                : (scorePct ?? 0) >= 70
                ? 'Great Effort!'
                : 'Quiz Completed · Review Recommended'}
            </Text>
          </View>
          <Text className="text-2xl font-black text-light-heading text-center">
            {report?.quest_name || (questConfirmed ? 'Quest Results' : 'Checking Results')}
          </Text>
          {skill?.skill_name ? (
            <Text className="text-sm font-bold text-light-primary mt-1 text-center">{skill.skill_name}</Text>
          ) : null}
        </View>

        {/* Sync / Offline Notice */}
        {(error || queueError || queued.pending.length > 0 || queued.needsAttention.length > 0) && (
          <View className="bg-amber-50 p-4 rounded-2xl border border-amber-200 mb-5">
            {error ? (
              <Text className="text-amber-900 text-sm">
                {report ? 'Showing last confirmed results. ' : ''}
                {error}
              </Text>
            ) : null}
            {queueError ? <Text className="text-amber-900 text-sm">{queueError}</Text> : null}
            {queued.pending.length > 0 && (
              <Text className="text-amber-900 text-sm">
                {queued.pending.length} saved answer(s) are still syncing with the server.
              </Text>
            )}
            {queued.needsAttention.length > 0 && (
              <Text className="text-amber-900 text-sm">
                {queued.needsAttention.length} saved submission(s) need attention.
              </Text>
            )}
            <TouchableOpacity onPress={() => void reload()} className="mt-2 self-start bg-amber-600 px-3.5 py-1.5 rounded-lg">
              <Text className="text-white font-bold text-xs">Refresh Results</Text>
            </TouchableOpacity>
          </View>
        )}

        {/* Module Completed Banner */}
        {moduleCompleted && (
          <View className="bg-emerald-50 p-4 rounded-2xl border border-emerald-300 mb-5 flex-row items-center">
            <MaterialIcons name="emoji-events" size={26} color="#15803d" />
            <View className="ml-3 flex-1">
              <Text className="text-emerald-900 font-black text-base">Module Completed!</Text>
              <Text className="text-emerald-800 text-xs mt-0.5">
                {moduleReward && moduleReward > 0
                  ? `You earned +${moduleReward} bonus Module XP in this run!`
                  : 'All published activities in this module are complete.'}
              </Text>
            </View>
          </View>
        )}

        {/* Badge Unlocked Card */}
        {badgeName && (
          <View className="bg-light-card p-5 rounded-2xl items-center border border-light-border shadow-sm mb-5 flex-row">
            <View className="w-14 h-14 rounded-full bg-light-soft items-center justify-center border-2 border-light-primary/20 mr-4">
              <FontAwesome5 name="award" size={26} color="#7A304A" />
            </View>
            <View className="flex-1">
              <Text className="text-light-primary font-bold tracking-widest uppercase text-xs">New Badge Unlocked</Text>
              <Text className="text-lg font-black text-light-heading mt-0.5">{badgeName}</Text>
            </View>
          </View>
        )}

        {/* 1. Primary Score & XP Summary Row */}
        <View className="flex-row gap-3.5 mb-5">
          {/* Quiz Score Card */}
          <View className="flex-1 bg-light-card p-5 rounded-2xl border border-light-border items-center justify-center shadow-sm">
            <View className="w-10 h-10 rounded-full bg-light-soft items-center justify-center mb-2">
              <MaterialIcons name="fact-check" size={22} color="#7A304A" />
            </View>
            <Text className="text-light-muted text-xs font-bold uppercase tracking-wider">Quiz Score</Text>
            {loading && !report ? (
              <ActivityIndicator size="small" color="#7A304A" className="my-2" />
            ) : (
              <>
                <Text className="text-3xl font-black text-light-heading mt-1">
                  {scorePct !== null ? `${correctCount}/${totalSteps}` : '--'}
                </Text>
                <View className="bg-light-soft px-3 py-1 rounded-full mt-2">
                  <Text className="text-light-primary font-extrabold text-xs">
                    {scorePct !== null ? `${scorePct}% Accuracy` : 'Pending'}
                  </Text>
                </View>
              </>
            )}
          </View>

          {/* XP Earned Card */}
          <View className="flex-1 bg-light-card p-5 rounded-2xl border border-light-border items-center justify-center shadow-sm">
            <View className="w-10 h-10 rounded-full bg-orange-50 items-center justify-center mb-2">
              <MaterialIcons name="local-fire-department" size={24} color="#f96800" />
            </View>
            <Text className="text-light-muted text-xs font-bold uppercase tracking-wider">XP Reward</Text>
            {loading && !report ? (
              <ActivityIndicator size="small" color="#f96800" className="my-2" />
            ) : (
              <>
                <Text className="text-3xl font-black text-light-heading mt-1">
                  {totalXpEarned !== null ? `+${totalXpEarned}` : '+0'}
                </Text>
                <View className="bg-orange-50 px-3 py-1 rounded-full mt-2">
                  <Text className="text-orange-700 font-extrabold text-xs">
                    {totalXpEarned !== null ? 'XP Confirmed' : 'Previously Rewarded'}
                  </Text>
                </View>
              </>
            )}
          </View>
        </View>

        {/* 2. BKT Skill Mastery & Adaptive Guidance Card */}
        <View className="w-full bg-light-card p-5 rounded-2xl border border-light-border shadow-sm mb-5">
          <View className="flex-row justify-between items-start mb-3">
            <View className="flex-1 mr-3">
              <View className="flex-row items-center">
                <MaterialIcons name="psychology" size={18} color="#7A304A" />
                <Text className="text-light-primary text-xs font-extrabold uppercase tracking-wider ml-1.5">
                  BKT Skill Mastery
                </Text>
              </View>
              <Text className="text-lg font-black text-light-heading mt-1">
                {skill?.skill_name ?? 'Topic Mastery'}
              </Text>
            </View>
            <View className="items-end">
              <Text className="text-3xl font-black text-light-primary">
                {afterPct === null ? '--' : `${afterPct}%`}
              </Text>
              {deltaPct !== null && (
                <Text
                  className={`text-xs font-extrabold ${
                    deltaPct > 0 ? 'text-emerald-700' : deltaPct < 0 ? 'text-amber-700' : 'text-light-muted'
                  }`}
                >
                  {beforePct !== null ? `${beforePct}% → ${afterPct}% ` : ''}
                  ({deltaPct > 0 ? `+${deltaPct}%` : `${deltaPct}%`})
                </Text>
              )}
            </View>
          </View>

          {/* Progress Bar with 95% Goal Marker */}
          <View className="w-full h-4 bg-light-track rounded-full overflow-hidden relative">
            <View
              style={{ width: `${Math.min(100, Math.max(0, afterPct ?? 0))}%` }}
              className={`h-full rounded-full ${
                isMastered ? 'bg-emerald-600' : (afterPct ?? 0) < 40 ? 'bg-amber-500' : 'bg-light-primary'
              }`}
            />
          </View>
          <View className="flex-row justify-between items-center mt-1.5">
            <Text className="text-[11px] font-bold text-light-muted">0% Beginner</Text>
            <Text className="text-[11px] font-extrabold text-light-primary">Goal: {goalPct}% Mastery</Text>
          </View>

          {/* Plain-English BKT Explanation */}
          <View
            className={`mt-4 p-3.5 rounded-xl border ${
              isMastered
                ? 'bg-emerald-50 border-emerald-200'
                : hasMistakes
                ? 'bg-amber-50 border-amber-200'
                : 'bg-light-soft/70 border-light-border'
            }`}
          >
            <Text
              className={`text-sm font-bold ${
                isMastered ? 'text-emerald-900' : hasMistakes ? 'text-amber-900' : 'text-light-heading'
              }`}
            >
              {isMastered
                ? '🎉 Skill Mastered! You reached the 95% BKT threshold.'
                : hasMistakes
                ? `🛟 BKT Adaptive Support: You missed ${missedCount} step${missedCount === 1 ? '' : 's'} (${correctCount}/${totalSteps} correct).`
                : afterPct !== null
                ? `📈 Great job getting ${correctCount}/${totalSteps} correct! Your BKT mastery is now ${afterPct}%.`
                : 'Quiz score recorded above.'}
            </Text>
            <Text
              className={`text-xs mt-1 leading-5 ${
                isMastered ? 'text-emerald-800' : hasMistakes ? 'text-amber-800' : 'text-light-muted'
              }`}
            >
              {isMastered
                ? 'You have demonstrated strong independent mastery of this topic. Connected topics on your Skill Tree are ready!'
                : hasMistakes
                ? 'SINAG BKT identified the exact steps that lowered your mastery. Open the AI Tutor Review below for a personalized step-by-step walkthrough and remediation plan.'
                : afterPct !== null
                ? `BKT starts at 30% and updates after each new unassisted assessment step until you reach ${goalPct}%. ${excludedExplain || 'Keep completing activities on this topic to reach 95%!'}`
                : excludedExplain || 'Complete an unassisted assessment on new questions to update your BKT Skill Mastery.'}
            </Text>
          </View>

          {/* Adaptive Action Buttons inside BKT Card */}
          {questConfirmed && attemptId && report?.mode === 'assessment' && hasMistakes && (
            <TouchableOpacity
              className="w-full bg-amber-500 py-3.5 px-4 rounded-xl flex-row justify-center items-center mt-4 shadow-sm"
              onPress={() =>
                router.push({
                  pathname: '/quest/remedial-sandbox',
                  params: { attemptId, skillId: skill?.skill_id, questId },
                } as any)
              }
            >
              <MaterialIcons name="auto-awesome" size={20} color="#ffffff" />
              <Text className="text-white font-black text-sm ml-2">
                Open AI Tutor & BKT Remediation ({missedCount} Missed)
              </Text>
            </TouchableOpacity>
          )}

          {skill?.next_action?.kind === 'practice' && (
            <TouchableOpacity
              className="w-full bg-light-primary py-3.5 px-4 rounded-xl flex-row justify-center items-center mt-3"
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
              <MaterialIcons name="play-circle-fill" size={20} color="#ffffff" />
              <Text className="text-white font-bold text-sm ml-2">{skill.next_action.label}</Text>
            </TouchableOpacity>
          )}
        </View>

        {/* 3. Inline Step-by-Step Answer Breakdown */}
        {questConfirmed && (
          <View className="w-full bg-light-card p-5 rounded-2xl border border-light-border shadow-sm mb-6">
            <TouchableOpacity
              className="flex-row items-center justify-between"
              onPress={() => setShowAllSteps(prev => !prev)}
            >
              <View className="flex-row items-center">
                <MaterialIcons name="assignment-turned-in" size={20} color="#7A304A" />
                <Text className="text-base font-black text-light-heading ml-2">
                  Question-by-Question Review ({correctCount}/{totalSteps})
                </Text>
              </View>
              <MaterialIcons
                name={showAllSteps ? 'expand-less' : 'expand-more'}
                size={24}
                color="#7A304A"
              />
            </TouchableOpacity>

            {showAllSteps && (
              <View className="mt-4">
                {reviewLoading ? (
                  <ActivityIndicator size="small" color="#7A304A" className="my-4" />
                ) : reviewSteps.length === 0 ? (
                  <Text className="text-light-muted text-xs">
                    Step-by-step details are not available for this run.
                  </Text>
                ) : (
                  reviewSteps.map((step, index) => {
                    const correct = step.is_correct === true;
                    return (
                      <View
                        key={step.step_id || index}
                        className={`p-4 rounded-xl border mb-3 ${
                          correct
                            ? 'bg-emerald-50/50 border-emerald-200'
                            : 'bg-rose-50/50 border-rose-200'
                        }`}
                      >
                        <View className="flex-row items-center justify-between mb-1.5">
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
                              Step {index + 1} · {correct ? 'Correct' : 'Incorrect'}
                            </Text>
                          </View>
                          {step.used_hint && (
                            <View className="bg-amber-100 px-2 py-0.5 rounded-full">
                              <Text className="text-[10px] font-bold text-amber-800">Hint Used</Text>
                            </View>
                          )}
                        </View>

                        <Text className="text-light-heading font-bold text-sm leading-5">
                          {latexToReadable(step.problem_text || '')}
                        </Text>
                        {step.instruction ? (
                          <Text className="text-light-muted text-xs mt-1">
                            {latexToReadable(step.instruction)}
                          </Text>
                        ) : null}

                        <View className="mt-2.5 pt-2.5 border-t border-light-border/60 flex-row flex-wrap gap-4">
                          <View className="flex-1 min-w-[120px]">
                            <Text className="text-[10px] font-bold uppercase text-light-muted">Your Answer</Text>
                            <Text
                              className={`text-sm font-bold mt-0.5 ${
                                correct ? 'text-emerald-800' : 'text-rose-700'
                              }`}
                            >
                              {step.student_answer || 'Recorded'}
                            </Text>
                          </View>
                          <View className="flex-1 min-w-[120px]">
                            <Text className="text-[10px] font-bold uppercase text-light-muted">
                              Correct Answer
                            </Text>
                            <Text className="text-sm font-bold text-light-heading mt-0.5">
                              {step.expected_answer || 'Verified by grading rule'}
                            </Text>
                          </View>
                        </View>
                      </View>
                    );
                  })
                )}
              </View>
            )}
          </View>
        )}

        {/* Primary Navigation Footer */}
        <View className="w-full gap-3">
          <TouchableOpacity
            className="w-full py-4 rounded-xl flex-row justify-center items-center bg-light-primary shadow-sm"
            onPress={() => {
              if (report?.module_id) {
                router.replace({
                  pathname: '/curriculum/module/[moduleId]',
                  params: { moduleId: report.module_id },
                } as any);
              } else {
                router.replace('/(tabs)/skill-tree' as any);
              }
            }}
          >
            <MaterialIcons name={report?.module_id ? 'menu-book' : 'account-tree'} size={20} color="#ffffff" />
            <Text className="text-white font-black text-base ml-2">
              {report?.module_id ? 'Return to Module' : 'Return to Skill Tree'}
            </Text>
          </TouchableOpacity>

          <View className="flex-row gap-3">
            <TouchableOpacity
              className="flex-1 py-3 rounded-xl items-center justify-center bg-light-track border border-light-border flex-row"
              onPress={() => router.push({ pathname: '/quest/analytics', params: { questId, attemptId } } as any)}
            >
              <MaterialIcons name="insights" size={16} color="#7A304A" />
              <Text className="text-light-heading font-bold text-xs ml-1.5">Detailed Attempt Log</Text>
            </TouchableOpacity>

            <TouchableOpacity
              className="flex-1 py-3 rounded-xl items-center justify-center bg-light-track border border-light-border flex-row"
              onPress={() => router.replace('/(tabs)' as any)}
            >
              <MaterialIcons name="home" size={16} color="#7A304A" />
              <Text className="text-light-heading font-bold text-xs ml-1.5">Student Home</Text>
            </TouchableOpacity>
          </View>
        </View>
      </ScrollView>
    </StudentScreen>
  );
}
