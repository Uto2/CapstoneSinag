import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import { StudioBadge, StudioProgressBar, teacherCardShadow, teacherColors } from './teacherTheme';
import { formatTeacherError } from './TeacherMarkdownPreview';

type Api = { get: (url: string, options?: any) => Promise<{ data: any }> };

type TopicMonitoringPayload = {
  class_id: string;
  class_name: string;
  grade_level: number;
  mastery_threshold: number;
  topics: Array<{
    id: string;
    name: string;
    display_name: string;
    term_number: number;
    assigned_quiz_count: number;
    skip_in_progression: boolean;
  }>;
  selected_skill: {
    id: string;
    name: string;
    display_name: string;
    term_number: number;
    skip_in_progression: boolean;
    assigned_quizzes: Array<{
      id: string;
      assignment_id: string;
      name: string;
      passing_score_percent: number;
      problem_count: number;
      version_number: number;
    }>;
  } | null;
  students: Array<{
    student_id: string;
    student_name: string;
    username: string;
    student_lrn: string;
    quiz_completed_count: number;
    quiz_assigned_count: number;
    quiz_progress_pct: number;
    quizzes: Array<{
      quest_id: string;
      assignment_id: string;
      name: string;
      status: 'not_started' | 'in_progress' | 'completed';
      score_correct: number | null;
      score_total: number | null;
      score_percent: number | null;
      passing_score_percent: number;
      passed: boolean | null;
      remedial_status: string;
    }>;
    topic_mastery_p_l: number | null;
    topic_mastery_pct: number | null;
    mastery_band: string;
    mastery_band_label: string;
    is_mastered: boolean;
    struggling_skills: Array<{ micro_skill_id: string; name: string; p_l: number; mastery_band_label: string }>;
    full_progress_low_mastery: boolean;
  }>;
};

const REMEDIAL_LABELS: Record<string, { label: string; tone: 'success' | 'warning' | 'danger' | 'neutral' }> = {
  none: { label: 'None', tone: 'neutral' },
  preparing: { label: 'Preparing', tone: 'warning' },
  awaiting_teacher: { label: 'Awaiting Approval', tone: 'danger' },
  ready: { label: 'Remedial Ready', tone: 'warning' },
  in_progress: { label: 'In Progress', tone: 'warning' },
  completed: { label: 'Completed', tone: 'success' },
  optional: { label: 'Optional', tone: 'neutral' },
  recommended_practice: { label: 'Optional (Weak KC)', tone: 'warning' },
  generation_failed: { label: 'Gen Failed', tone: 'danger' },
};

