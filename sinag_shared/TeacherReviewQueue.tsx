import { learningStyles, AppAlert as Alert, MobileScreen as SafeAreaView, SheetBackdrop } from './mobileUI';
import { MaterialIcons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator, FlatList, Modal, Pressable,
  ScrollView, StyleSheet, Text, TextInput, View
} from 'react-native';
import { latexToReadable } from './latexToReadable';
import type { TeacherApi } from './teacherApi';
import SinagDiagram from './TeacherDiagram';

type Step = {
  instruction?: string;
  answer_plain?: string;
  answer_latex?: string;
  // Legacy fields (old regex-based quizzes)
  expected_display?: string;
  regex?: string;
};

type ContentPayload = {
  diagram_type?: 'none' | 'svg' | 'image_url';
  diagram_data?: string | null;
  diagram_alt_text?: string;
  quest_name?: string;
  problem_text?: string;
  steps?: Step[];
};

type LessonReview = {
  id: string;
  skill: string;
  skill_name?: string;
  tier: string;
  created_at: string;
  status: 'pending' | 'approved' | 'rejected';
  template?: { id: string; content_payload: ContentPayload; target_class: string | null; published_quest: string | null; remediation?: string | null; purpose?: string; generation_metadata?: { sources?: unknown[]; grade?: number; config_version?: string } };
};

type EditState = {
  quest_name: string;
  problem_text: string;
  steps: { instruction: string; answer_plain: string; answer_latex: string }[];
};

/** Get the best readable label for a step answer */
function getStepDisplay(step: Step): string {
  if (step.answer_latex) return latexToReadable(step.answer_latex);
  if (step.answer_plain) return step.answer_plain;
  if (step.expected_display) return step.expected_display;
  return '—';
}

/** Rendered answer chip — shows Unicode-converted LaTeX or plain text */
function AnswerChip({ step }: { step: Step }) {
  const text = getStepDisplay(step);
  return (
    <View style={styles.answerChip}>
      <Text style={styles.answerChipText}>{text}</Text>
    </View>
  );
}

