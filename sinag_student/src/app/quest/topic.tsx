import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import api from '../../lib/api';
import { apiErrorMessage } from '../../lib/availability';
import { learningDownloads, LearningDownload, recoverableConnectionError } from '../../lib/offlineLearning';
import { topicTitle } from '../../lib/topicTitle';
import {
  AppHeader,
  Card,
  ChunkyButton,
  Screen,
  colors,
  radius,
  space,
  typography,
} from '../../../../sinag_shared/ui';

type RemedialCardData = {
  id: string;
  status:
    | 'preparing'
    | 'generation_failed'
    | 'awaiting_teacher'
    | 'ready'
    | 'in_progress'
    | 'completed'
    | 'optional'
    | 'recommended_practice';
  item_count: number;
  explanation_available: boolean;
  assignment_id: string | null;
  quest_id: string | null;
  attempt_id: string | null;
  score_correct: number | null;
  score_total: number | null;
  score_percent: number | null;
  recommended_skill_name: string | null;
  can_retry: boolean;
};

type TeacherQuizItem = {
  id: string;
  assignment_id: string;
  name: string;
  passing_score_percent: number;
  problem_count: number;
  version_number: number;
  withdrawn: boolean;
  status: 'not_started' | 'in_progress' | 'completed';
  attempt_id: string | null;
  score_correct: number | null;
  score_total: number | null;
  score_percent: number | null;
  passed: boolean | null;
  remedial: RemedialCardData | null;
};

type LessonGuide = {
  id: string;
  module_id: string;
  module_title: string;
  title: string;
  type: string;
  is_completed: boolean;
  resource_url: string;
  has_document: boolean;
  content_preview?: string;
};

type PredefinedQuizItem = {
  id: string;
  quest_id: string;
  module_id: string;
  title: string;
  quest_name: string;
  problem_count: number;
  status: 'not_started' | 'in_progress' | 'completed';
  attempt_id: string | null;
  score_correct: number | null;
  score_total: number | null;
  score_percent: number | null;
};

type TopicDetailPayload = {
  topic: {
    id: string;
    title: string;
    display_name: string;
    term_number: number;
    grade_level: number;
    deped_code: string;
    is_locked: boolean;
    lock_reason: string | null;
    topic_mastery: {
      p_l: number | null;
      percent: number | null;
      mastery_band: string;
      mastery_band_label: string;
      is_mastered: boolean;
      mastery_threshold: number;
      weak_kcs: Array<{ micro_skill_id: string; name: string; p_l: number; needs_support: boolean }>;
    };
    quiz_progress: {
      completed: number;
      total: number;
      percent: number;
      is_skipped: boolean;
      empty_message: string;
    };
  };
  lessons: LessonGuide[];
  teacher_quizzes: TeacherQuizItem[];
  extra_practice: {
    predefined_quizzes: PredefinedQuizItem[];
    question_bank: {
      available: boolean;
      unseen_count: number;
      quest_id: string | null;
    };
  };
};

