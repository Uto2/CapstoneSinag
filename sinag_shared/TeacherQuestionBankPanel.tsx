import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import { AI_REQUEST_TIMEOUT_MS, type TeacherApi } from './teacherApi';
import { formatTeacherError } from './TeacherMarkdownPreview';
import { SheetBackdrop } from './mobileUI';
import { teacherColors } from './teacherTheme';

export type BankItem = {
  id: string;
  skill_id: string;
  skill_name: string;
  micro_skill_id?: string | null;
  micro_skill_code?: string | null;
  micro_skill_name?: string | null;
  class_id?: string | null;
  class_name?: string;
  grade_level?: number;
  difficulty_tier: 'easy' | 'medium' | 'hard';
  usage_mode: string;
  review_status: 'pending' | 'approved' | 'rejected' | 'archived';
  family_id: string;
  content_payload: {
    problem_text?: string;
    difficulty_tier?: string;
    steps?: {
      instruction?: string;
      step_type?: string;
      options?: string[];
      answer_plain?: string;
      expected_display?: string;
      hints?: string[];
    }[];
  };
  created_at?: string | null;
};

export type BankShortage = {
  id: string;
  class_id: string;
  class_name: string;
  grade_level: number;
  skill_id: string;
  skill_name: string;
  difficulty_tier: 'easy' | 'medium' | 'hard' | 'any';
  status: string;
  waiting_count: number;
  requested_count: number;
};

type CoverageTopic = {
  skill_id: string;
  skill_name: string;
  term_number: number;
  easy: { approved: number; pending: number };
  medium: { approved: number; pending: number };
  hard: { approved: number; pending: number };
  total_approved: number;
  total_pending: number;
  open_shortages: BankShortage[];
};

const TIER_STYLE: Record<'easy' | 'medium' | 'hard', { bg: string; fg: string; label: string }> = {
  easy: { bg: '#DCFCE7', fg: '#166534', label: 'EASY' },
  medium: { bg: '#FEF3C7', fg: '#92400E', label: 'MEDIUM' },
  hard: { bg: '#FEE2E2', fg: '#991B1B', label: 'HARD' },
};