export default function TeacherReviewQueue({ api, classRoute, remediationRoute }: { api: TeacherApi; classRoute: string; remediationRoute: string }) {
  const router = useRouter();
  const [queue, setQueue] = useState<LessonReview[]>([]);
  const [loading, setLoading] = useState(true);
  const [editingItem, setEditingItem] = useState<LessonReview | null>(null);
  const [editState, setEditState] = useState<EditState | null>(null);
  const [saving, setSaving] = useState(false);
  const [statusFilter, setStatusFilter] = useState<'pending' | 'approved' | 'rejected'>('pending');
  const [reviewingId, setReviewingId] = useState<string | null>(null);
  const queueLoad = useRef(0);
  const [notice, setNotice] = useState('');
  const [errorText, setErrorText] = useState('');

  const loadQueue = useCallback(async () => {
    const loadId = ++queueLoad.current;
    setErrorText('');
    try {
      const response = await api.get('/teacher/review-queue/', { params: { status: statusFilter } });
      if (loadId === queueLoad.current) setQueue(response.data.results ?? response.data);
    } catch {
      if (loadId === queueLoad.current) setErrorText('Could not load the review queue. Connect and refresh.');
    } finally {
      if (loadId === queueLoad.current) setLoading(false);
    }
  }, [statusFilter]);

  useEffect(() => { setQueue([]); setLoading(true); loadQueue(); }, [loadQueue]);

  const openEdit = (item: LessonReview) => {
    const cp = item.template?.content_payload || {};
    const steps = (cp.steps || []).map((s: Step) => ({
      instruction: s.instruction || '',
      answer_plain: s.answer_plain || s.expected_display || '',
      answer_latex: s.answer_latex || '',
    }));
    setEditState({ quest_name: cp.quest_name || '', problem_text: cp.problem_text || '', steps });
    setEditingItem(item);
  };

  const updateStep = (idx: number, field: keyof EditState['steps'][0], value: string) => {
    if (!editState) return;
    const newSteps = [...editState.steps];
    newSteps[idx] = { ...newSteps[idx], [field]: value };
    setEditState({ ...editState, steps: newSteps });
  };

  const saveEdit = async () => {
    if (!editingItem || !editState) return;
    setSaving(true);
    setErrorText('');
    try {
      const original = editingItem.template?.content_payload || {};
      const updated = { ...original, ...editState, steps: editState.steps.map((step, index) => ({ ...original.steps?.[index], ...step })) };
      await api.patch(`/teacher/review-queue/${editingItem.id}/update-content/`, {
        content_payload: updated,
      });
      setEditingItem(null);
      setNotice('Changes saved. The draft still requires approval.');
      loadQueue();
    } catch (error: any) {
      setErrorText(JSON.stringify(error.response?.data || 'Failed to save changes.'));
    } finally {
      setSaving(false);
    }
  };

  const approveLesson = async (id: string) => {
    if (reviewingId) return;
    setReviewingId(id);
    setErrorText('');
    try {
      const { data } = await api.post(`/teacher/review-queue/${id}/approve/`);
      setNotice(data.message || 'Approved content is retained in your private library.');
      Alert.alert('Quiz approved', data.message || 'Open the class Homework tab and assign it from the available library.');
      await loadQueue();
    } catch (error: any) { setErrorText(JSON.stringify(error.response?.data || 'Failed to approve. The draft remains available.')); }
    finally { setReviewingId(null); }
  };

  const rejectLesson = async (id: string) => {
    if (reviewingId) return;
    setReviewingId(id);
    setErrorText('');
    try { await api.post(`/teacher/review-queue/${id}/reject/`); setNotice('Rejected draft retained in history.'); await loadQueue(); }
    catch { setErrorText('Failed to reject. The draft remains available.'); }
    finally { setReviewingId(null); }
  };

  const renderItem = ({ item }: { item: LessonReview }) => {
    const cp = item.template?.content_payload;
    const isHigh = item.tier === 'high_confidence';
    return (
      <View style={styles.card}>
        {/* Header */}
        <View style={styles.cardHeader}>
          <View style={styles.skillBadge}>
            <MaterialIcons name="auto-awesome" size={13} color="#874723" />
            <Text style={styles.skillBadgeText}>{item.skill_name || 'Unknown Skill'}</Text>
          </View>
          <View style={[styles.tierPill, isHigh ? styles.tierHigh : styles.tierLow]}>
            <Text style={[styles.tierText, isHigh ? styles.tierHigh_text : styles.tierLow_text]}>
              {isHigh ? 'High confidence' : 'Low confidence'}
            </Text>
          </View>
        </View>

        {/* Content */}
        {cp ? (
          <View style={styles.contentBox}>
            {cp.quest_name ? <Text style={styles.questName}>{cp.quest_name}</Text> : null}
            {cp.problem_text ? <Text style={styles.problemText}>{cp.problem_text}</Text> : null}
            {item.template?.remediation && <Text style={styles.problemText}>Remediation: {item.template.purpose} · release through the student’s recorded plan.</Text>}
            {item.template?.generation_metadata && <Text style={styles.problemText}>{item.template.generation_metadata.sources?.length || 0} recorded curriculum chunks · Grade {item.template.generation_metadata.grade ?? 'unavailable'} · {item.template.generation_metadata.config_version || 'Source provenance unavailable'}</Text>}
            {cp.diagram_type && <SinagDiagram type={cp.diagram_type} data={cp.diagram_data || null} altText={cp.diagram_alt_text} />}

            {cp.steps && cp.steps.length > 0 && (
              <View style={styles.stepsArea}>
                <Text style={styles.stepsLabel}>EXPECTED ANSWERS</Text>
                {cp.steps.map((step: Step, idx: number) => (
                  <View key={idx} style={styles.stepRow}>
                    <View style={styles.stepBadge}>
                      <Text style={styles.stepBadgeText}>{idx + 1}</Text>
                    </View>
                    <View style={{ flex: 1 }}>
                      {step.instruction ? (
                        <Text style={styles.stepInstruction}>{step.instruction}</Text>
                      ) : null}
                      <AnswerChip step={step} />
                    </View>
                  </View>
                ))}
              </View>
            )}
          </View>
        ) : (
          <Text style={styles.noContent}>No content generated.</Text>
        )}

        {/* Actions */}
        {item.status === 'pending' ? <View style={styles.actions}>
          <Pressable disabled={!!reviewingId} style={styles.editBtn} onPress={() => openEdit(item)}>
            <MaterialIcons name="edit" size={14} color="#8A5A00" />
            <Text style={styles.editBtnText}>Edit</Text>
          </Pressable>
          <View style={{ flex: 1 }} />
          <Pressable disabled={!!reviewingId} style={styles.rejectBtn} onPress={() => rejectLesson(item.id)}>
            <Text style={styles.rejectBtnText}>Reject</Text>
          </Pressable>
          <Pressable disabled={!!reviewingId} style={styles.approveBtn} onPress={() => approveLesson(item.id)}>
            <Text style={styles.approveBtnText}>Approve</Text>
          </Pressable>
        </View> : <View style={styles.actions}>
          <Text style={styles.problemText}>{item.status === 'rejected' ? 'Rejected · retained for reference' : item.template?.published_quest ? 'Approved · available in your homework library' : 'Approved earlier · publication needs repair'}</Text>
          {item.status === 'approved' && !item.template?.published_quest && <Pressable disabled={!!reviewingId} style={styles.approveBtn} onPress={() => approveLesson(item.id)}><Text style={styles.approveBtnText}>Publish to library</Text></Pressable>}
          {item.status === 'approved' && item.template?.published_quest && item.template?.target_class && <Pressable style={styles.approveBtn} onPress={() => router.push({ pathname: item.template?.remediation ? remediationRoute : classRoute, params: { classId: item.template!.target_class!, initialTab: 'quests' } } as any)}><Text style={styles.approveBtnText}>{item.template.remediation ? 'Open plan' : 'Open homework'}</Text></Pressable>}
        </View>}
      </View>


    );
  };

  return (
    <SafeAreaView style={styles.screen}>
      <View style={styles.topBar}>
        <Pressable onPress={() => router.back()} style={styles.backButton}>
          <MaterialIcons name="arrow-back" size={24} color="#26323E" />
        </Pressable>
        <Text style={styles.headerTitle}>AI Review Queue</Text>
      </View>
      {notice ? <Text style={{ paddingHorizontal: 20, paddingVertical: 10, color: '#25784B' }}>{notice}</Text> : null}
      {errorText ? <Text accessibilityRole="alert" style={{ paddingHorizontal: 20, paddingVertical: 10, color: '#A12B33' }}>{errorText}</Text> : null}

      <View style={{ flexDirection: 'row', paddingHorizontal: 20, paddingVertical: 10, gap: 8 }}>
        {(['pending', 'approved', 'rejected'] as const).map(value => (
          <Pressable key={value} disabled={!!reviewingId} onPress={() => setStatusFilter(value)} accessibilityRole="tab" accessibilityState={{ selected: statusFilter === value }}
            style={[styles.editBtn, { flex: 1, justifyContent: 'center', backgroundColor: statusFilter === value ? '#F7EDDD' : '#F4F6F8' }]}>
            <Text style={styles.editBtnText}>{value[0].toUpperCase() + value.slice(1)}</Text>
          </Pressable>
        ))}
      </View>

      {loading ? (
        <ActivityIndicator size="large" color="#874723" style={styles.loader} />
      ) : (
        <FlatList
          data={queue}
          keyExtractor={i => i.id}
          renderItem={renderItem}
          contentContainerStyle={styles.list}
          ListEmptyComponent={
            <View style={styles.empty}>
              <MaterialIcons name="done-all" size={48} color="#874723" />
              <Text style={styles.emptyText}>No {statusFilter} AI drafts.</Text>
            </View>
          }
        />
      )}

      {/* ===== EDIT MODAL ===== */}
      <Modal animationType="slide" transparent visible={!!editingItem} onRequestClose={() => setEditingItem(null)}>
        <SheetBackdrop style={styles.overlay}>
          <View style={styles.sheet}>
            <View style={styles.sheetHeader}>
              <View style={{ flex: 1 }}>
                <Text style={styles.sheetTitle}>Edit Quiz Content</Text>
                <Text style={styles.sheetSubtitle}>Write answers in plain text — math renders automatically for students.</Text>
              </View>
              <Pressable onPress={() => setEditingItem(null)} style={{ padding: 4 }}>
                <MaterialIcons name="close" size={25} color="#66717F" />
              </Pressable>
            </View>

            <ScrollView style={styles.formScroll} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">

              {/* Quest Name */}
              <Text style={styles.inputLabel}>QUEST NAME</Text>
              <TextInput
                style={styles.textInput}
                value={editState?.quest_name || ''}
                onChangeText={t => editState && setEditState({ ...editState, quest_name: t })}
                placeholder="e.g. Formula Flip"
                placeholderTextColor="#9AA4B2"
              />

              {/* Problem Text */}
              <Text style={styles.inputLabel}>PROBLEM TEXT</Text>
              <TextInput
                style={[styles.textInput, { minHeight: 90 }]}
                multiline textAlignVertical="top"
                value={editState?.problem_text || ''}
                onChangeText={t => editState && setEditState({ ...editState, problem_text: t })}
                placeholder="e.g. Given y = mx + b, isolate x in terms of y, m, and b."
                placeholderTextColor="#9AA4B2"
              />

              {/* Steps */}
              <Text style={styles.inputLabel}>STEPS & EXPECTED ANSWERS</Text>
              <View style={styles.hintBox}>
                <MaterialIcons name="lightbulb-outline" size={16} color="#8A5A00" />
                <Text style={styles.hintText}>
                  Type what you want the student to enter. For fractions write: (y - b) / m.
                  For exponents write: x^2. Plain text only — no math symbols needed.
                </Text>
              </View>

              {editState?.steps.map((step, idx) => (
                <View key={idx} style={styles.stepFormCard}>
                  <View style={styles.stepFormHeader}>
                    <View style={styles.stepBadge}>
                      <Text style={styles.stepBadgeText}>{idx + 1}</Text>
                    </View>
                    <Text style={styles.stepFormTitle}>Step {idx + 1}</Text>
                  </View>

                  <Text style={styles.inputLabel}>What should the student do?</Text>
                  <TextInput
                    style={styles.textInput}
                    value={step.instruction}
                    onChangeText={t => updateStep(idx, 'instruction', t)}
                    placeholder="e.g. Subtract b from both sides"
                    placeholderTextColor="#9AA4B2"
                  />

                  <Text style={styles.inputLabel}>Expected answer (plain text)</Text>
                  <TextInput
                    style={styles.textInput}
                    value={step.answer_plain}
                    onChangeText={t => updateStep(idx, 'answer_plain', t)}
                    placeholder="e.g. mx = y - b"
                    placeholderTextColor="#9AA4B2"
                  />

                  {/* Live preview */}
                  {step.answer_plain || step.answer_latex ? (
                    <View style={styles.previewBox}>
                      <Text style={styles.previewLabel}>STUDENT WILL SEE:</Text>
                      <Text style={styles.previewMath}>
                        {step.answer_latex
                          ? latexToReadable(step.answer_latex)
                          : step.answer_plain}
                      </Text>
                    </View>
                  ) : null}
                </View>
              ))}

              <View style={{ height: 24 }} />
            </ScrollView>

            <Pressable
              onPress={saveEdit}
              disabled={saving}
              style={[styles.confirmButton, saving && { opacity: 0.55 }]}
            >
              {saving
                ? <ActivityIndicator color="#FFF" />
                : <Text style={styles.confirmButtonText}>Save changes</Text>}
            </Pressable>
          </View>
        </SheetBackdrop>
      </Modal>
    </SafeAreaView>
  );
}