export default function TopicDetailScreen() {
  const { skillId, sessionId, completed } = useLocalSearchParams<{
    skillId?: string;
    sessionId?: string;
    completed?: string;
  }>();
  const router = useRouter();
  const [detail, setDetail] = useState<TopicDetailPayload | null>(null);
  const [busy, setBusy] = useState(false);
  const [retryingId, setRetryingId] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [offlineError, setOfflineError] = useState(false);
  const [offlineMatch, setOfflineMatch] = useState<LearningDownload | null>(null);

  const load = useCallback(
    async (silent = false) => {
      if (!silent) {
        setBusy(true);
        setError('');
        setOfflineError(false);
        setOfflineMatch(null);
      }
      try {
        if (sessionId && completed) {
          router.replace({ pathname: '/quest/topic-summary', params: { sessionId, finish: '1' } } as any);
          return;
        }
        if (!skillId) {
          throw new Error('Select a topic to open.');
        }
        const { data } = await api.get<TopicDetailPayload>(`/topics/${skillId}/detail/`);
        setDetail(data);
        setError('');
      } catch (e: any) {
        if (silent) return;
        const isOffline = recoverableConnectionError(e);
        setOfflineError(isOffline);
        if (isOffline && skillId) {
          try {
            const saved = await learningDownloads();
            const match =
              saved.find(
                (row) =>
                  row.kind === 'quest' &&
                  !row.invalidReason &&
                  row.validUntil > Date.now() &&
                  row.context &&
                  String(row.quest?.skill ?? row.quest?.skill_id ?? '') === String(skillId),
              ) ?? null;
            setOfflineMatch(match);
          } catch {
            setOfflineMatch(null);
          }
        }
        setError(
          isOffline
            ? 'You appear to be offline.'
            : apiErrorMessage(e, 'Could not open this topic. Try again.'),
        );
      } finally {
        if (!silent) setBusy(false);
      }
    },
    [skillId, sessionId, completed, router],
  );

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );

  const shouldPoll = useMemo(() => {
    if (!detail) return false;
    return detail.teacher_quizzes.some(
      (q) => q.remedial && (q.remedial.status === 'preparing' || q.remedial.status === 'awaiting_teacher'),
    );
  }, [detail]);

  useEffect(() => {
    if (!shouldPoll || !skillId) return;
    const timer = setInterval(() => {
      void load(true);
    }, 5000);
    return () => clearInterval(timer);
  }, [shouldPoll, skillId, load]);

  const handleRetryRemedial = async (remedialId: string) => {
    setRetryingId(remedialId);
    try {
      await api.post(`/remediations/${remedialId}/retry-generation/`);
      await load(true);
    } catch (e: any) {
      setError(apiErrorMessage(e, 'Could not retry remedial generation.'));
    } finally {
      setRetryingId(null);
    }
  };

  const openQuiz = (questId: string, opts: { assignmentId?: string; completionItemId?: string }) => {
    router.push({
      pathname: '/quest/quiz',
      params: {
        questId,
        ...(skillId ? { skillId } : {}),
        ...(opts.assignmentId ? { assignmentId: opts.assignmentId } : {}),
        ...(opts.completionItemId ? { completionItemId: opts.completionItemId } : {}),
      },
    } as any);
  };

  const openResults = (questId: string, attemptId: string, opts?: { assignmentId?: string; completionItemId?: string }) => {
    router.push({
      pathname: '/quest/victory',
      params: {
        questId,
        attemptId,
        ...(skillId ? { skillId } : {}),
        ...(opts?.assignmentId ? { assignmentId: opts.assignmentId } : {}),
        ...(opts?.completionItemId ? { completionItemId: opts.completionItemId } : {}),
      },
    } as any);
  };

  const topicHeaderTitle = topicTitle(detail?.topic.display_name || detail?.topic.title || offlineMatch?.title);

  return (
    <Screen>
      <AppHeader title={topicHeaderTitle} onBack={() => router.replace('/(tabs)/skill-tree')} />
      {busy && !detail ? (
        <View style={styles.center}>
          <ActivityIndicator size="large" color={colors.brand} />
        </View>
      ) : error && !detail ? (
        <Card style={styles.errorCard}>
          <Text style={styles.errorText}>{error}</Text>
          {offlineError && offlineMatch?.context && (
            <View style={{ marginBottom: 10 }}>
              <ChunkyButton
                title={`Play downloaded: ${offlineMatch.title}`}
                onPress={() => router.push({ pathname: '/quest/splash', params: offlineMatch.context } as any)}
              />
            </View>
          )}
          <ChunkyButton title="Retry" onPress={() => void load()} />
        </Card>
      ) : detail ? (
        <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.scrollContent}>
          {/* Topic Summary Header: Mastery + Quiz Progress */}
          <Card variant="elevated" style={styles.headerCard}>
            <Text style={styles.eyebrow}>TERM {detail.topic.term_number} · GRADE {detail.topic.grade_level}</Text>
            <Text style={styles.topicHeading}>{topicHeaderTitle}</Text>

            <View style={styles.statsGrid}>
              {/* Topic Mastery (inside topic page only) */}
              <View style={[styles.statBox, detail.topic.topic_mastery.is_mastered && styles.statBoxMastered]}>
                <Text style={styles.statLabel}>TOPIC MASTERY</Text>
                {detail.topic.topic_mastery.is_mastered ? (
                  <>
                    <Text style={[styles.statValue, { color: colors.success }]}>Topic mastery reached!</Text>
                    <Text style={styles.statSub}>
                      {detail.topic.topic_mastery.percent ?? 95}% — Mastered
                    </Text>
                  </>
                ) : (
                  <>
                    <Text style={styles.statValue}>
                      {detail.topic.topic_mastery.percent !== null
                        ? `${detail.topic.topic_mastery.percent}% — ${detail.topic.topic_mastery.mastery_band_label}`
                        : 'Not assessed yet'}
                    </Text>
                    <Text style={styles.statSub}>Updates from all answered quizzes &amp; remedials</Text>
                  </>
                )}
              </View>

              {/* Quiz Progress */}
              <View style={styles.statBox}>
                <Text style={styles.statLabel}>QUIZ PROGRESS</Text>
                {detail.topic.quiz_progress.total > 0 ? (
                  <>
                    <Text style={styles.statValue}>
                      {detail.topic.quiz_progress.completed} of {detail.topic.quiz_progress.total} completed
                    </Text>
                    <View style={styles.progressTrack}>
                      <View
                        style={[
                          styles.progressFill,
                          { width: `${Math.min(100, Math.max(0, detail.topic.quiz_progress.percent))}%` },
                        ]}
                      />
                    </View>
                    <Text style={styles.statSub}>{detail.topic.quiz_progress.percent}% toward next topic</Text>
                  </>
                ) : (
                  <>
                    <Text style={styles.statValue}>No quizzes assigned yet</Text>
                    <Text style={styles.statSub}>
                      {detail.topic.quiz_progress.is_skipped
                        ? 'Skipped by teacher in progression'
                        : 'Waiting for your teacher to publish a quiz'}
                    </Text>
                  </>
                )}
              </View>
            </View>
          </Card>

          {/* SECTION 1 — LESSONS */}
          <View style={styles.sectionBlock}>
            <View style={styles.sectionTitleRow}>
              <MaterialIcons name="menu-book" size={20} color={colors.brand} />
              <Text style={styles.sectionTitle}>Lessons</Text>
            </View>
            {detail.lessons.length === 0 ? (
              <Card style={styles.emptyCard}>
                <Text style={styles.emptyText}>No reading lessons published for this topic yet.</Text>
              </Card>
            ) : (
              detail.lessons.map((lesson) => (
                <Card key={lesson.id} style={styles.itemCard}>
                  <View style={styles.itemRow}>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.itemTitle}>{lesson.title}</Text>
                      <Text style={styles.itemSub}>
                        {lesson.type === 'ai_lesson'
                          ? 'Approved Study Guide'
                          : lesson.type === 'resource'
                            ? 'Resource'
                            : 'Lesson Guide'}{' '}
                        · Re-readable anytime
                      </Text>
                    </View>
                    <TouchableOpacity
                      style={styles.secondaryBtn}
                      onPress={() =>
                        router.push({ pathname: '/quest/lesson', params: { itemId: lesson.id } } as any)
                      }
                    >
                      <Text style={styles.secondaryBtnText}>Read</Text>
                    </TouchableOpacity>
                  </View>
                </Card>
              ))
            )}
          </View>

          {/* SECTION 2 — QUIZZES (with nested per-quiz Remedial cards) */}
          <View style={styles.sectionBlock}>
            <View style={styles.sectionTitleRow}>
              <MaterialIcons name="assignment" size={20} color={colors.brand} />
              <Text style={styles.sectionTitle}>Quizzes</Text>
            </View>
            {detail.teacher_quizzes.length === 0 ? (
              <Card style={styles.emptyCard}>
                <Text style={styles.emptyText}>No quizzes assigned yet.</Text>
              </Card>
            ) : (
              detail.teacher_quizzes.map((quiz) => (
                <View key={quiz.assignment_id} style={styles.quizGroup}>
                  <Card style={styles.itemCard}>
                    <View style={styles.itemRow}>
                      <View style={{ flex: 1 }}>
                        <View style={styles.titleBadgeRow}>
                          <Text style={styles.itemTitle}>{quiz.name}</Text>
                          {quiz.withdrawn && (
                            <View style={styles.neutralPill}>
                              <Text style={styles.neutralPillText}>Withdrawn</Text>
                            </View>
                          )}
                        </View>
                        <Text style={styles.itemSub}>
                          {quiz.problem_count} items · Pass: {quiz.passing_score_percent}%
                        </Text>
                        {quiz.status === 'completed' && (
                          <View style={styles.statusRow}>
                            <View
                              style={[
                                styles.statusPill,
                                quiz.passed ? styles.pillPass : styles.pillFail,
                              ]}
                            >
                              <Text
                                style={[
                                  styles.statusPillText,
                                  quiz.passed ? styles.pillPassText : styles.pillFailText,
                                ]}
                              >
                                Completed · {quiz.score_correct ?? 0}/{quiz.score_total ?? quiz.problem_count} ·{' '}
                                {quiz.passed ? 'Passed' : 'Failed'}
                              </Text>
                            </View>
                          </View>
                        )}
                      </View>

                      {quiz.status === 'not_started' && !quiz.withdrawn && (
                        <TouchableOpacity
                          style={styles.primaryBtn}
                          onPress={() => openQuiz(quiz.id, { assignmentId: quiz.assignment_id })}
                        >
                          <Text style={styles.primaryBtnText}>Start Quiz</Text>
                        </TouchableOpacity>
                      )}
                      {quiz.status === 'in_progress' && !quiz.withdrawn && (
                        <TouchableOpacity
                          style={styles.primaryBtn}
                          onPress={() => openQuiz(quiz.id, { assignmentId: quiz.assignment_id })}
                        >
                          <Text style={styles.primaryBtnText}>Resume Quiz</Text>
                        </TouchableOpacity>
                      )}
                      {quiz.status === 'completed' && quiz.attempt_id && (
                        <TouchableOpacity
                          style={styles.secondaryBtn}
                          onPress={() =>
                            openResults(quiz.id, quiz.attempt_id!, { assignmentId: quiz.assignment_id })
                          }
                        >
                          <Text style={styles.secondaryBtnText}>View Results</Text>
                        </TouchableOpacity>
                      )}
                    </View>
                  </Card>

                  {/* Nested Per-Quiz Remedial Card */}
                  {quiz.remedial && (
                    <View style={styles.remedialIndent}>
                      <Card style={styles.remedialCard}>
                        <View style={styles.remedialTop}>
                          <MaterialIcons name="auto-fix-high" size={18} color="#7A304A" />
                          <Text style={styles.remedialHeading}>Remedial Quiz</Text>
                        </View>

                        {quiz.remedial.status === 'preparing' && (
                          <View style={styles.remedialRow}>
                            <ActivityIndicator size="small" color={colors.brand} />
                            <Text style={styles.remedialStatusText}>Preparing your remedial…</Text>
                          </View>
                        )}

                        {quiz.remedial.status === 'generation_failed' && (
                          <View style={styles.remedialRow}>
                            <Text style={[styles.remedialStatusText, { color: colors.danger }]}>
                              Could not prepare remedial
                            </Text>
                            {quiz.remedial.can_retry && (
                              <TouchableOpacity
                                style={styles.secondaryBtn}
                                disabled={retryingId === quiz.remedial.id}
                                onPress={() => void handleRetryRemedial(quiz.remedial!.id)}
                              >
                                <Text style={styles.secondaryBtnText}>
                                  {retryingId === quiz.remedial.id ? 'Retrying…' : 'Retry'}
                                </Text>
                              </TouchableOpacity>
                            )}
                          </View>
                        )}

                        {quiz.remedial.status === 'awaiting_teacher' && (
                          <Text style={styles.remedialStatusText}>
                            Remedial awaiting teacher approval (non-blocking — you can continue other quizzes)
                          </Text>
                        )}

                        {quiz.remedial.status === 'ready' && quiz.remedial.quest_id && quiz.remedial.assignment_id && (
                          <View style={styles.remedialRow}>
                            <Text style={styles.remedialStatusText}>
                              {quiz.remedial.item_count} items · Ready
                            </Text>
                            <TouchableOpacity
                              style={styles.primaryBtn}
                              onPress={() =>
                                openQuiz(quiz.remedial!.quest_id!, {
                                  assignmentId: quiz.remedial!.assignment_id!,
                                })
                              }
                            >
                              <Text style={styles.primaryBtnText}>Start Remedial</Text>
                            </TouchableOpacity>
                          </View>
                        )}

                        {quiz.remedial.status === 'in_progress' && quiz.remedial.quest_id && quiz.remedial.assignment_id && (
                          <View style={styles.remedialRow}>
                            <Text style={styles.remedialStatusText}>
                              {quiz.remedial.item_count} items · In progress
                            </Text>
                            <TouchableOpacity
                              style={styles.primaryBtn}
                              onPress={() =>
                                openQuiz(quiz.remedial!.quest_id!, {
                                  assignmentId: quiz.remedial!.assignment_id!,
                                })
                              }
                            >
                              <Text style={styles.primaryBtnText}>Resume Remedial</Text>
                            </TouchableOpacity>
                          </View>
                        )}

                        {quiz.remedial.status === 'optional' && quiz.remedial.quest_id && quiz.remedial.assignment_id && (
                          <View style={styles.remedialRow}>
                            <Text style={styles.remedialStatusText}>
                              Optional remedial · {quiz.remedial.item_count} items
                            </Text>
                            <TouchableOpacity
                              style={styles.secondaryBtn}
                              onPress={() =>
                                openQuiz(quiz.remedial!.quest_id!, {
                                  assignmentId: quiz.remedial!.assignment_id!,
                                })
                              }
                            >
                              <Text style={styles.secondaryBtnText}>Start Remedial</Text>
                            </TouchableOpacity>
                          </View>
                        )}

                        {quiz.remedial.status === 'recommended_practice' && quiz.remedial.quest_id && quiz.remedial.assignment_id && (
                          <View style={styles.remedialRow}>
                            <Text style={styles.remedialStatusText}>
                              Recommended remedial: {quiz.remedial.recommended_skill_name || 'Targeted skill'} ·{' '}
                              {quiz.remedial.item_count} items
                            </Text>
                            <TouchableOpacity
                              style={styles.secondaryBtn}
                              onPress={() =>
                                openQuiz(quiz.remedial!.quest_id!, {
                                  assignmentId: quiz.remedial!.assignment_id!,
                                })
                              }
                            >
                              <Text style={styles.secondaryBtnText}>Start Remedial</Text>
                            </TouchableOpacity>
                          </View>
                        )}

                        {quiz.remedial.status === 'completed' && quiz.remedial.quest_id && quiz.remedial.attempt_id && (
                          <View style={styles.remedialRow}>
                            <Text style={[styles.remedialStatusText, { color: colors.success, fontWeight: '700' }]}>
                              Completed · {quiz.remedial.score_correct ?? 0}/{quiz.remedial.score_total ?? quiz.remedial.item_count}
                            </Text>
                            <TouchableOpacity
                              style={styles.secondaryBtn}
                              onPress={() =>
                                openResults(quiz.remedial!.quest_id!, quiz.remedial!.attempt_id!, {
                                  assignmentId: quiz.remedial!.assignment_id ?? undefined,
                                })
                              }
                            >
                              <Text style={styles.secondaryBtnText}>View Results</Text>
                            </TouchableOpacity>
                          </View>
                        )}
                      </Card>
                    </View>
                  )}
                </View>
              ))
            )}
          </View>
        </ScrollView>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: 24 },
  errorCard: { marginTop: 12, gap: 12 },
  errorText: { fontSize: 15, fontWeight: '600', color: colors.ink },
  scrollContent: { paddingBottom: 40, gap: 18 },
  headerCard: { gap: 8 },
  eyebrow: { fontSize: 11, fontWeight: '800', letterSpacing: 1.2, color: colors.brand },
  topicHeading: { ...typography.title, fontSize: 22, color: colors.ink },
  statsGrid: { gap: 10, marginTop: 6 },
  statBox: {
    backgroundColor: '#FFFDF7',
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: '#EADCC4',
    padding: 12,
    gap: 4,
  },
  statBoxMastered: {
    backgroundColor: '#F0FDF4',
    borderColor: '#86EFAC',
  },
  statLabel: { fontSize: 10, fontWeight: '800', letterSpacing: 1, color: '#7D5A50' },
  statValue: { fontSize: 15, fontWeight: '800', color: colors.ink },
  statSub: { fontSize: 12, color: '#6E554B' },
  progressTrack: {
    height: 8,
    borderRadius: 4,
    backgroundColor: '#EFE4CE',
    overflow: 'hidden',
    marginTop: 4,
  },
  progressFill: { height: '100%', borderRadius: 4, backgroundColor: colors.brand },
  sectionBlock: { gap: 10 },
  sectionTitleRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  sectionTitle: { fontSize: 17, fontWeight: '900', color: colors.ink },
  sectionHint: { fontSize: 12, color: '#6E554B', marginTop: -4 },
  emptyCard: { backgroundColor: '#FAF6EE' },
  emptyText: { fontSize: 13, color: '#6E554B', fontStyle: 'italic' },
  quizGroup: { gap: 6 },
  itemCard: { padding: 14 },
  itemRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  titleBadgeRow: { flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' },
  itemTitle: { fontSize: 15, fontWeight: '800', color: colors.ink },
  itemSub: { fontSize: 12, color: '#6E554B', marginTop: 2 },
  statusRow: { flexDirection: 'row', flexWrap: 'wrap', marginTop: 6 },
  statusPill: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 999 },
  pillPass: { backgroundColor: '#DCFCE7' },
  pillFail: { backgroundColor: '#FEE2E2' },
  statusPillText: { fontSize: 11, fontWeight: '800' },
  pillPassText: { color: '#166534' },
  pillFailText: { color: '#991B1B' },
  neutralPill: { backgroundColor: '#EFE9DE', paddingHorizontal: 7, paddingVertical: 2, borderRadius: 999 },
  neutralPillText: { fontSize: 10, fontWeight: '800', color: '#6B5B53' },
  primaryBtn: {
    backgroundColor: colors.brand,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: radius.md,
  },
  primaryBtnText: { color: '#FFF', fontSize: 13, fontWeight: '800' },
  secondaryBtn: {
    backgroundColor: '#F7EFE0',
    borderWidth: 1,
    borderColor: '#DCC9A8',
    paddingHorizontal: 12,
    paddingVertical: 9,
    borderRadius: radius.md,
  },
  secondaryBtnText: { color: colors.brand, fontSize: 12, fontWeight: '800' },
  remedialIndent: { paddingLeft: 16 },
  remedialCard: {
    backgroundColor: '#FFF8FB',
    borderColor: '#F3CBD9',
    borderWidth: 1,
    padding: 12,
    gap: 8,
  },
  remedialTop: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  remedialHeading: { fontSize: 13, fontWeight: '800', color: '#7A304A' },
  remedialRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap' },
  remedialStatusText: { flex: 1, fontSize: 13, color: '#583A44' },
});
