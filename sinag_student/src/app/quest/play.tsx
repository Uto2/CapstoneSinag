import React, { useCallback, useEffect, useRef, useState } from 'react';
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
import { setPreloadedAdaptivePack, setPreloadedStart } from '../../lib/questPreload';
import { topicTitle } from '../../lib/topicTitle';
import { AppHeader, Card, ChunkyButton, Screen } from '../../../../sinag_shared/ui';

type AdaptiveRemedialSummary = {
  id: string;
  status?: string;
  state?: string;
  title?: string;
  released_at?: string | null;
  explanation?: string;
  assignment_id?: string | null;
  quest_id?: string | null;
  attempt_id?: string | null;
  attempt_state?: string | null;
  score_correct?: number | null;
  score_total?: number | null;
  created_at?: string | null;
};

type TopicLaunchResponse = {
  status: 'ready' | 'start' | 'continue' | 'awaiting_teacher' | 'mastered';
  title?: string;
  route?: string;
  session_id?: string;
  quest_id?: string;
  assignment_id?: string;
  completion_item_id?: string;
  start_payload?: any;
  adaptive_pack?: any;
  latest_remedial?: AdaptiveRemedialSummary | null;
  past_remedials?: AdaptiveRemedialSummary[];
};

export default function AdaptivePlayLauncher() {
  const { skillId } = useLocalSearchParams<{ skillId: string }>();
  const router = useRouter();
  const [launching, setLaunching] = useState(true);
  const [entry, setEntry] = useState<TopicLaunchResponse | null>(null);
  const [error, setError] = useState('');
  const [errorCode, setErrorCode] = useState<string | null>(null);
  const [miniLessonOpen, setMiniLessonOpen] = useState(false);
  const [pastOpen, setPastOpen] = useState(false);
  const mountedRef = useRef(true);
  const launchingRef = useRef(false);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const launchAdaptive = useCallback(
    async (silent = false) => {
      if (!skillId || launchingRef.current) return;
      launchingRef.current = true;
      if (!silent) {
        setLaunching(true);
        setError('');
        setErrorCode(null);
      }
      try {
        // Single atomic round-trip: checks mastery, opens session, starts run, and preloads questions
        const { data } = await api.post<TopicLaunchResponse>(`/topics/${skillId}/entry/`, {
          launch: true,
        });
        if (!mountedRef.current) return;
        setEntry(data);

        if (data.status === 'ready' && data.route && data.quest_id) {
          if (data.adaptive_pack && data.start_payload) {
            setPreloadedAdaptivePack(data.quest_id, data.start_payload, data.adaptive_pack);
          } else if (data.start_payload) {
            setPreloadedStart(data.quest_id, data.start_payload);
          }
          router.replace({
            pathname: data.route,
            params: {
              questId: data.quest_id,
              ...(data.assignment_id ? { assignmentId: data.assignment_id } : {}),
              ...(data.completion_item_id ? { completionItemId: data.completion_item_id } : {}),
              ...(data.session_id ? { topicSessionId: data.session_id } : {}),
              skillId,
            },
          } as any);
          return;
        }
      } catch (err: any) {
        if (!mountedRef.current) return;
        if (!silent) {
          setErrorCode(err?.response?.data?.code ?? null);
          setError(apiErrorMessage(err, 'Unable to start adaptive questions for this topic.'));
        }
      } finally {
        launchingRef.current = false;
        if (mountedRef.current && !silent) {
          setLaunching(false);
        }
      }
    },
    [skillId, router],
  );

  useFocusEffect(
    useCallback(() => {
      void launchAdaptive(false);
    }, [launchAdaptive]),
  );

  // Silently check if teacher approved the remedial while student waits
  useEffect(() => {
    if (entry?.status !== 'awaiting_teacher') return;
    const timer = setInterval(() => {
      void launchAdaptive(true);
    }, 8000);
    return () => clearInterval(timer);
  }, [entry?.status, launchAdaptive]);

  const openRemedialResults = (rem: AdaptiveRemedialSummary) => {
    if (!rem.quest_id || !rem.attempt_id) return;
    router.push({
      pathname: '/quest/victory',
      params: {
        questId: rem.quest_id,
        ...(rem.assignment_id ? { assignmentId: rem.assignment_id } : {}),
        attemptId: rem.attempt_id,
      },
    } as any);
  };

  const openRemedialQuiz = (rem: AdaptiveRemedialSummary) => {
    if (!rem.quest_id) return;
    router.push({
      pathname: '/quest/quiz',
      params: {
        questId: rem.quest_id,
        ...(rem.assignment_id ? { assignmentId: rem.assignment_id } : {}),
        skillId,
      },
    } as any);
  };

  const latestRem = entry?.latest_remedial ?? null;
  const pastRems = entry?.past_remedials ?? [];
  const hasMiniLesson = Boolean(latestRem?.released_at && latestRem?.explanation?.trim());

  if (launching) {
    return (
      <Screen>
        <AppHeader title="Adaptive Questions" onBack={() => router.back()} />
        <View style={styles.center}>
          <ActivityIndicator size="large" color="#7A304A" />
          <Text style={styles.loadingText}>Preparing your adaptive questions…</Text>
        </View>
      </Screen>
    );
  }

  return (
    <Screen>
      <AppHeader
        title={entry?.title ? topicTitle(entry.title) : 'Adaptive Questions'}
        onBack={() => router.replace('/(tabs)/skill-tree')}
      />
      <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
        {error ? (
          <Card>
            <View style={styles.statusRow}>
              <MaterialIcons
                name={
                  errorCode === 'teacher_quizzes_incomplete' || errorCode === 'no_teacher_quizzes_assigned'
                    ? 'lock-outline'
                    : 'error-outline'
                }
                size={24}
                color={
                  errorCode === 'teacher_quizzes_incomplete' || errorCode === 'no_teacher_quizzes_assigned'
                    ? '#B45309'
                    : '#B91C1C'
                }
              />
              <Text style={styles.statusTitle}>
                {errorCode === 'teacher_quizzes_incomplete' || errorCode === 'no_teacher_quizzes_assigned'
                  ? 'Adaptive Quiz Locked'
                  : 'Unable to open topic'}
              </Text>
            </View>
            <Text style={styles.statusBody}>{error}</Text>
            <View style={{ marginTop: 12, gap: 8 }}>
              {skillId && (errorCode === 'teacher_quizzes_incomplete' || errorCode === 'no_teacher_quizzes_assigned') ? (
                <ChunkyButton
                  title="Open Topic Quizzes"
                  onPress={() => router.replace({ pathname: '/quest/topic', params: { skillId } } as any)}
                />
              ) : (
                <ChunkyButton title="Try Again" onPress={() => void launchAdaptive(false)} />
              )}
              <ChunkyButton
                title="Back to Islands"
                onPress={() => router.replace('/(tabs)/skill-tree')}
              />
            </View>
          </Card>
        ) : entry?.status === 'mastered' ? (
          <Card>
            <View style={styles.statusRow}>
              <MaterialIcons name="emoji-events" size={26} color="#D97706" />
              <Text style={styles.statusTitle}>Topic Mastered</Text>
            </View>
            <Text style={styles.statusBody}>
              Great job! You have mastered {entry.title ? topicTitle(entry.title) : 'this topic'}.
              You can review your quizzes anytime from the Quizzes tab or continue to the next island.
            </Text>
            <View style={{ marginTop: 14, gap: 8 }}>
              <ChunkyButton
                title="Back to Islands"
                onPress={() => router.replace('/(tabs)/skill-tree')}
              />
            </View>
          </Card>
        ) : (
          <Card>
            <View style={styles.statusRow}>
              <MaterialIcons name="hourglass-top" size={24} color="#B45309" />
              <Text style={styles.statusTitle}>Awaiting Teacher Approval</Text>
            </View>
            <Text style={styles.statusBody}>
              We prepared a targeted remedial check based on your recent adaptive answers. As soon
              as your teacher approves it, you can start right here.
            </Text>
          </Card>
        )}

        {latestRem && (
          <Card>
            <Text style={styles.sectionLabel}>LATEST ADAPTIVE REMEDIAL</Text>
            <Text style={styles.remedialTitle}>
              {latestRem.title || 'Targeted Remedial Check'}
            </Text>
            <Text style={styles.remedialMeta}>
              {latestRem.status === 'completed' || latestRem.state === 'followup_complete' || latestRem.attempt_state === 'finalized'
                ? latestRem.score_total
                  ? `Completed · ${latestRem.score_correct ?? 0}/${latestRem.score_total}`
                  : 'Completed'
                : latestRem.status === 'awaiting_teacher' || latestRem.state === 'awaiting_teacher' || !latestRem.released_at
                  ? 'Awaiting teacher approval'
                  : latestRem.status === 'in_progress' || latestRem.attempt_id
                    ? 'In progress'
                    : 'Ready to start'}
            </Text>

            {hasMiniLesson && (
              <View style={styles.dropdownCard}>
                <TouchableOpacity
                  accessibilityRole="button"
                  accessibilityState={{ expanded: miniLessonOpen }}
                  activeOpacity={0.8}
                  onPress={() => setMiniLessonOpen((prev) => !prev)}
                  style={styles.dropdownHeader}
                >
                  <View style={styles.dropdownLeft}>
                    <MaterialIcons name="menu-book" size={16} color="#6B21A8" />
                    <Text style={styles.dropdownTitle}>TARGETED MINI-LESSON</Text>
                  </View>
                  <View style={styles.dropdownRight}>
                    <Text style={styles.dropdownToggleText}>
                      {miniLessonOpen ? 'Hide' : 'Open'}
                    </Text>
                    <MaterialIcons
                      name={miniLessonOpen ? 'keyboard-arrow-up' : 'keyboard-arrow-down'}
                      size={20}
                      color="#6B21A8"
                    />
                  </View>
                </TouchableOpacity>
                {miniLessonOpen && (
                  <Text style={styles.dropdownBody}>{latestRem.explanation?.trim()}</Text>
                )}
              </View>
            )}

            {latestRem.released_at && latestRem.quest_id ? (
              <View style={{ marginTop: 12 }}>
                {(latestRem.status === 'completed' || latestRem.attempt_state === 'finalized') && latestRem.attempt_id ? (
                  <ChunkyButton
                    title="View Remedial Results"
                    onPress={() => openRemedialResults(latestRem)}
                  />
                ) : (
                  <ChunkyButton
                    title={latestRem.status === 'in_progress' || latestRem.attempt_id ? 'Resume Remedial' : 'Start Remedial'}
                    onPress={() => openRemedialQuiz(latestRem)}
                  />
                )}
              </View>
            ) : null}
          </Card>
        )}

        {pastRems.length > 0 && (
          <Card>
            <TouchableOpacity
              accessibilityRole="button"
              accessibilityState={{ expanded: pastOpen }}
              activeOpacity={0.8}
              onPress={() => setPastOpen((prev) => !prev)}
              style={styles.pastHeader}
            >
              <Text style={styles.sectionLabel}>PAST REMEDIALS ({pastRems.length})</Text>
              <MaterialIcons
                name={pastOpen ? 'keyboard-arrow-up' : 'keyboard-arrow-down'}
                size={22}
                color="#7A304A"
              />
            </TouchableOpacity>
            {pastOpen && (
              <View style={styles.pastList}>
                {pastRems.map((item, idx) => (
                  <View key={item.id} style={styles.pastRow}>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.pastTitle}>
                        {item.title || `Remedial Check #${pastRems.length - idx}`}
                      </Text>
                      <Text style={styles.pastMeta}>Completed</Text>
                    </View>
                    {item.quest_id && item.attempt_id ? (
                      <TouchableOpacity
                        style={styles.pastBtn}
                        onPress={() => openRemedialResults(item)}
                      >
                        <Text style={styles.pastBtnText}>View Results</Text>
                      </TouchableOpacity>
                    ) : null}
                  </View>
                ))}
              </View>
            )}
          </Card>
        )}

        <View style={styles.footerActions}>
          <TouchableOpacity
            style={styles.secondaryBtn}
            onPress={() => router.replace({ pathname: '/(tabs)/library', params: { tab: 'quizzes' } } as any)}
          >
            <MaterialIcons name="quiz" size={18} color="#7A304A" />
            <Text style={styles.secondaryBtnText}>Open Quizzes Tab</Text>
          </TouchableOpacity>
        </View>
      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
    gap: 12,
  },
  loadingText: {
    fontSize: 15,
    fontWeight: '700',
    color: '#63334E',
    textAlign: 'center',
  },
  scrollContent: {
    paddingBottom: 32,
    gap: 12,
  },
  statusRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 8,
  },
  statusTitle: {
    fontSize: 18,
    fontWeight: '800',
    color: '#432033',
  },
  statusBody: {
    fontSize: 14,
    lineHeight: 20,
    color: '#5B4250',
  },
  sectionLabel: {
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 0.8,
    color: '#7A304A',
  },
  remedialTitle: {
    fontSize: 16,
    fontWeight: '800',
    color: '#432033',
    marginTop: 4,
  },
  remedialMeta: {
    fontSize: 13,
    fontWeight: '600',
    color: '#7E22CE',
    marginTop: 2,
  },
  dropdownCard: {
    marginTop: 12,
    backgroundColor: '#FAF5FF',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#E9D5FF',
    padding: 12,
  },
  dropdownHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  dropdownLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flex: 1,
  },
  dropdownRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  dropdownTitle: {
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 0.6,
    color: '#6B21A8',
  },
  dropdownToggleText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#7E22CE',
  },
  dropdownBody: {
    marginTop: 8,
    fontSize: 13,
    lineHeight: 19,
    color: '#3B0764',
  },
  pastHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  pastList: {
    marginTop: 10,
    gap: 8,
  },
  pastRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: '#F3EAE0',
  },
  pastTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: '#432033',
  },
  pastMeta: {
    fontSize: 12,
    color: '#15803D',
    fontWeight: '600',
  },
  pastBtn: {
    backgroundColor: '#F3EAE0',
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 10,
  },
  pastBtnText: {
    fontSize: 12,
    fontWeight: '800',
    color: '#7A304A',
  },
  footerActions: {
    alignItems: 'center',
    marginTop: 6,
  },
  secondaryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 12,
    backgroundColor: '#FFF5E1',
    borderWidth: 1,
    borderColor: '#E9BC58',
  },
  secondaryBtnText: {
    fontSize: 13,
    fontWeight: '800',
    color: '#7A304A',
  },
});
