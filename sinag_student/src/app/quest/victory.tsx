import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { Feather, MaterialIcons } from '@expo/vector-icons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import AdaptiveCelebration from '../../components/quest/AdaptiveCelebration';
import api from '../../lib/api';
import { latexToReadable } from '../../lib/latexToReadable';
import { useAttemptReport } from '../../lib/useAttemptReport';
import {
  AppHeader,
  Card,
  ChunkyButton,
  Screen,
  SkillStrengthBadge,
  colors,
  radius,
  shadows,
  space,
  typography,
} from '../../../../sinag_shared/ui';
import { masteryPresentation } from '../../lib/masteryPresentation';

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
  }>();

  const { report, error, queueError, queued, loading, reload } = useAttemptReport(questId, attemptId);
  const questConfirmed = report?.state === 'finalized';
  const followup = report?.mastery_followup;

  const [reviewSteps, setReviewSteps] = useState<ReviewStep[]>([]);
  const [reviewLoading, setReviewLoading] = useState(false);
  const [showAllSteps, setShowAllSteps] = useState(true);
  const [reviewExpanded, setReviewExpanded] = useState(false);

  useEffect(() => {
    if (!questConfirmed || !questId || !attemptId) return;
    let cancelled = false;
    setReviewLoading(true);
    api
      .get(`/quests/${questId}/review/`, { params: { attempt_id: attemptId } })
      .then((res) => {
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

  const beforePct = skill?.mastery_before != null ? Math.round(skill.mastery_before * 100) : null;
  const afterPct = skill?.mastery_after != null ? Math.round(skill.mastery_after * 100) : null;
  const deltaPct =
    skill?.mastery_change != null
      ? Math.round(skill.mastery_change * 100)
      : beforePct != null && afterPct != null
      ? afterPct - beforePct
      : null;

  const pres = masteryPresentation(skill?.mastery_after, skill?.mastery_status);
  const totalXpEarned =
    report?.rewards.earned_xp ??
    (report?.rewards.step_xp != null
      ? report.rewards.step_xp + (report.rewards.module_xp ?? 0)
      : null);
  const badgeName = report?.rewards.new_badges[0]?.name ?? null;

  return (
    <Screen>
      {questConfirmed && report?.adaptive && <AdaptiveCelebration result={report.adaptive} />}

      {/* Top Header Card */}
      <View style={styles.headerHero}>
        <View style={styles.celebrationCircle}>
          <MaterialIcons name="emoji-events" size={44} color={colors.gold} />
        </View>

        <View style={styles.statusPill}>
          <Text style={styles.statusPillText}>
            {!questConfirmed
              ? loading
                ? 'Checking Results...'
                : 'Syncing Submission'
              : report?.is_homework
              ? 'Homework Submitted'
              : report?.mode === 'practice'
              ? 'Practice Complete'
              : scorePct === 100
              ? 'Perfect score'
              : (scorePct ?? 0) >= 70
              ? 'Great Effort!'
              : 'Attempt complete'}
          </Text>
        </View>

        <Text style={styles.questTitle}>
          {report?.quest_name || (questConfirmed ? 'Quest Summary' : 'Recording Progress')}
        </Text>
        {skill?.skill_name ? (
          <Text style={styles.skillSubtitle}>{skill.skill_name}</Text>
        ) : null}
      </View>

      {/* Sync Warning if any */}
      {(Boolean(error) || Boolean(queueError) || queued.pending.length > 0) && (
        <Card style={styles.syncNoticeCard}>
          <Feather name="info" size={18} color={colors.warning} />
          <Text style={styles.syncNoticeText}>
            {error || queueError || `${queued.pending.length} saved answer(s) are syncing with the server.`}
          </Text>
          <TouchableOpacity onPress={() => void reload()} style={styles.refreshBtn}>
            <Text style={styles.refreshBtnText}>Refresh</Text>
          </TouchableOpacity>
        </Card>
      )}

      {questConfirmed && followup && (
        <Card style={styles.syncNoticeCard}>
          <Feather name="book-open" size={18} color={colors.brand} />
          <Text style={styles.syncNoticeText}>
            {followup.status === 'ready'
              ? 'Your next question is ready.'
              : followup.status === 'completed'
              ? 'Progress saved.'
              : followup.status === 'awaiting_teacher'
              ? 'Awaiting teacher approval.'
              : followup.status === 'rejected'
              ? 'Waiting for your teacher.'
              : ['queued', 'running'].includes(followup.status)
              ? 'Preparing your next question.'
              : 'Ask your teacher to continue.'}
          </Text>
          {followup.status === 'ready' && followup.quest_id && followup.assignment_id ? (
            <TouchableOpacity onPress={() => router.push({ pathname: '/quest/quiz', params: {
              questId: followup.quest_id!, assignmentId: followup.assignment_id!,
            } })} style={styles.refreshBtn}>
              <Text style={styles.refreshBtnText}>Continue topic</Text>
            </TouchableOpacity>
          ) : (
            <TouchableOpacity onPress={() => void reload()} style={styles.refreshBtn}>
              <Text style={styles.refreshBtnText}>Refresh</Text>
            </TouchableOpacity>
          )}
        </Card>
      )}

      {/* Module Complete Banner */}
      {moduleCompleted && (
        <Card style={styles.moduleCompleteCard}>
          <Feather name="award" size={24} color={colors.success} />
          <View style={styles.moduleCompleteCopy}>
            <Text style={styles.moduleCompleteTitle}>Module complete</Text>
            <Text style={styles.moduleCompleteSub}>
              {moduleReward && moduleReward > 0
                ? `+${moduleReward} bonus XP`
                : 'All activities finished.'}
            </Text>
          </View>
        </Card>
      )}

      {/* Badge Unlocked Banner */}
      {Boolean(badgeName) && (
        <Card style={styles.badgeUnlockedCard}>
          <View style={styles.badgeIconBox}>
            <MaterialIcons name="workspace-premium" size={26} color={colors.gold} />
          </View>
          <View style={styles.badgeCopy}>
            <Text style={styles.badgeEyebrow}>NEW BADGE UNLOCKED</Text>
            <Text style={styles.badgeName}>{badgeName}</Text>
          </View>
        </Card>
      )}

      {/* Primary Score & XP Tiles */}
      <View style={styles.summaryTilesRow}>
        <Card style={styles.summaryTile}>
          <View style={styles.summaryTileIconBox}>
            <MaterialIcons name="fact-check" size={22} color={colors.brand} />
          </View>
          <Text style={styles.summaryTileLabel}>ACCURACY</Text>
          <Text style={styles.summaryTileValue}>
            {scorePct !== null ? `${correctCount}/${totalSteps}` : '--'}
          </Text>
          <Text style={styles.summaryTileSub}>
            {scorePct !== null ? `${scorePct}% correct` : 'Pending'}
          </Text>
        </Card>

        <Card style={styles.summaryTile}>
          <View style={[styles.summaryTileIconBox, { backgroundColor: colors.goldSoft }]}>
            <MaterialIcons name="bolt" size={24} color={colors.action} />
          </View>
          <Text style={styles.summaryTileLabel}>XP REWARD</Text>
          <Text style={[styles.summaryTileValue, { color: colors.action }]}>
            {totalXpEarned !== null ? `+${totalXpEarned}` : '+0'}
          </Text>
          <Text style={styles.summaryTileSub}>XP Earned</Text>
        </Card>
      </View>

      {/* Skill Strength Card (or Homework Summary when disconnected from BKT mastery) */}
      {report?.is_homework ? (
        <Card variant="elevated" style={styles.strengthCard}>
          <View style={styles.strengthHeaderRow}>
            <View style={styles.strengthCopy}>
              <Text style={styles.strengthEyebrow}>HOMEWORK RECORDED</Text>
              <Text style={styles.strengthSkillTitle}>
                {skill?.skill_name ?? 'Class Assignment'}
              </Text>
            </View>
            <MaterialIcons name="assignment-turned-in" size={28} color={colors.success} />
          </View>
          <View style={styles.explanationBox}>
            <Text style={styles.explanationTitle}>
              Your score and XP have been saved for your teacher.
            </Text>
            <Text style={styles.explanationSub}>
              Homework assignments do not change your Skill Tree mastery progress.
            </Text>
          </View>
        </Card>
      ) : (
        <Card variant="elevated" style={styles.strengthCard}>
          <View style={styles.strengthHeaderRow}>
            <View style={styles.strengthCopy}>
              <Text style={styles.strengthEyebrow}>SKILL STRENGTH</Text>
              <Text style={styles.strengthSkillTitle}>
                {skill?.skill_name ?? 'Topic Mastery'}
              </Text>
            </View>
            <SkillStrengthBadge
              strength={pres.strength}
              showLabel
              showPips
              size="md"
            />
          </View>

          {/* Plain-Language Explanation */}
          <View style={styles.explanationBox}>
            <Text style={styles.explanationTitle}>
              {pres.strength === 'mastered'
                ? 'Topic mastered'
                : pres.strength === 'strong'
                ? 'Keep practicing to reach mastery.'
                : pres.strength === 'learning'
                ? 'Review, then try another question.'
                : 'Practice to build your skills.'}
            </Text>
            {deltaPct !== null && deltaPct > 0 && (
              <Text style={styles.explanationSub}>
                +{deltaPct} mastery points
              </Text>
            )}
            <Text style={styles.explanationSub}>
              {pres.percent !== null ? `Mastery Progress: ${pres.percent}% · ` : ''}Score and mastery are measured separately.
            </Text>
            {report?.adaptive && !pres.mastered && (
              <Text style={styles.explanationSub}>
                Answer independently at each difficulty to reach mastery.
              </Text>
            )}
            {!pres.mastered && typeof report?.consecutive_failures === 'number' && report.consecutive_failures > 0 && (
              <Text style={[styles.explanationSub, { fontWeight: '700', color: report.consecutive_failures >= (report.remediation_failure_threshold ?? 3) ? colors.danger : colors.brand }]}>
                {report.consecutive_failures >= (report.remediation_failure_threshold ?? 3)
                  ? `Remedial required (${report.consecutive_failures} consecutive failed quizzes) — awaiting teacher approval. You can still read lessons while waiting.`
                  : `${report.consecutive_failures} of ${report.remediation_failure_threshold ?? 3} failed attempts before remediation is required. Passing (≥70%) resets this count.`}
              </Text>
            )}
          </View>
        </Card>
      )}

      {/* Step Review Section */}
      {reviewSteps.length > 0 && (
        <View style={styles.sectionWrap}>
          <View style={styles.reviewHeaderRow}>
            <Text style={styles.sectionHeading}>Answers</Text>
            <TouchableOpacity accessibilityRole="button" accessibilityState={{ expanded: reviewExpanded }} onPress={() => setReviewExpanded((v) => !v)}>
              <Text style={styles.toggleReviewLink}>
                {reviewExpanded ? 'Hide' : `Review (${reviewSteps.length})`}
              </Text>
            </TouchableOpacity>
          </View>

          {reviewExpanded && <View style={styles.reviewList}>
            <TouchableOpacity accessibilityRole="button" onPress={() => setShowAllSteps((v) => !v)}>
              <Text style={styles.toggleReviewLink}>{showAllSteps ? 'Missed only' : 'All answers'}</Text>
            </TouchableOpacity>
            {reviewSteps
              .filter((st) => showAllSteps || !st.is_correct)
              .map((st, i) => (
                <Card
                  key={st.step_id || i}
                  style={[
                    styles.reviewStepCard,
                    st.is_correct ? styles.reviewStepCorrect : styles.reviewStepMissed,
                  ]}
                >
                  <View style={styles.reviewStepTop}>
                    <View
                      style={[
                        styles.reviewStatusCircle,
                        st.is_correct ? styles.reviewStatusCorrect : styles.reviewStatusMissed,
                      ]}
                    >
                      <Feather
                        name={st.is_correct ? 'check' : 'x'}
                        size={16}
                        color={colors.surfaceWhite}
                      />
                    </View>
                    <Text style={styles.reviewStepNumber}>Question {i + 1}</Text>
                  </View>

                  <Text style={styles.reviewProblemText}>
                    {latexToReadable(st.problem_text)}
                  </Text>

                  <View style={styles.reviewAnswersRow}>
                    <Text style={styles.reviewAnswerLabel}>
                      Your Answer:{' '}
                      <Text
                        style={[
                          styles.reviewAnswerValue,
                          st.is_correct ? styles.reviewAnswerCorrect : styles.reviewAnswerMissed,
                        ]}
                      >
                        {st.student_answer ? latexToReadable(st.student_answer) : 'None'}
                      </Text>
                    </Text>
                    {!st.is_correct && st.expected_answer && (
                      <Text style={styles.reviewAnswerLabel}>
                        Correct Answer:{' '}
                        <Text style={[styles.reviewAnswerValue, styles.reviewAnswerExpected]}>
                          {latexToReadable(st.expected_answer)}
                        </Text>
                      </Text>
                    )}
                  </View>
                </Card>
              ))}
          </View>}
        </View>
      )}

      {/* Primary Bottom Actions */}
      <View style={styles.actionsBox}>
        {questConfirmed && report?.next_activity && report.next_activity.route !== '/(tabs)/learn' && (
          <ChunkyButton title="Continue learning" variant="brand" size="lg" fullWidth
            onPress={() => {
              const next = report.next_activity!;
              router.push({ pathname: next.route, params: {
                ...(next.module_id ? { moduleId: next.module_id } : {}),
                ...(next.quest_id ? { questId: next.quest_id } : {}),
                ...(next.assignment_id ? { assignmentId: next.assignment_id } : {}),
                ...(next.attempt_id ? { attemptId: next.attempt_id } : {}),
                ...(next.skill_id ? { skillId: next.skill_id } : {}),
              } } as any);
            }} style={{ marginBottom: space.sm }} />
        )}
        <ChunkyButton
          title="Back to Learn"
          variant="primary"
          size="lg"
          icon="arrow-left"
          fullWidth
          onPress={() => router.replace('/(tabs)/learn')}
        />
        <ChunkyButton
          title="Return to Home"
          variant="surface"
          size="md"
          fullWidth
          onPress={() => router.replace('/(tabs)')}
          style={{ marginTop: space.xs }}
        />
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  headerHero: {
    alignItems: 'center',
    paddingVertical: space.md,
    gap: space.xs,
  },
  celebrationCircle: {
    width: 72,
    height: 72,
    borderRadius: 36,
    backgroundColor: colors.goldSoft,
    borderWidth: 2,
    borderColor: colors.goldLight,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: space.xs,
  },
  statusPill: {
    paddingHorizontal: space.sm,
    paddingVertical: 4,
    borderRadius: radius.full,
    backgroundColor: colors.brandSoft,
    borderWidth: 1,
    borderColor: '#FBCFE8',
  },
  statusPillText: {
    ...typography.caption,
    fontSize: 12,
    fontWeight: '800',
    color: colors.brand,
    textTransform: 'uppercase',
  },
  questTitle: {
    ...typography.title,
    fontSize: 22,
    color: colors.ink,
    textAlign: 'center',
  },
  skillSubtitle: {
    ...typography.label,
    fontSize: 14,
    color: colors.brand,
    textAlign: 'center',
  },
  syncNoticeCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.xs,
    backgroundColor: colors.warningSoft,
    borderColor: '#FDE68A',
    marginBottom: space.sm,
  },
  syncNoticeText: {
    flex: 1,
    ...typography.caption,
    color: colors.warning,
  },
  refreshBtn: {
    paddingVertical: 4,
    paddingHorizontal: space.xs,
    borderRadius: radius.sm,
    backgroundColor: colors.warning,
  },
  refreshBtnText: {
    ...typography.caption,
    color: colors.surfaceWhite,
    fontWeight: '800',
  },
  moduleCompleteCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    backgroundColor: colors.successSoft,
    borderColor: '#86EFAC',
    marginBottom: space.sm,
  },
  moduleCompleteCopy: {
    flex: 1,
  },
  moduleCompleteTitle: {
    ...typography.label,
    fontSize: 15,
    color: colors.success,
  },
  moduleCompleteSub: {
    ...typography.caption,
    color: '#166534',
    marginTop: 2,
  },
  badgeUnlockedCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    backgroundColor: colors.surface,
    marginBottom: space.sm,
  },
  badgeIconBox: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: colors.goldSoft,
    borderWidth: 1.5,
    borderColor: colors.goldLight,
    alignItems: 'center',
    justifyContent: 'center',
  },
  badgeCopy: {
    flex: 1,
  },
  badgeEyebrow: {
    ...typography.caption,
    fontSize: 11,
    fontWeight: '800',
    color: colors.action,
  },
  badgeName: {
    ...typography.label,
    fontSize: 16,
    color: colors.ink,
    marginTop: 1,
  },
  summaryTilesRow: {
    flexDirection: 'row',
    gap: space.sm,
    marginBottom: space.sm,
  },
  summaryTile: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: space.md,
    backgroundColor: colors.surface,
  },
  summaryTileIconBox: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: colors.brandSoft,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: space.xs,
  },
  summaryTileLabel: {
    ...typography.caption,
    fontSize: 11,
    fontWeight: '800',
    color: colors.muted,
  },
  summaryTileValue: {
    ...typography.display,
    fontSize: 26,
    lineHeight: 32,
    color: colors.ink,
    marginVertical: 2,
    ...typography.tabular,
  },
  summaryTileSub: {
    ...typography.caption,
    color: colors.inkSecondary,
  },
  strengthCard: {
    backgroundColor: colors.surface,
    padding: space.md,
    marginBottom: space.sm,
  },
  strengthHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: space.sm,
  },
  strengthCopy: {
    flex: 1,
    minWidth: 0,
    marginRight: space.xs,
  },
  strengthEyebrow: {
    ...typography.caption,
    fontSize: 11,
    fontWeight: '800',
    color: colors.muted,
  },
  strengthSkillTitle: {
    ...typography.heading,
    fontSize: 17,
    color: colors.ink,
    marginTop: 2,
  },
  explanationBox: {
    backgroundColor: colors.surfaceSubtle,
    borderRadius: radius.md,
    padding: space.sm,
    gap: 4,
  },
  explanationTitle: {
    ...typography.bodySm,
    fontWeight: '700',
    color: colors.ink,
  },
  explanationSub: {
    ...typography.caption,
    color: colors.success,
    fontWeight: '800',
  },
  sectionWrap: {
    marginTop: space.xs,
    marginBottom: space.md,
  },
  reviewHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: space.xs,
  },
  sectionHeading: {
    ...typography.heading,
    fontSize: 17,
    color: colors.ink,
  },
  toggleReviewLink: {
    ...typography.label,
    fontSize: 13,
    color: colors.brand,
  },
  reviewList: {
    gap: space.xs + 2,
  },
  reviewStepCard: {
    padding: space.sm,
    backgroundColor: colors.surface,
  },
  reviewStepCorrect: {
    borderLeftWidth: 4,
    borderLeftColor: colors.success,
  },
  reviewStepMissed: {
    borderLeftWidth: 4,
    borderLeftColor: colors.danger,
  },
  reviewStepTop: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.xs,
    marginBottom: space.xs,
  },
  reviewStatusCircle: {
    width: 22,
    height: 22,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
  },
  reviewStatusCorrect: {
    backgroundColor: colors.success,
  },
  reviewStatusMissed: {
    backgroundColor: colors.danger,
  },
  reviewStepNumber: {
    ...typography.label,
    fontSize: 13,
    color: colors.muted,
  },
  reviewProblemText: {
    ...typography.bodySm,
    fontWeight: '600',
    color: colors.ink,
    marginBottom: space.xs,
  },
  reviewAnswersRow: {
    gap: 3,
    paddingTop: space.xs - 2,
    borderTopWidth: 1,
    borderTopColor: colors.lineLight,
  },
  reviewAnswerLabel: {
    ...typography.caption,
    color: colors.muted,
  },
  reviewAnswerValue: {
    fontWeight: '800',
  },
  reviewAnswerCorrect: {
    color: colors.success,
  },
  reviewAnswerMissed: {
    color: colors.danger,
  },
  reviewAnswerExpected: {
    color: colors.success,
  },
  actionsBox: {
    paddingVertical: space.sm,
    paddingBottom: space.lg,
  },
});