const styles = learningStyles({
  screen: { flex: 1, backgroundColor: '#F0F4FA' },
  topBar: { height: 64, paddingHorizontal: 20, flexDirection: 'row', alignItems: 'center', backgroundColor: '#FFF', borderBottomWidth: 1, borderBottomColor: '#E1E6ED' },
  backButton: { marginRight: 15 },
  headerTitle: { fontSize: 20, fontWeight: '900', color: '#171B20' },
  loader: { flex: 1 },
  list: { padding: 16, paddingBottom: 48 },

  // Card
  card: { backgroundColor: '#FFF', borderRadius: 22, marginBottom: 16, overflow: 'hidden', elevation: 3, shadowColor: '#0A1929', shadowOpacity: 0.08, shadowRadius: 14 },
  cardHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, paddingTop: 14, paddingBottom: 10, gap: 8 },
  skillBadge: { flexDirection: 'row', alignItems: 'center', gap: 5, backgroundColor: '#E7F3FE', paddingHorizontal: 10, paddingVertical: 5, borderRadius: 20, flexShrink: 1 },
  skillBadgeText: { color: '#874723', fontSize: 12, fontWeight: '800', flexShrink: 1 },
  tierPill: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 20 },
  tierHigh: { backgroundColor: '#E4F8EE' },
  tierLow: { backgroundColor: '#FFF4DE' },
  tierText: { fontSize: 11, fontWeight: '800' },
  tierHigh_text: { color: '#1A7A43' },
  tierLow_text: { color: '#8A5A00' },
  contentBox: { paddingHorizontal: 16, paddingBottom: 14 },
  questName: { fontSize: 17, fontWeight: '900', color: '#17212B', marginBottom: 6 },
  problemText: { fontSize: 14, color: '#3D4E60', lineHeight: 22, marginBottom: 14 },
  noContent: { padding: 16, color: '#9AA4B2', fontSize: 13 },

  // Steps display
  stepsArea: { backgroundColor: '#F2F6FC', borderRadius: 16, padding: 14 },
  stepsLabel: { fontSize: 10, fontWeight: '900', color: '#788898', letterSpacing: 1.1, marginBottom: 12 },
  stepRow: { flexDirection: 'row', marginBottom: 12, gap: 10 },
  stepBadge: { width: 26, height: 26, borderRadius: 13, backgroundColor: '#874723', alignItems: 'center', justifyContent: 'center', marginTop: 2 },
  stepBadgeText: { color: '#FFF', fontSize: 12, fontWeight: '900' },
  stepInstruction: { fontSize: 12, color: '#5A6878', marginBottom: 5, fontStyle: 'italic' },
  answerChip: { backgroundColor: '#FFF', borderRadius: 12, paddingHorizontal: 14, paddingVertical: 9, borderWidth: 1, borderColor: '#DCEAF7', alignSelf: 'flex-start' },
  answerChipText: { fontSize: 17, fontWeight: '700', color: '#17212B', letterSpacing: 0.3 },

  // Actions
  actions: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, paddingVertical: 14, borderTopWidth: 1, borderTopColor: '#EFF3F8', gap: 10 },
  editBtn: { flexDirection: 'row', alignItems: 'center', gap: 5, backgroundColor: '#FFF0C9', paddingHorizontal: 14, paddingVertical: 9, borderRadius: 12 },
  editBtnText: { color: '#8A5A00', fontWeight: '900', fontSize: 13 },
  rejectBtn: { backgroundColor: '#FDECEB', paddingHorizontal: 18, paddingVertical: 10, borderRadius: 12 },
  rejectBtnText: { color: '#B3261E', fontWeight: '900', fontSize: 13 },
  approveBtn: { backgroundColor: '#E0F3FD', paddingHorizontal: 18, paddingVertical: 10, borderRadius: 12 },
  approveBtnText: { color: '#874723', fontWeight: '900', fontSize: 13 },

  empty: { alignItems: 'center', justifyContent: 'center', marginTop: 100, gap: 12 },
  emptyText: { fontSize: 16, color: '#596473', fontWeight: '600' },

  // Edit Modal
  overlay: { flex: 1, backgroundColor: 'rgba(10,24,40,0.55)', justifyContent: 'flex-end' },
  sheet: { backgroundColor: '#FFF', borderTopLeftRadius: 30, borderTopRightRadius: 30, height: '92%', paddingHorizontal: 22, paddingTop: 22, paddingBottom: 16 },
  sheetHeader: { flexDirection: 'row', alignItems: 'flex-start', gap: 10, marginBottom: 18 },
  sheetTitle: { color: '#17212B', fontSize: 21, fontWeight: '900' },
  sheetSubtitle: { color: '#66717F', fontSize: 12, marginTop: 3, lineHeight: 18 },
  formScroll: { flex: 1 },

  inputLabel: { color: '#4A5A6A', fontSize: 11, fontWeight: '900', marginTop: 18, marginBottom: 8, letterSpacing: 0.9 },
  textInput: { backgroundColor: '#F4F7FA', borderRadius: 13, padding: 14, fontSize: 15, color: '#171B20', borderWidth: 1, borderColor: '#DDE4ED' },

  hintBox: { flexDirection: 'row', gap: 8, backgroundColor: '#FFF6E0', padding: 13, borderRadius: 12, marginBottom: 4, alignItems: 'flex-start' },
  hintText: { flex: 1, fontSize: 13, color: '#7A5200', lineHeight: 19 },

  stepFormCard: { backgroundColor: '#F8FAFD', borderRadius: 18, padding: 16, marginTop: 14, borderWidth: 1, borderColor: '#E2EAF4' },
  stepFormHeader: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 14 },
  stepFormTitle: { fontSize: 15, fontWeight: '800', color: '#17212B' },

  previewBox: { marginTop: 12, backgroundColor: '#EFF8FF', borderRadius: 12, padding: 14, borderWidth: 1, borderColor: '#C6E4F8' },
  previewLabel: { fontSize: 10, fontWeight: '900', color: '#7AAAC5', letterSpacing: 0.8, marginBottom: 6 },
  previewMath: { fontSize: 19, fontWeight: '700', color: '#0A3A5A', letterSpacing: 0.5 },

  confirmButton: { height: 54, borderRadius: 27, backgroundColor: '#874723', alignItems: 'center', justifyContent: 'center', marginTop: 14 },
  confirmButtonText: { color: '#FFF', fontWeight: '900', fontSize: 15, letterSpacing: 0.5 },
}, 'teacher');