export default function TeacherTopicMonitoringPanel({
  api,
  classId,
}: {
  api: Api;
  classId: string;
}) {
  const [selectedSkillId, setSelectedSkillId] = useState<string | null>(null);
  const [data, setData] = useState<TopicMonitoringPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [onlyLowMasteryComplete, setOnlyLowMasteryComplete] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await api.get(`/classes/${classId}/topic-monitoring/`, {
        params: selectedSkillId ? { skill_id: selectedSkillId } : undefined,
      });
      setData(res.data as TopicMonitoringPayload);
    } catch (e: any) {
      setData(null);
      setError(formatTeacherError(e, 'Could not load topic quiz and mastery monitoring.'));
    } finally {
      setLoading(false);
    }
  }, [api, classId, selectedSkillId]);

  useEffect(() => {
    void load();
  }, [load]);

  const lowMasteryCompleteCount = useMemo(
    () => (data?.students || []).filter((s) => s.full_progress_low_mastery).length,
    [data],
  );

  const displayedStudents = useMemo(() => {
    const rows = data?.students || [];
    return onlyLowMasteryComplete ? rows.filter((s) => s.full_progress_low_mastery) : rows;
  }, [data, onlyLowMasteryComplete]);

  return (
    <View style={styles.card}>
      <View style={styles.headerRow}>
        <View style={{ flex: 1 }}>
          <StudioBadge label="TOPIC QUIZ & MASTERY MONITORING" tone="primary" icon="fact-check" />
          <Text style={styles.title}>Completion vs. Mastery Monitor</Text>
          <Text style={styles.sub}>
            Quiz Progress, Quiz Scores, Remedials, and Topic Mastery are tracked in separate columns.
          </Text>
        </View>
      </View>

      {data?.topics && data.topics.length > 0 && (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.topicStrip}>
          {data.topics.map((t) => {
            const active = (selectedSkillId || data.selected_skill?.id) === t.id;
            return (
              <Pressable
                key={t.id}
                onPress={() => setSelectedSkillId(t.id)}
                style={[styles.topicChip, active && styles.topicChipActive]}
              >
                <Text style={[styles.topicChipText, active && styles.topicChipTextActive]}>
                  T{t.term_number}: {t.display_name || t.name} ({t.assigned_quiz_count})
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>
      )}

      <View style={styles.filterRow}>
        <Pressable
          onPress={() => setOnlyLowMasteryComplete((v) => !v)}
          style={[styles.alertFilter, onlyLowMasteryComplete && styles.alertFilterActive]}
        >
          <MaterialIcons
            name="warning-amber"
            size={16}
            color={onlyLowMasteryComplete ? '#FFF' : '#B45309'}
          />
          <Text style={[styles.alertFilterText, onlyLowMasteryComplete && { color: '#FFF' }]}>
            100% Progress / Low Mastery ({lowMasteryCompleteCount})
          </Text>
        </Pressable>
      </View>

      {loading ? (
        <ActivityIndicator color={teacherColors.primary} style={{ marginVertical: 14 }} />
      ) : error ? (
        <View style={styles.errorBox}>
          <MaterialIcons name="error-outline" size={18} color={teacherColors.danger} />
          <Text style={styles.errorText}>{error}</Text>
          <Pressable onPress={() => void load()} style={styles.retryBtn} accessibilityRole="button">
            <Text style={styles.retryBtnText}>Retry</Text>
          </Pressable>
        </View>
      ) : !data?.selected_skill ? (
        <Text style={styles.empty}>No topic data available yet.</Text>
      ) : displayedStudents.length === 0 ? (
        <Text style={styles.empty}>
          {onlyLowMasteryComplete
            ? 'No students match the 100% Progress / Low Mastery filter.'
            : 'No students enrolled in this class yet.'}
        </Text>
      ) : (
        <View style={{ gap: 10 }}>
          {displayedStudents.map((student) => (
            <View
              key={student.student_id}
              style={[styles.studentRow, student.full_progress_low_mastery && styles.studentRowFlagged]}
            >
              <View style={styles.studentTop}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.studentName}>{student.student_name}</Text>
                  <Text style={styles.studentSub}>
                    @{student.username}
                    {student.student_lrn ? ` · LRN ${student.student_lrn}` : ''}
                  </Text>
                </View>
                {student.full_progress_low_mastery && (
                  <StudioBadge label="100% Progress · Low Mastery" tone="danger" />
                )}
              </View>

              {/* Separate Columns: Quiz Progress vs Topic Mastery */}
              <View style={styles.metricsSplit}>
                <View style={styles.metricCol}>
                  <Text style={styles.colLabel}>QUIZ PROGRESS</Text>
                  <Text style={styles.colValue}>
                    {student.quiz_completed_count}/{student.quiz_assigned_count} · {student.quiz_progress_pct}%
                  </Text>
                  <StudioProgressBar value={student.quiz_progress_pct} tone="primary" height={6} />
                </View>
                <View style={styles.metricCol}>
                  <Text style={styles.colLabel}>TOPIC MASTERY (BKT)</Text>
                  <Text style={styles.colValue}>
                    {student.topic_mastery_pct !== null
                      ? `${student.topic_mastery_pct}% · ${student.mastery_band_label}`
                      : 'Not Assessed'}
                  </Text>
                  <StudioProgressBar
                    value={student.topic_mastery_pct ?? 0}
                    tone={student.is_mastered ? 'success' : 'warning'}
                    height={6}
                  />
                </View>
              </View>

              {/* Quiz Scores & Remedial Status */}
              {student.quizzes.length > 0 && (
                <View style={styles.quizzesWrap}>
                  {student.quizzes.map((q) => {
                    const remMeta = REMEDIAL_LABELS[q.remedial_status] || REMEDIAL_LABELS.none;
                    return (
                      <View key={q.assignment_id} style={styles.quizCell}>
                        <Text style={styles.quizCellTitle} numberOfLines={1}>
                          {q.name}
                        </Text>
                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                          {q.status === 'completed' ? (
                            <StudioBadge
                              label={`${q.score_correct ?? 0}/${q.score_total ?? 0} (${Math.round(q.score_percent ?? 0)}%) · ${q.passed ? 'Pass' : 'Fail'}`}
                              tone={q.passed ? 'success' : 'danger'}
                            />
                          ) : (
                            <StudioBadge
                              label={q.status === 'in_progress' ? 'In Progress' : 'Not Started'}
                              tone="neutral"
                            />
                          )}
                          {q.remedial_status !== 'none' && (
                            <StudioBadge label={`Remedial: ${remMeta.label}`} tone={remMeta.tone} />
                          )}
                        </View>
                      </View>
                    );
                  })}
                </View>
              )}

              {/* Struggling Skills */}
              {student.struggling_skills.length > 0 && (
                <View style={styles.struggleWrap}>
                  <Text style={styles.colLabel}>STRUGGLING SKILLS:</Text>
                  <Text style={styles.struggleText}>
                    {student.struggling_skills.map((s) => s.name).join(', ')}
                  </Text>
                </View>
              )}
            </View>
          ))}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: teacherColors.surface,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: teacherColors.border,
    padding: 14,
    marginBottom: 14,
    gap: 10,
    ...teacherCardShadow,
  },
  headerRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  title: { fontSize: 17, fontWeight: '900', color: teacherColors.ink, marginTop: 4 },
  sub: { fontSize: 12, color: teacherColors.inkMuted, marginTop: 2 },
  topicStrip: { gap: 6, paddingVertical: 2 },
  topicChip: {
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: teacherColors.border,
    backgroundColor: teacherColors.surfaceSubtle,
  },
  topicChipActive: { backgroundColor: teacherColors.primary, borderColor: teacherColors.primary },
  topicChipText: { fontSize: 12, fontWeight: '700', color: teacherColors.ink },
  topicChipTextActive: { color: '#FFF' },
  filterRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  alertFilter: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 11,
    paddingVertical: 7,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: '#FDE68A',
    backgroundColor: '#FFFBEB',
  },
  alertFilterActive: { backgroundColor: '#B45309', borderColor: '#B45309' },
  alertFilterText: { fontSize: 12, fontWeight: '800', color: '#92400E' },
  empty: { fontSize: 13, color: teacherColors.inkMuted, fontStyle: 'italic' },
  errorBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    padding: 10,
    borderRadius: 10,
    backgroundColor: '#FEF2F2',
    borderWidth: 1,
    borderColor: '#FECACA',
  },
  errorText: { flex: 1, fontSize: 12.5, fontWeight: '700', color: '#B91C1C' },
  retryBtn: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
    backgroundColor: '#FFF',
    borderWidth: 1,
    borderColor: '#FECACA',
  },
  retryBtnText: { fontSize: 12, fontWeight: '800', color: '#B91C1C' },
  studentRow: {
    padding: 12,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: teacherColors.border,
    backgroundColor: teacherColors.surfaceSubtle,
    gap: 8,
  },
  studentRowFlagged: { borderColor: '#FCA5A5', backgroundColor: '#FFF7F7' },
  studentTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' },
  studentName: { fontSize: 14, fontWeight: '800', color: teacherColors.ink },
  studentSub: { fontSize: 11.5, color: teacherColors.inkMuted },
  metricsSplit: { flexDirection: 'row', gap: 10, flexWrap: 'wrap' },
  metricCol: { flex: 1, minWidth: 130, gap: 4 },
  colLabel: { fontSize: 10, fontWeight: '800', letterSpacing: 0.8, color: teacherColors.inkMuted },
  colValue: { fontSize: 13, fontWeight: '800', color: teacherColors.ink },
  quizzesWrap: { gap: 6, marginTop: 2 },
  quizCell: {
    backgroundColor: '#FFF',
    borderRadius: 9,
    borderWidth: 1,
    borderColor: teacherColors.border,
    padding: 8,
    gap: 4,
  },
  quizCellTitle: { fontSize: 12.5, fontWeight: '800', color: teacherColors.ink },
  struggleWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 4, alignItems: 'center' },
  struggleText: { fontSize: 12, fontWeight: '700', color: '#991B1B' },
});