export default function TeacherQuestionBankPanel({
  api,
  items,
  shortages,
  statusFilter,
  onReload,
  onNotice,
  onError,
}: {
  api: TeacherApi;
  items: BankItem[];
  shortages: BankShortage[];
  statusFilter: 'pending' | 'approved' | 'rejected';
  onReload: () => Promise<void>;
  onNotice: (msg: string) => void;
  onError: (msg: string) => void;
}) {
  const [busy, setBusy] = useState(false);
  const [selected, setSelected] = useState<BankItem | null>(null);
  const [editing, setEditing] = useState(false);
  const [editText, setEditText] = useState('');
  const [editTier, setEditTier] = useState<'easy' | 'medium' | 'hard'>('medium');
  const [editInstruction, setEditInstruction] = useState('');
  const [editAnswer, setEditAnswer] = useState('');
  const [editOptionsText, setEditOptionsText] = useState('');

  // Coverage & Generate Batch state
  const [showCoverage, setShowCoverage] = useState(false);
  const [classes, setClasses] = useState<{ id: string; name: string; grade_level: number }[]>([]);
  const [selectedClassId, setSelectedClassId] = useState<string>('');
  const [coverageTopics, setCoverageTopics] = useState<CoverageTopic[]>([]);
  const [coverageLoading, setCoverageLoading] = useState(false);

  const [showGenModal, setShowGenModal] = useState(false);
  const [genSkillId, setGenSkillId] = useState('');
  const [genTier, setGenTier] = useState<'mixed' | 'easy' | 'medium' | 'hard'>('mixed');
  const [genCount, setGenCount] = useState<number>(5);
  const [genFocus, setGenFocus] = useState('');

  const loadClasses = useCallback(async () => {
    try {
      const res = await api.get('/classes/');
      const list = Array.isArray(res.data?.results) ? res.data.results : Array.isArray(res.data) ? res.data : [];
      const mapped = list.map((c: any) => ({ id: String(c.id), name: String(c.name), grade_level: Number(c.grade_level) }));
      setClasses(mapped);
      if (mapped.length > 0 && !selectedClassId) {
        setSelectedClassId(mapped[0].id);
      }
    } catch {
      // ignore non-fatal class lookup
    }
  }, [api, selectedClassId]);

  const loadCoverage = useCallback(async (classId: string) => {
    if (!classId) return;
    setCoverageLoading(true);
    try {
      const res = await api.get('/teacher/question-bank/coverage/', { params: { class_id: classId } });
      const topics: CoverageTopic[] = res.data?.topics ?? [];
      setCoverageTopics(topics);
      if (topics.length > 0 && !genSkillId) {
        setGenSkillId(topics[0].skill_id);
      }
    } catch {
      setCoverageTopics([]);
    } finally {
      setCoverageLoading(false);
    }
  }, [api, genSkillId]);

  useEffect(() => {
    if ((showCoverage || showGenModal) && classes.length === 0) {
      void loadClasses();
    }
  }, [showCoverage, showGenModal, classes.length, loadClasses]);

  useEffect(() => {
    if ((showCoverage || showGenModal) && selectedClassId) {
      void loadCoverage(selectedClassId);
    }
  }, [showCoverage, showGenModal, selectedClassId, loadCoverage]);

  const openItem = (item: BankItem) => {
    setSelected(item);
    setEditing(false);
    const step = item.content_payload?.steps?.[0];
    setEditText(item.content_payload?.problem_text || '');
    setEditTier(item.difficulty_tier);
    setEditInstruction(step?.instruction || 'Choose the correct answer.');
    setEditAnswer(step?.answer_plain || step?.expected_display || '');
    setEditOptionsText((step?.options || []).join('\n'));
  };

  const handleSaveEdit = async () => {
    if (!selected || busy) return;
    setBusy(true);
    onError('');
    try {
      const step0 = selected.content_payload?.steps?.[0] || {};
      const opts = editOptionsText.split('\n').map((s) => s.trim()).filter(Boolean);
      const isMC = (step0.step_type || (opts.length >= 2 ? 'multiple_choice' : 'text_input')) === 'multiple_choice';
      const payload = {
        ...selected.content_payload,
        problem_text: editText.trim(),
        difficulty_tier: editTier,
        steps: [
          {
            ...step0,
            instruction: editInstruction.trim() || 'Enter your answer.',
            step_type: isMC ? 'multiple_choice' : 'text_input',
            options: isMC ? opts : [],
            answer_plain: editAnswer.trim(),
          },
        ],
      };
      const res = await api.patch(`/teacher/question-bank/${selected.id}/`, {
        content_payload: payload,
        difficulty_tier: editTier,
      });
      setSelected(res.data);
      setEditing(false);
      onNotice('Bank item updated. Approval is still required before students see it.');
      await onReload();
    } catch (e: any) {
      onError(formatTeacherError(e, 'Could not save bank item edit.'));
    } finally {
      setBusy(false);
    }
  };

  const handleApproveItem = async (item: BankItem) => {
    if (busy) return;
    setBusy(true);
    onError('');
    onNotice('Approving item into shared topic bank…');
    try {
      await api.post(`/teacher/question-bank/${item.id}/approve/`, {});
      setSelected(null);
      onNotice(`Approved ${item.difficulty_tier.toUpperCase()} item into ${item.skill_name} shared bank.`);
      await onReload();
      if (selectedClassId) void loadCoverage(selectedClassId);
    } catch (e: any) {
      onNotice('');
      onError(formatTeacherError(e, 'Could not approve bank item.'));
    } finally {
      setBusy(false);
    }
  };

  const handleRejectItem = async (item: BankItem, regenerate: boolean) => {
    if (busy) return;
    setBusy(true);
    onError('');
    onNotice(regenerate ? 'Discarding item and generating 1 fresh replacement…' : 'Rejecting item…');
    try {
      const res = await api.post(
        `/teacher/question-bank/${item.id}/reject/`,
        { regenerate },
        { timeout: regenerate ? AI_REQUEST_TIMEOUT_MS : 30000 },
      );
      if (regenerate && res.data?.replacement) {
        openItem(res.data.replacement);
        onNotice('Old item rejected and 1 fresh replacement drafted for review.');
      } else {
        setSelected(null);
        onNotice('Item rejected and retained in Rejected history.');
      }
      await onReload();
    } catch (e: any) {
      onNotice('');
      onError(formatTeacherError(e, 'Could not reject bank item.'));
    } finally {
      setBusy(false);
    }
  };

  const handleArchiveItem = async (item: BankItem) => {
    if (busy) return;
    setBusy(true);
    onError('');
    try {
      await api.post(`/teacher/question-bank/${item.id}/archive/`, {});
      setSelected(null);
      onNotice('Item archived from future runs. Past student history remains intact.');
      await onReload();
      if (selectedClassId) void loadCoverage(selectedClassId);
    } catch (e: any) {
      onError(formatTeacherError(e, 'Could not archive bank item.'));
    } finally {
      setBusy(false);
    }
  };

  const handleGenerateBatch = async (params: {
    class_id: string;
    skill_id: string;
    tier: 'mixed' | 'easy' | 'medium' | 'hard';
    count: number;
    focus_context?: string;
  }) => {
    if (busy) return;
    setBusy(true);
    onError('');
    onNotice(`Drafting ${params.count} individual ${params.tier} question bank items…`);
    try {
      const res = await api.post('/teacher/question-bank/generate/', params, { timeout: AI_REQUEST_TIMEOUT_MS });
      setShowGenModal(false);
      setGenFocus('');
      onNotice(`Drafted ${res.data?.count ?? params.count} individual bank items ready for per-item approval.`);
      await onReload();
      if (selectedClassId) void loadCoverage(selectedClassId);
    } catch (e: any) {
      onNotice('');
      onError(formatTeacherError(e, 'Could not generate bank items.'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <ScrollView contentContainerStyle={styles.list}>
      {/* Top Action Strip: Generate Bank Batch + Coverage Inspector */}
      <View style={styles.actionStrip}>
        <Pressable
          accessibilityRole="button"
          disabled={busy}
          onPress={() => setShowGenModal(true)}
          style={[styles.genBtn, busy && { opacity: 0.6 }]}
        >
          <MaterialIcons name="auto-awesome" size={16} color="#FFF" />
          <Text style={styles.genBtnText}>+ Generate Bank Items</Text>
        </Pressable>
        <Pressable
          accessibilityRole="button"
          onPress={() => setShowCoverage((v) => !v)}
          style={styles.covToggleBtn}
        >
          <MaterialIcons name="bar-chart" size={16} color={teacherColors.primary} />
          <Text style={styles.covToggleText}>{showCoverage ? 'Hide Coverage' : 'Bank Coverage'}</Text>
        </Pressable>
      </View>

      {/* Optional Bank Coverage Inspector */}
      {showCoverage && (
        <View style={styles.coverageCard}>
          <Text style={styles.sectionEyebrow}>SHARED BANK COVERAGE BY TOPIC</Text>
          {classes.length > 1 && (
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginVertical: 6 }}>
              <View style={{ flexDirection: 'row', gap: 6 }}>
                {classes.map((c) => {
                  const active = c.id === selectedClassId;
                  return (
                    <Pressable
                      key={c.id}
                      onPress={() => setSelectedClassId(c.id)}
                      style={[styles.chip, active && styles.chipActive]}
                    >
                      <Text style={[styles.chipText, active && styles.chipTextActive]}>
                        G{c.grade_level} · {c.name}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </ScrollView>
          )}
          {coverageLoading ? (
            <ActivityIndicator color={teacherColors.primary} style={{ marginVertical: 10 }} />
          ) : coverageTopics.length === 0 ? (
            <Text style={styles.metaText}>Select a class to inspect topic question bank counts.</Text>
          ) : (
            coverageTopics.map((t) => (
              <View key={t.skill_id} style={styles.coverageRow}>
                <Text style={styles.coverageTopic} numberOfLines={1}>
                  T{t.term_number} · {t.skill_name}
                </Text>
                <View style={styles.tierRow}>
                  <Text style={[styles.tierCountPill, { backgroundColor: '#DCFCE7', color: '#166534' }]}>
                    E: {t.easy.approved}{t.easy.pending ? ` (+${t.easy.pending})` : ''}
                  </Text>
                  <Text style={[styles.tierCountPill, { backgroundColor: '#FEF3C7', color: '#92400E' }]}>
                    M: {t.medium.approved}{t.medium.pending ? ` (+${t.medium.pending})` : ''}
                  </Text>
                  <Text style={[styles.tierCountPill, { backgroundColor: '#FEE2E2', color: '#991B1B' }]}>
                    H: {t.hard.approved}{t.hard.pending ? ` (+${t.hard.pending})` : ''}
                  </Text>
                </View>
              </View>
            ))
          )}
        </View>
      )}

      {/* Deduplicated Bank Shortage Alerts */}
      {statusFilter === 'pending' && shortages.length > 0 && (
        <View style={{ gap: 8, marginBottom: 12 }}>
          <Text style={styles.sectionEyebrow}>DEDUPLICATED BANK SHORTAGES ({shortages.length})</Text>
          {shortages.map((sh) => {
            const tierLabel = sh.difficulty_tier === 'any' ? 'Mixed' : sh.difficulty_tier.toUpperCase();
            return (
              <View key={sh.id} style={styles.shortageCard}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                  <MaterialIcons name="inventory-2" size={18} color="#B45309" />
                  <View style={{ flex: 1 }}>
                    <Text style={styles.shortageTitle}>
                      {sh.skill_name} ({tierLabel}) — {sh.waiting_count} {sh.waiting_count === 1 ? 'student' : 'students'} waiting
                    </Text>
                    <Text style={styles.shortageSub}>
                      {sh.class_name} (Grade {sh.grade_level}) · Bank shortage (not a remedial)
                    </Text>
                  </View>
                </View>
                <Pressable
                  accessibilityRole="button"
                  disabled={busy}
                  onPress={() =>
                    void handleGenerateBatch({
                      class_id: sh.class_id,
                      skill_id: sh.skill_id,
                      tier: sh.difficulty_tier === 'any' ? 'mixed' : sh.difficulty_tier,
                      count: Math.max(5, sh.requested_count || 5),
                    })
                  }
                  style={[styles.refillBtn, busy && { opacity: 0.6 }]}
                >
                  <MaterialIcons name="auto-awesome" size={15} color="#FFF" />
                  <Text style={styles.refillBtnText}>
                    Generate {Math.max(5, sh.requested_count || 5)} {tierLabel} Bank Items
                  </Text>
                </Pressable>
              </View>
            );
          })}
        </View>
      )}

      {/* Per-Item Bank Review List */}
      {items.length === 0 ? (
        <View style={styles.emptyBox}>
          <MaterialIcons name="library-books" size={30} color={teacherColors.primary} />
          <Text style={styles.emptyTitle}>No {statusFilter} bank items</Text>
          <Text style={styles.metaText}>
            Generate a shared batch above — each question is reviewed individually and distributed dynamically across students.
          </Text>
        </View>
      ) : (
        items.map((item) => {
          const ts = TIER_STYLE[item.difficulty_tier] || TIER_STYLE.medium;
          const step0 = item.content_payload?.steps?.[0];
          return (
            <Pressable
              key={item.id}
              accessibilityRole="button"
              onPress={() => openItem(item)}
              style={({ pressed }) => [styles.itemCard, pressed && { opacity: 0.78 }]}
            >
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap', marginBottom: 4 }}>
                <View style={[styles.tierBadge, { backgroundColor: ts.bg }]}>
                  <Text style={[styles.tierBadgeText, { color: ts.fg }]}>{ts.label}</Text>
                </View>
                <Text style={styles.itemSkill} numberOfLines={1}>
                  {item.skill_name}
                </Text>
                {item.class_name ? (
                  <Text style={styles.metaText} numberOfLines={1}>· {item.class_name}</Text>
                ) : null}
              </View>
              <Text style={styles.itemPrompt} numberOfLines={2}>
                {item.content_payload?.problem_text || 'Untitled problem'}
              </Text>
              <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 6 }}>
                <Text style={styles.metaText} numberOfLines={1}>
                  {item.micro_skill_name ? `Skill: ${item.micro_skill_name} · ` : ''}
                  Ans: {step0?.answer_plain || step0?.expected_display || '—'}
                </Text>
                <MaterialIcons name="chevron-right" size={20} color={teacherColors.inkMuted} />
              </View>
            </Pressable>
          );
        })
      )}

      {/* Per-Item Review & Edit Modal */}
      <Modal visible={!!selected} transparent animationType="fade" onRequestClose={() => { if (!busy) setSelected(null); }}>
        <SheetBackdrop style={styles.backdrop}>
          {selected && (
            <View style={styles.modalCard}>
              <View style={styles.modalHeader}>
                <View style={{ flex: 1 }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 4 }}>
                    <View style={[styles.tierBadge, { backgroundColor: TIER_STYLE[selected.difficulty_tier].bg }]}>
                      <Text style={[styles.tierBadgeText, { color: TIER_STYLE[selected.difficulty_tier].fg }]}>
                        {TIER_STYLE[selected.difficulty_tier].label}
                      </Text>
                    </View>
                    <Text style={styles.metaText}>{selected.review_status.toUpperCase()}</Text>
                  </View>
                  <Text style={styles.modalTitle} numberOfLines={2}>{selected.skill_name}</Text>
                </View>
                <Pressable disabled={busy} onPress={() => setSelected(null)} style={{ padding: 4 }}>
                  <MaterialIcons name="close" size={22} color={teacherColors.inkSecondary} />
                </Pressable>
              </View>

              <ScrollView style={{ maxHeight: 420 }} showsVerticalScrollIndicator={false}>
                {editing ? (
                  <View style={{ gap: 10 }}>
                    <Text style={styles.fieldLabel}>Difficulty Tier</Text>
                    <View style={{ flexDirection: 'row', gap: 6 }}>
                      {(['easy', 'medium', 'hard'] as const).map((t) => (
                        <Pressable
                          key={t}
                          onPress={() => setEditTier(t)}
                          style={[styles.chip, editTier === t && styles.chipActive]}
                        >
                          <Text style={[styles.chipText, editTier === t && styles.chipTextActive]}>{t.toUpperCase()}</Text>
                        </Pressable>
                      ))}
                    </View>
                    <Text style={styles.fieldLabel}>Problem Text</Text>
                    <TextInput
                      multiline
                      value={editText}
                      onChangeText={setEditText}
                      style={[styles.input, { minHeight: 84 }]}
                    />
                    <Text style={styles.fieldLabel}>Instruction</Text>
                    <TextInput value={editInstruction} onChangeText={setEditInstruction} style={styles.input} />
                    <Text style={styles.fieldLabel}>Expected Answer</Text>
                    <TextInput value={editAnswer} onChangeText={setEditAnswer} style={styles.input} />
                    <Text style={styles.fieldLabel}>Choices (one per line for Multiple Choice)</Text>
                    <TextInput
                      multiline
                      value={editOptionsText}
                      onChangeText={setEditOptionsText}
                      style={[styles.input, { minHeight: 88 }]}
                    />
                    <View style={{ flexDirection: 'row', gap: 8, marginTop: 4 }}>
                      <Pressable disabled={busy} onPress={() => setEditing(false)} style={styles.secondaryBtn}>
                        <Text style={styles.secondaryBtnText}>Cancel</Text>
                      </Pressable>
                      <Pressable disabled={busy} onPress={() => void handleSaveEdit()} style={[styles.approveBtn, { flex: 1 }]}>
                        {busy ? <ActivityIndicator color="#FFF" size="small" /> : <Text style={styles.approveBtnText}>Save Item</Text>}
                      </Pressable>
                    </View>
                  </View>
                ) : (
                  <View style={{ gap: 10 }}>
                    {selected.micro_skill_name ? (
                      <Text style={styles.metaText}>
                        Micro-skill: {selected.micro_skill_name} ({selected.micro_skill_code})
                      </Text>
                    ) : null}
                    <View style={styles.previewBox}>
                      <Text style={styles.previewText}>{selected.content_payload?.problem_text}</Text>
                    </View>
                    {(selected.content_payload?.steps || []).map((st, idx) => (
                      <View key={idx} style={styles.previewBox}>
                        <Text style={styles.fieldLabel}>{st.instruction || 'Answer'}</Text>
                        {Array.isArray(st.options) && st.options.length > 0 && (
                          <View style={{ gap: 4, marginVertical: 6 }}>
                            {st.options.map((opt, oIdx) => {
                              const ok = opt.trim() === (st.answer_plain || st.expected_display || '').trim();
                              return (
                                <Text
                                  key={oIdx}
                                  style={{
                                    fontSize: 13,
                                    fontWeight: ok ? '800' : '500',
                                    color: ok ? teacherColors.success : teacherColors.ink,
                                  }}
                                >
                                  {ok ? '✓ ' : '• '}{opt}
                                </Text>
                              );
                            })}
                          </View>
                        )}
                        <Text style={{ fontSize: 12.5, fontWeight: '800', color: teacherColors.primary }}>
                          Expected: {st.answer_plain || st.expected_display || '—'}
                        </Text>
                        {Array.isArray(st.hints) && st.hints.length > 0 && (
                          <Text style={[styles.metaText, { marginTop: 6 }]}>
                            Hints: {st.hints.join(' | ')}
                          </Text>
                        )}
                      </View>
                    ))}
                  </View>
                )}
              </ScrollView>

              {!editing && selected.review_status === 'pending' && (
                <View style={styles.modalActions}>
                  <Pressable disabled={busy} onPress={() => setEditing(true)} style={styles.secondaryBtn}>
                    <Text style={styles.secondaryBtnText}>Edit</Text>
                  </Pressable>
                  <Pressable
                    disabled={busy}
                    onPress={() => void handleRejectItem(selected, true)}
                    style={styles.rejectBtn}
                  >
                    <Text style={styles.rejectBtnText}>Reject & Replace</Text>
                  </Pressable>
                  <Pressable
                    disabled={busy}
                    onPress={() => void handleApproveItem(selected)}
                    style={[styles.approveBtn, { flex: 1 }]}
                  >
                    {busy ? <ActivityIndicator color="#FFF" size="small" /> : <Text style={styles.approveBtnText}>Approve Item</Text>}
                  </Pressable>
                </View>
              )}

              {!editing && selected.review_status === 'approved' && (
                <View style={styles.modalActions}>
                  <Pressable disabled={busy} onPress={() => void handleArchiveItem(selected)} style={styles.rejectBtn}>
                    <Text style={styles.rejectBtnText}>Archive Item</Text>
                  </Pressable>
                </View>
              )}
            </View>
          )}
        </SheetBackdrop>
      </Modal>

      {/* Generate Bank Batch Modal */}
      <Modal visible={showGenModal} transparent animationType="fade" onRequestClose={() => { if (!busy) setShowGenModal(false); }}>
        <SheetBackdrop style={styles.backdrop}>
          <View style={styles.modalCard}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Generate Shared Bank Items</Text>
              <Pressable disabled={busy} onPress={() => setShowGenModal(false)} style={{ padding: 4 }}>
                <MaterialIcons name="close" size={22} color={teacherColors.inkSecondary} />
              </Pressable>
            </View>
            <ScrollView style={{ maxHeight: 420 }} contentContainerStyle={{ gap: 10 }}>
              <Text style={styles.fieldLabel}>Class</Text>
              <ScrollView horizontal showsHorizontalScrollIndicator={false}>
                <View style={{ flexDirection: 'row', gap: 6 }}>
                  {classes.map((c) => (
                    <Pressable
                      key={c.id}
                      onPress={() => { setSelectedClassId(c.id); setGenSkillId(''); }}
                      style={[styles.chip, selectedClassId === c.id && styles.chipActive]}
                    >
                      <Text style={[styles.chipText, selectedClassId === c.id && styles.chipTextActive]}>
                        G{c.grade_level} · {c.name}
                      </Text>
                    </Pressable>
                  ))}
                </View>
              </ScrollView>

              <Text style={styles.fieldLabel}>Topic</Text>
              <ScrollView style={{ maxHeight: 130 }} nestedScrollEnabled>
                <View style={{ gap: 6 }}>
                  {coverageTopics.map((t) => (
                    <Pressable
                      key={t.skill_id}
                      onPress={() => setGenSkillId(t.skill_id)}
                      style={[styles.topicPickRow, genSkillId === t.skill_id && styles.topicPickRowActive]}
                    >
                      <Text style={[styles.topicPickText, genSkillId === t.skill_id && { color: teacherColors.primary }]}>
                        T{t.term_number} · {t.skill_name}
                      </Text>
                      <Text style={styles.metaText}>
                        E:{t.easy.approved} M:{t.medium.approved} H:{t.hard.approved}
                      </Text>
                    </Pressable>
                  ))}
                </View>
              </ScrollView>

              <Text style={styles.fieldLabel}>Difficulty Tier</Text>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
                {(['mixed', 'easy', 'medium', 'hard'] as const).map((t) => (
                  <Pressable
                    key={t}
                    onPress={() => setGenTier(t)}
                    style={[styles.chip, genTier === t && styles.chipActive]}
                  >
                    <Text style={[styles.chipText, genTier === t && styles.chipTextActive]}>
                      {t === 'mixed' ? 'Mixed (E/M/H)' : t.toUpperCase()}
                    </Text>
                  </Pressable>
                ))}
              </View>

              <Text style={styles.fieldLabel}>How Many Individual Items</Text>
              <View style={{ flexDirection: 'row', gap: 6 }}>
                {[3, 5, 6, 9].map((n) => (
                  <Pressable
                    key={n}
                    onPress={() => setGenCount(n)}
                    style={[styles.chip, genCount === n && styles.chipActive]}
                  >
                    <Text style={[styles.chipText, genCount === n && styles.chipTextActive]}>{n} items</Text>
                  </Pressable>
                ))}
              </View>

              <Text style={styles.fieldLabel}>Optional Focus</Text>
              <TextInput
                value={genFocus}
                onChangeText={setGenFocus}
                placeholder="e.g. Word problems using real Filipino contexts"
                placeholderTextColor={teacherColors.inkMuted}
                style={styles.input}
              />
            </ScrollView>
            <Pressable
              accessibilityRole="button"
              disabled={busy || !selectedClassId || !genSkillId}
              onPress={() =>
                void handleGenerateBatch({
                  class_id: selectedClassId,
                  skill_id: genSkillId,
                  tier: genTier,
                  count: genCount,
                  focus_context: genFocus.trim(),
                })
              }
              style={[styles.genBtn, { marginTop: 10 }, (busy || !selectedClassId || !genSkillId) && { opacity: 0.5 }]}
            >
              {busy ? (
                <ActivityIndicator color="#FFF" size="small" />
              ) : (
                <Text style={styles.genBtnText}>Generate {genCount} Individual Bank Items</Text>
              )}
            </Pressable>
          </View>
        </SheetBackdrop>
      </Modal>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  list: { paddingHorizontal: 16, paddingBottom: 96, paddingTop: 4 },
  actionStrip: { flexDirection: 'row', gap: 8, marginBottom: 12 },
  genBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: teacherColors.aiViolet,
    borderRadius: 12,
    paddingVertical: 11,
    paddingHorizontal: 12,
  },
  genBtnText: { color: '#FFF', fontSize: 12.5, fontWeight: '800' },
  covToggleBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: teacherColors.primarySoft,
    borderWidth: 1,
    borderColor: teacherColors.primaryBorder,
    borderRadius: 12,
    paddingVertical: 10,
    paddingHorizontal: 12,
  },
  covToggleText: { color: teacherColors.primary, fontSize: 12, fontWeight: '800' },
  sectionEyebrow: { fontSize: 10.5, fontWeight: '900', color: teacherColors.inkMuted, letterSpacing: 0.6 },
  coverageCard: {
    backgroundColor: teacherColors.surface,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: teacherColors.border,
    padding: 12,
    marginBottom: 12,
    gap: 6,
  },
  coverageRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    paddingVertical: 5,
    borderTopWidth: 1,
    borderTopColor: teacherColors.borderSubtle,
  },
  coverageTopic: { flex: 1, fontSize: 12.5, fontWeight: '700', color: teacherColors.ink },
  tierRow: { flexDirection: 'row', gap: 4 },
  tierCountPill: { fontSize: 10.5, fontWeight: '800', paddingHorizontal: 6, paddingVertical: 2, borderRadius: 6, overflow: 'hidden' },
  shortageCard: {
    backgroundColor: '#FFFBEB',
    borderWidth: 1.5,
    borderColor: '#FCD34D',
    borderRadius: 14,
    padding: 12,
    gap: 10,
  },
  shortageTitle: { fontSize: 13.5, fontWeight: '800', color: '#78350F' },
  shortageSub: { fontSize: 12, color: '#92400E', marginTop: 2 },
  refillBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: '#D97706',
    borderRadius: 10,
    paddingVertical: 9,
    paddingHorizontal: 12,
  },
  refillBtnText: { color: '#FFF', fontSize: 12.5, fontWeight: '800' },
  itemCard: {
    backgroundColor: teacherColors.surface,
    borderWidth: 1,
    borderColor: teacherColors.border,
    borderRadius: 14,
    padding: 13,
    marginBottom: 9,
  },
  tierBadge: { paddingHorizontal: 7, paddingVertical: 2, borderRadius: 6 },
  tierBadgeText: { fontSize: 10, fontWeight: '900', letterSpacing: 0.4 },
  itemSkill: { fontSize: 12.5, fontWeight: '800', color: teacherColors.primary, flexShrink: 1 },
  itemPrompt: { fontSize: 14, fontWeight: '700', color: teacherColors.ink, lineHeight: 20 },
  metaText: { fontSize: 11.5, color: teacherColors.inkMuted },
  emptyBox: {
    backgroundColor: teacherColors.surface,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: teacherColors.border,
    padding: 24,
    alignItems: 'center',
    gap: 6,
  },
  emptyTitle: { fontSize: 15, fontWeight: '800', color: teacherColors.ink },
  backdrop: { flex: 1, justifyContent: 'center', backgroundColor: 'rgba(32,18,26,0.52)', padding: 16 },
  modalCard: {
    backgroundColor: teacherColors.surface,
    borderRadius: 20,
    padding: 16,
    borderWidth: 1,
    borderColor: teacherColors.border,
    maxWidth: 520,
    width: '100%',
    alignSelf: 'center',
  },
  modalHeader: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: 10, marginBottom: 10 },
  modalTitle: { fontSize: 17, fontWeight: '800', color: teacherColors.ink },
  previewBox: {
    backgroundColor: teacherColors.canvas,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: teacherColors.border,
    padding: 12,
  },
  previewText: { fontSize: 14, lineHeight: 21, color: teacherColors.ink, fontWeight: '600' },
  fieldLabel: { fontSize: 11.5, fontWeight: '800', color: teacherColors.inkSecondary },
  input: {
    backgroundColor: teacherColors.canvas,
    borderWidth: 1,
    borderColor: teacherColors.border,
    borderRadius: 10,
    paddingHorizontal: 11,
    paddingVertical: 9,
    fontSize: 13.5,
    color: teacherColors.ink,
  },
  chip: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 999,
    backgroundColor: teacherColors.canvas,
    borderWidth: 1,
    borderColor: teacherColors.border,
  },
  chipActive: { backgroundColor: teacherColors.primary, borderColor: teacherColors.primary },
  chipText: { fontSize: 11.5, fontWeight: '700', color: teacherColors.inkSecondary },
  chipTextActive: { color: '#FFF' },
  topicPickRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    padding: 9,
    borderRadius: 10,
    backgroundColor: teacherColors.canvas,
    borderWidth: 1,
    borderColor: teacherColors.border,
  },
  topicPickRowActive: { borderColor: teacherColors.primary, backgroundColor: teacherColors.primarySoft },
  topicPickText: { flex: 1, fontSize: 12.5, fontWeight: '700', color: teacherColors.ink },
  modalActions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 12 },
  approveBtn: {
    backgroundColor: teacherColors.success,
    borderRadius: 10,
    paddingVertical: 10,
    paddingHorizontal: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  approveBtnText: { color: '#FFF', fontSize: 12.5, fontWeight: '800' },
  rejectBtn: {
    backgroundColor: teacherColors.dangerSoft,
    borderWidth: 1,
    borderColor: teacherColors.dangerBorder,
    borderRadius: 10,
    paddingVertical: 10,
    paddingHorizontal: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rejectBtnText: { color: teacherColors.danger, fontSize: 12.5, fontWeight: '800' },
  secondaryBtn: {
    backgroundColor: teacherColors.primarySoft,
    borderWidth: 1,
    borderColor: teacherColors.primaryBorder,
    borderRadius: 10,
    paddingVertical: 10,
    paddingHorizontal: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  secondaryBtnText: { color: teacherColors.primary, fontSize: 12.5, fontWeight: '800' },
});
