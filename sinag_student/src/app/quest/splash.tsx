import React, { useCallback, useState } from 'react';
import {
  ActivityIndicator,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { Feather, MaterialIcons } from '@expo/vector-icons';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import api from '../../lib/api';
import { apiErrorMessage } from '../../lib/availability';
import { useAuth } from '../../context/AuthContext';
import { matchesSession, sessionScope } from '../../lib/sessionScope';
import { loadQuestDetail, savedQuest } from '../../lib/offlineLearning';
import { cachedCoreGrant } from '../../lib/content/coreOffline';
import {
  AppHeader,
  Card,
  ChunkyButton,
  Screen,
  colors,
  radius,
  shadows,
  space,
  typography,
} from '../../../../sinag_shared/ui';

type QuestDetail = {
  id: string;
  name: string;
  skill_name: string;
  problems: any[];
  adaptive_pack?: any;
};

export default function QuizSplashScreen() {
  const router = useRouter();
  const { user } = useAuth();
  const { questId, completionItemId, assignmentId } = useLocalSearchParams<{
    questId: string;
    completionItemId?: string;
    assignmentId?: string;
  }>();

  const [quest, setQuest] = useState<QuestDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [runs, setRuns] = useState<
    { attempt_id: string; state: string; started_at: string; completed_at: string | null }[]
  >([]);
  const [historyError, setHistoryError] = useState('');
  const [loadedScope, setLoadedScope] = useState<ReturnType<typeof sessionScope> | null>(null);

  const load = useCallback(async () => {
    const scope = sessionScope();
    if (!scope.owner) return;
    setLoadedScope(scope);
    setLoading(true);
    setQuest(null);
    setRuns([]);
    setHistoryError('');

    if (!questId) {
      setError('No quest ID provided.');
      setLoading(false);
      return;
    }

    try {
      setError('');
      const { data, offline } = await loadQuestDetail(api, {
        questId,
        assignmentId,
        completionItemId,
      });

      if (!matchesSession(scope.owner, scope.epoch)) return;

      if (!offline && questId) {
        router.replace({
          pathname: '/quest/quiz',
          params: {
            questId,
            ...(completionItemId ? { completionItemId } : {}),
            ...(assignmentId ? { assignmentId } : {}),
            ...(data?.skill ? { skillId: String(data.skill) } : {}),
          },
        } as any);
        return;
      }

      if (data?.adaptive_pack) {
        router.replace({
          pathname: '/quest/adaptive',
          params: { questId, completionItemId, assignmentId },
        } as any);
        return;
      }

      setQuest(data);

      if (offline) {
        const saved = await savedQuest({ questId, assignmentId, completionItemId });
        if (!matchesSession(scope.owner, scope.epoch)) return;
        setRuns([
          {
            attempt_id: saved.run.attempt_id,
            state: saved.run.state,
            started_at: saved.run.started_at || new Date(saved.savedAt).toISOString(),
            completed_at: null,
          },
        ]);
        setHistoryError('Downloaded run. Results and access are rechecked when connected.');
        return;
      }

      try {
        const history = await api.get(`/quests/${questId}/attempts/`, {
          params: { assignment_id: assignmentId, completion_item_id: completionItemId },
        });
        if (!matchesSession(scope.owner, scope.epoch)) return;
        setRuns(history.data.attempts || []);
        setHistoryError('');
      } catch {
        if (!matchesSession(scope.owner, scope.epoch)) return;
        setRuns([]);
        setHistoryError('Previous attempt history could not be loaded.');
      }
    } catch (e: any) {
      if (!matchesSession(scope.owner, scope.epoch)) return;
      try {
        if (await cachedCoreGrant({ questId, assignmentId, completionItemId })) {
          if (matchesSession(scope.owner, scope.epoch)) {
            router.replace({
              pathname: '/quest/adaptive',
              params: { questId, completionItemId, assignmentId },
            } as any);
          }
          return;
        }
      } catch {}
      const status = e?.response?.status;
      setError(status >= 500
        ? 'The server could not load this topic. Please try again shortly.'
        : apiErrorMessage(e, e.message || 'Failed to load quest details.'));
    } finally {
      if (matchesSession(scope.owner, scope.epoch)) setLoading(false);
    }
  }, [questId, assignmentId, completionItemId, user?.user_id, router]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  if (
    loading ||
    !loadedScope?.owner ||
    loadedScope.owner !== user?.user_id ||
    !matchesSession(loadedScope.owner, loadedScope.epoch)
  ) {
    return (
      <Screen>
        <AppHeader title="Quest" onBack={() => router.back()} />
        <View style={styles.centerBox}>
          <ActivityIndicator size="large" color={colors.brand} />
          <Text style={styles.loadingText}>Loading quest...</Text>
        </View>
      </Screen>
    );
  }

  if (error || !quest) {
    return (
      <Screen>
        <AppHeader title="Quest" onBack={() => router.back()} />
        <View style={styles.centerBox}>
          <Feather name="alert-circle" size={44} color={colors.gold} />
          <Text style={styles.errorText}>{error || 'Could not load quest.'}</Text>
          <ChunkyButton
            title="Go Back"
            variant="surface"
            size="md"
            onPress={() => router.back()}
            style={{ marginTop: space.sm }}
          />
        </View>
      </Screen>
    );
  }

  const completedRun = runs.find((r) => Boolean(r.completed_at) || r.state === 'finalized');

  return (
    <Screen scrollable={false}>
      {/* App Header */}
      <AppHeader
        title={quest.name}
        subtitle={quest.skill_name || 'Adaptive Quest'}
        onBack={() => router.back()}
      />

      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.scrollContent}
      >
        {/* Quest Hero Card */}
        <Card variant="elevated" style={styles.heroCard}>
          <View style={styles.heroIconCircle}>
            <MaterialIcons name="sports-esports" size={36} color={colors.action} />
          </View>
          <Text style={styles.heroQuestName}>{quest.name}</Text>
          <Text style={styles.heroSkillName}>{quest.skill_name || 'Mathematics Practice'}</Text>

          {/* Quick Metrics */}
          <View style={styles.metricsRow}>
            <View style={styles.metricItem}>
              <Feather name="list" size={20} color={colors.brand} />
              <Text style={styles.metricValue}>{quest.problems?.length ?? 'Adaptive'}</Text>
              <Text style={styles.metricLabel}>Problems</Text>
            </View>
            <View style={styles.metricDivider} />
            <View style={styles.metricItem}>
              <MaterialIcons name="bolt" size={22} color={colors.gold} />
              <Text style={[styles.metricValue, { color: colors.goldShade }]}>XP</Text>
              <Text style={styles.metricLabel}>Earn Rewards</Text>
            </View>
          </View>
        </Card>

        {/* Adaptive / Completion Guidance Card */}
        {completedRun ? (
          <Card style={styles.guidanceCardCompleted}>
            <Feather name="check-circle" size={22} color={colors.success} />
            <View style={styles.guidanceCopy}>
              <Text style={styles.guidanceTitleCompleted}>Attempt complete</Text>
              <Text style={styles.guidanceText}>
                View your results and review your answers.
              </Text>
            </View>
          </Card>
        ) : (
          <Card style={styles.guidanceCard}>
            <Feather name="cpu" size={22} color={colors.brand} />
            <View style={styles.guidanceCopy}>
              <Text style={styles.guidanceTitle}>Ready to begin?</Text>
              <Text style={styles.guidanceText}>
                Use the scratchpad to work through each question.
              </Text>
            </View>
          </Card>
        )}

        {/* Previous Runs History */}
        {(runs.length > 0 || historyError) && (
          <View style={styles.historySection}>
            <Text style={styles.sectionHeading}>Recent attempts</Text>
            {historyError ? <Text style={styles.historyErrorText}>{historyError}</Text> : null}
            {runs.map((run) => (
              <TouchableOpacity
                key={run.attempt_id}
                style={styles.runRow}
                onPress={() =>
                  router.push({
                    pathname: '/quest/analytics',
                    params: { questId, attemptId: run.attempt_id },
                  } as any)
                }
              >
                <Feather
                  name={run.completed_at || run.state === 'finalized' ? 'check-circle' : 'clock'}
                  size={18}
                  color={run.completed_at || run.state === 'finalized' ? colors.success : colors.action}
                />
                <View style={styles.runTextBox}>
                  <Text numberOfLines={1} style={styles.runTitle}>
                    {run.completed_at || run.state === 'finalized' ? 'Results' : 'In progress'}
                  </Text>
                  <Text style={styles.runDate}>{new Date(run.started_at).toLocaleDateString()}</Text>
                </View>
                <Feather name="chevron-right" size={16} color={colors.muted} />
              </TouchableOpacity>
            ))}
          </View>
        )}
      </ScrollView>

      {/* Sticky Bottom Start / Results Bar */}
      {completedRun ? (
        <View style={[styles.bottomBar, styles.bottomBarCompleted]}>
          <ChunkyButton
            title="View results"
            variant="primary"
            size="md"
            icon="bar-chart-2"
            onPress={() =>
              router.push({
                pathname: '/quest/analytics',
                params: { questId, attemptId: completedRun.attempt_id },
              } as any)
            }
            style={{ flex: 1, minWidth: 160 }}
          />
          <ChunkyButton
            title="Review Submitted Answers"
            variant="surface"
            size="md"
            icon="check-square"
            onPress={() =>
              router.push({
                pathname: '/quest/review',
                params: { questId, attemptId: completedRun.attempt_id },
              } as any)
            }
            style={{ flex: 1, minWidth: 180 }}
          />
        </View>
      ) : (
        <View style={styles.bottomBar}>
          <ChunkyButton
            title="Start Quest"
            variant="primary"
            size="lg"
            icon="play"
            iconPosition="right"
            fullWidth
            onPress={() =>
              router.replace({
                pathname: '/quest/quiz',
                params: { questId, completionItemId, assignmentId },
              } as any)
            }
          />
        </View>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  centerBox: {
    paddingVertical: space.huge,
    alignItems: 'center',
    justifyContent: 'center',
    gap: space.sm,
  },
  loadingText: {
    ...typography.bodySm,
    color: colors.muted,
  },
  errorText: {
    ...typography.label,
    color: colors.ink,
    textAlign: 'center',
  },
  scrollContent: {
    paddingHorizontal: 2,
    paddingVertical: space.xs,
    paddingBottom: space.huge + 24,
    gap: space.sm,
  },
  heroCard: {
    backgroundColor: colors.surface,
    padding: space.lg,
    alignItems: 'center',
  },
  heroIconCircle: {
    width: 68,
    height: 68,
    borderRadius: 34,
    backgroundColor: colors.actionSoft,
    borderWidth: 1.5,
    borderColor: '#FFAE60',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: space.xs,
  },
  heroQuestName: {
    ...typography.title,
    fontSize: 22,
    color: colors.ink,
    textAlign: 'center',
  },
  heroSkillName: {
    ...typography.label,
    fontSize: 14,
    color: colors.brand,
    marginTop: 2,
    textAlign: 'center',
  },
  metricsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: space.lg,
    paddingTop: space.md,
    borderTopWidth: 1,
    borderTopColor: colors.lineLight,
    width: '100%',
  },
  metricItem: {
    flex: 1,
    alignItems: 'center',
    gap: 2,
  },
  metricDivider: {
    width: 1,
    height: 36,
    backgroundColor: colors.line,
  },
  metricValue: {
    ...typography.heading,
    fontSize: 18,
    color: colors.ink,
    ...typography.tabular,
  },
  metricLabel: {
    ...typography.caption,
    color: colors.muted,
  },
  guidanceCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    backgroundColor: colors.brandSoft,
    borderWidth: 1,
    borderColor: '#FBCFE8',
  },
  guidanceCardCompleted: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    backgroundColor: colors.successSoft,
    borderWidth: 1,
    borderColor: '#BBF7D0',
  },
  guidanceCopy: {
    flex: 1,
  },
  guidanceTitle: {
    ...typography.label,
    fontSize: 14,
    color: colors.brand,
  },
  guidanceTitleCompleted: {
    ...typography.label,
    fontSize: 14,
    color: colors.success,
  },
  guidanceText: {
    ...typography.caption,
    color: colors.inkWarm,
    marginTop: 2,
    lineHeight: 18,
  },
  historySection: {
    gap: space.xs,
  },
  sectionHeading: {
    ...typography.heading,
    fontSize: 16,
    color: colors.ink,
  },
  historyErrorText: {
    ...typography.caption,
    color: colors.muted,
  },
  runRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.surface,
    padding: space.sm,
    borderRadius: radius.md,
    borderWidth: 1.5,
    borderColor: colors.line,
    gap: space.sm,
  },
  runTextBox: {
    flex: 1,
    minWidth: 0,
  },
  runTitle: {
    ...typography.label,
    fontSize: 13,
    color: colors.ink,
  },
  runDate: {
    ...typography.caption,
    fontSize: 11,
    color: colors.muted,
    marginTop: 1,
  },
  bottomBar: {
    backgroundColor: colors.surface,
    borderTopWidth: 1.5,
    borderTopColor: colors.line,
    padding: space.md,
    ...shadows.md,
  },
  bottomBarCompleted: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: space.xs,
  },
});
