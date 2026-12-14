import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import { AI_REQUEST_TIMEOUT_MS, type TeacherApi, type TeacherClassroom } from './teacherApi';
import { formatTeacherError } from './TeacherMarkdownPreview';
import { AppAlert as Alert } from './mobileUI';
import { StudioBadge, teacherCardShadow, teacherColors } from './teacherTheme';

export type TeacherQuizProblemDraft = {
  id?: string;
  text: string;
  explanation: string;
  step_type: 'multiple_choice' | 'text_input';
  options: string[];
  expected_answer: string;
  micro_skill_id?: string | null;
  hints?: string[];
};

export type TeacherQuizRecord = {
  id: string;
  name: string;
  skill_id: string;
  skill_name: string;
  grade_level: number;
  term_number: number;
  quiz_status: 'draft' | 'published' | 'archived';
  passing_score_percent: number;
  version_number: number;
  supersedes_id: string | null;
  source_mode: 'manual' | 'ai';
  has_started_attempts: boolean;
  problem_count: number;
  assigned_class_ids: string[];
  assigned_classes: Array<{
    assignment_id: string;
    class_id: string;
    class_name: string;
    grade_level: number;
    is_active: boolean;
    assigned_at: string | null;
    withdrawn_at: string | null;
  }>;
  problems: TeacherQuizProblemDraft[];
};

export type SkillOption = {
  id: string;
  name: string;
  display_name?: string;
  term_number: number;
  grade_level: number;
};

const emptyProblem = (): TeacherQuizProblemDraft => ({
  text: '',
  explanation: '',
  step_type: 'multiple_choice',
  options: ['', '', '', ''],
  expected_answer: '',
  hints: [],
});

export function TeacherQuizStudioModal({
  visible,
  onClose,
  api,
  classroom,
  allClasses,
  skills,
  initialQuiz,
  initialMode = 'manual',
  onSaved,
}: {
  visible: boolean;
  onClose: () => void;
  api: TeacherApi;
  classroom: TeacherClassroom;
  allClasses: TeacherClassroom[];
  skills: SkillOption[];
  initialQuiz?: TeacherQuizRecord | null;
  initialMode?: 'manual' | 'ai';
  onSaved: () => void;
}) {
  const sameGradeClasses = useMemo(
    () => allClasses.filter((c) => c.grade_level === classroom.grade_level),
    [allClasses, classroom.grade_level],
  );

  const [step, setStep] = useState<'ai_prompt' | 'editor' | 'publish'>('editor');
  const [quizId, setQuizId] = useState<string | null>(null);
  const [hasStartedAttempts, setHasStartedAttempts] = useState(false);
  const [versionNumber, setVersionNumber] = useState(1);
  const [quizStatus, setQuizStatus] = useState<'draft' | 'published' | 'archived'>('draft');
  const [skillId, setSkillId] = useState<string>(skills[0]?.id || '');
  const [name, setName] = useState('');
  const [passingScore, setPassingScore] = useState('70');
  const [problems, setProblems] = useState<TeacherQuizProblemDraft[]>([emptyProblem()]);

  // AI prompt fields
  const [aiCount, setAiCount] = useState('5');
  const [aiDifficulty, setAiDifficulty] = useState<'easy' | 'average' | 'challenging'>('average');
  const [aiFocus, setAiFocus] = useState('');

  // Publish picker state
  const [publishScope, setPublishScope] = useState<'selected' | 'all_relevant'>('selected');
  const [selectedClassIds, setSelectedClassIds] = useState<string[]>([classroom.id]);

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const wasVisibleRef = useRef(false);
  const loadedQuizIdRef = useRef<string | null>(null);
  const lastSavedSnapshotRef = useRef<string | null>(null);

  const normalizeProblemsForPayload = (
    targetSkillId: string,
    targetName: string,
    targetPassing: string,
    targetProblems: TeacherQuizProblemDraft[],
  ) => ({
    skill_id: targetSkillId,
    name: targetName.trim(),
    passing_score_percent: Math.max(1, Math.min(100, Number(targetPassing) || 70)),
    problems: targetProblems.map((p) => ({
      text: p.text.trim(),
      explanation: p.explanation.trim(),
      step_type: p.step_type,
      options: p.step_type === 'multiple_choice' ? p.options.map((o) => o.trim()).filter(Boolean) : [],
      expected_answer: p.expected_answer.trim(),
      ...(p.micro_skill_id ? { micro_skill_id: p.micro_skill_id } : {}),
      ...(p.hints?.length ? { hints: p.hints } : {}),
    })),
  });

  useEffect(() => {
    if (!visible) {
      wasVisibleRef.current = false;
      loadedQuizIdRef.current = null;
      lastSavedSnapshotRef.current = null;
      return;
    }
    const targetQuizId = initialQuiz?.id ?? null;
    const justOpened = !wasVisibleRef.current;
    const switchedQuiz = targetQuizId !== loadedQuizIdRef.current;
    if (!justOpened && !switchedQuiz) return;

    wasVisibleRef.current = true;
    loadedQuizIdRef.current = targetQuizId;
    setError('');
    if (initialQuiz) {
      const nextPassing = String(initialQuiz.passing_score_percent ?? 70);
      const nextProblems: TeacherQuizProblemDraft[] = initialQuiz.problems?.length
        ? initialQuiz.problems.map((p) => ({
            text: p.text || '',
            explanation: p.explanation || '',
            step_type: p.step_type === 'text_input' ? 'text_input' : 'multiple_choice',
            options: p.options?.length ? [...p.options] : ['', '', '', ''],
            expected_answer: p.expected_answer || '',
            micro_skill_id: p.micro_skill_id ?? null,
            hints: p.hints || [],
          }))
        : [emptyProblem()];
      setQuizId(initialQuiz.id);
      setHasStartedAttempts(initialQuiz.has_started_attempts);
      setVersionNumber(initialQuiz.version_number);
      setQuizStatus(initialQuiz.quiz_status);
      setSkillId(initialQuiz.skill_id);
      setName(initialQuiz.name);
      setPassingScore(nextPassing);
      setProblems(nextProblems);
      lastSavedSnapshotRef.current = JSON.stringify(
        normalizeProblemsForPayload(initialQuiz.skill_id, initialQuiz.name, nextPassing, nextProblems),
      );
      setSelectedClassIds(
        initialQuiz.assigned_class_ids?.length ? initialQuiz.assigned_class_ids : [classroom.id],
      );
      setPublishScope('selected');
      setStep('editor');
    } else {
      setQuizId(null);
      setHasStartedAttempts(false);
      setVersionNumber(1);
      setQuizStatus('draft');
      setSkillId(skills[0]?.id || '');
      setName('');
      setPassingScore('70');
      setProblems([emptyProblem()]);
      lastSavedSnapshotRef.current = null;
      setSelectedClassIds([classroom.id]);
      setPublishScope('selected');
      setAiCount('5');
      setAiDifficulty('average');
      setAiFocus('');
      setStep(initialMode === 'ai' ? 'ai_prompt' : 'editor');
    }
  }, [visible, initialQuiz, initialMode, classroom.id, skills]);

  useEffect(() => {
    if (visible && !skillId && skills.length > 0) {
      setSkillId(skills[0].id);
    }
  }, [visible, skillId, skills]);

  const handleGenerateAiDraft = async () => {
    if (!skillId) {
      setError('Select a topic first.');
      return;
    }
    setBusy(true);
    setError('');
    try {
      const { data } = await api.post(
        '/teacher/quizzes/generate-draft/',
        {
          skill_id: skillId,
          name: name.trim() || undefined,
          question_count: Math.max(1, Math.min(20, Number(aiCount) || 5)),
          difficulty: aiDifficulty,
          question_format: 'multiple_choice',
          passing_score_percent: Math.max(1, Math.min(100, Number(passingScore) || 70)),
          focus_context: aiFocus.trim(),
        },
        { timeout: AI_REQUEST_TIMEOUT_MS },
      );
      const q = data as TeacherQuizRecord;
      const nextPassing = String(q.passing_score_percent ?? 70);
      const nextProblems: TeacherQuizProblemDraft[] = (q.problems || []).map((p) => ({
        text: p.text || '',
        explanation: p.explanation || '',
        step_type: p.step_type === 'text_input' ? 'text_input' : 'multiple_choice',
        options: p.options?.length ? [...p.options] : ['', '', '', ''],
        expected_answer: p.expected_answer || '',
        micro_skill_id: p.micro_skill_id ?? null,
        hints: p.hints || [],
      }));
      setQuizId(q.id);
      loadedQuizIdRef.current = q.id;
      setName(q.name);
      setPassingScore(nextPassing);
      setVersionNumber(q.version_number);
      setQuizStatus(q.quiz_status);
      setHasStartedAttempts(q.has_started_attempts);
      setProblems(nextProblems);
      lastSavedSnapshotRef.current = JSON.stringify(
        normalizeProblemsForPayload(q.skill_id || skillId, q.name, nextPassing, nextProblems),
      );
      setStep('editor');
      onSaved();
    } catch (e: any) {
      setError(formatTeacherError(e, 'Could not generate AI draft. Try again or create manually.'));
    } finally {
      setBusy(false);
    }
  };

  const buildPayload = () => normalizeProblemsForPayload(skillId, name, passingScore, problems);

  const validateForPublish = (): string => {
    if (!skillId) return 'Select a topic before publishing.';
    if (!name.trim()) return 'Enter a quiz title before publishing.';
    if (!problems.length) return 'Add at least one question before publishing.';
    for (let idx = 0; idx < problems.length; idx += 1) {
      const p = problems[idx];
      if (!p.text.trim()) return `Question ${idx + 1} needs a prompt.`;
      if (!p.expected_answer.trim()) return `Question ${idx + 1} needs a correct answer.`;
      if (p.step_type === 'multiple_choice') {
        const cleanOpts = p.options.map((o) => o.trim()).filter(Boolean);
        if (cleanOpts.length < 2) return `Question ${idx + 1} needs at least 2 answer choices.`;
        if (!cleanOpts.includes(p.expected_answer.trim())) {
          return `Question ${idx + 1}: tap a choice radio button to mark the correct answer.`;
        }
      }
    }
    return '';
  };

  const QUIZ_WRITE_TIMEOUT_MS = 60000;

  const persistDraft = async (
    createRevision = false,
    options?: { skipNotify?: boolean },
  ): Promise<TeacherQuizRecord | null> => {
    const payload = buildPayload();
    const snapshot = JSON.stringify(payload);
    let res;
    if (!quizId) {
      res = await api.post('/teacher/quizzes/', payload, { timeout: QUIZ_WRITE_TIMEOUT_MS });
    } else if (createRevision) {
      res = await api.post(`/teacher/quizzes/${quizId}/revise/`, payload, { timeout: QUIZ_WRITE_TIMEOUT_MS });
    } else {
      res = await api.patch(`/teacher/quizzes/${quizId}/`, payload, { timeout: QUIZ_WRITE_TIMEOUT_MS });
    }
    const saved = res.data as TeacherQuizRecord;
    setQuizId(saved.id);
    loadedQuizIdRef.current = saved.id;
    lastSavedSnapshotRef.current = snapshot;
    setVersionNumber(saved.version_number);
    setQuizStatus(saved.quiz_status);
    setHasStartedAttempts(saved.has_started_attempts);
    if (!options?.skipNotify) {
      onSaved();
    }
    return saved;
  };

  const handleSaveDraft = async (createRevision = false): Promise<TeacherQuizRecord | null> => {
    if (!skillId) {
      setError('Select a topic.');
      return null;
    }
    if (!name.trim()) {
      setError('Enter a quiz title.');
      return null;
    }
    setBusy(true);
    setError('');
    try {
      return await persistDraft(createRevision);
    } catch (e: any) {
      setError(formatTeacherError(e, 'Could not save quiz draft.'));
      return null;
    } finally {
      setBusy(false);
    }
  };

  const handleOpenPublishStep = () => {
    const validationErr = validateForPublish();
    if (validationErr) {
      setError(validationErr);
      return;
    }
    setError('');
    setStep('publish');
  };

  const handlePublish = async () => {
    if (busy) return;
    const validationErr = validateForPublish();
    if (validationErr) {
      setError(validationErr);
      setStep('editor');
      return;
    }
    setBusy(true);
    setError('');
    try {
      let targetId = quizId;
      const currentSnapshot = JSON.stringify(buildPayload());
      const hasUnsavedChanges = !targetId || currentSnapshot !== lastSavedSnapshotRef.current;
      if (hasUnsavedChanges && (!targetId || quizStatus === 'draft' || !hasStartedAttempts)) {
        const saved = await persistDraft(false, { skipNotify: true });
        if (!saved) return;
        targetId = saved.id;
      }
      const body =
        publishScope === 'all_relevant'
          ? { scope: 'all_relevant' }
          : { scope: 'selected', class_ids: selectedClassIds };
      await api.post(`/teacher/quizzes/${targetId}/publish/`, body, { timeout: QUIZ_WRITE_TIMEOUT_MS });
      onSaved();
      onClose();
    } catch (e: any) {
      setError(formatTeacherError(e, 'Could not publish quiz.'));
    } finally {
      setBusy(false);
    }
  };

  const updateProblem = (idx: number, patch: Partial<TeacherQuizProblemDraft>) => {
    setProblems((prev) => prev.map((p, i) => (i === idx ? { ...p, ...patch } : p)));
  };

  const toggleClass = (cid: string) => {
    setSelectedClassIds((prev) =>
      prev.includes(cid) ? prev.filter((id) => id !== cid) : [...prev, cid],
    );
  };

  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={onClose}>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        style={styles.backdrop}
      >
        <View style={styles.sheet}>
          <View style={styles.header}>
            <View style={{ flex: 1 }}>
              <Text style={styles.title}>
                {step === 'ai_prompt'
                  ? 'Generate Quiz Draft with AI'
                  : step === 'publish'
                    ? 'Publish Quiz to Classes'
                    : quizId
                      ? `Edit Teacher Quiz (v${versionNumber})`
                      : 'Create Teacher Quiz'}
              </Text>
              <Text style={styles.subtitle}>
                {step === 'publish'
                  ? `Choose which Grade ${classroom.grade_level} classes receive this quiz.`
                  : 'Drafts stay hidden from students until you publish them.'}
              </Text>
            </View>
            <Pressable onPress={onClose} style={styles.closeBtn} accessibilityRole="button">
              <MaterialIcons name="close" size={22} color={teacherColors.ink} />
            </Pressable>
          </View>

          {!!error && (
            <View style={styles.errorBox}>
              <Text style={styles.errorText}>{error}</Text>
            </View>
          )}

          {step === 'ai_prompt' && (
            <ScrollView contentContainerStyle={styles.body}>
              <Text style={styles.label}>Topic</Text>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipRow}>
                {skills.map((sk) => (
                  <Pressable
                    key={sk.id}
                    onPress={() => setSkillId(sk.id)}
                    style={[styles.chip, skillId === sk.id && styles.chipActive]}
                  >
                    <Text style={[styles.chipText, skillId === sk.id && styles.chipTextActive]}>
                      T{sk.term_number}: {sk.display_name || sk.name}
                    </Text>
                  </Pressable>
                ))}
              </ScrollView>

              <Text style={styles.label}>Quiz Title (optional)</Text>
              <TextInput
                value={name}
                onChangeText={setName}
                placeholder="e.g. Quiz 1: Polygons"
                style={styles.input}
              />

              <View style={styles.row2}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.label}>Questions (1–20)</Text>
                  <TextInput
                    value={aiCount}
                    onChangeText={setAiCount}
                    keyboardType="number-pad"
                    style={styles.input}
                  />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.label}>Passing Score (%)</Text>
                  <TextInput
                    value={passingScore}
                    onChangeText={setPassingScore}
                    keyboardType="number-pad"
                    style={styles.input}
                  />
                </View>
              </View>

              <Text style={styles.label}>Difficulty</Text>
              <View style={styles.chipRow}>
                {(['easy', 'average', 'challenging'] as const).map((d) => (
                  <Pressable
                    key={d}
                    onPress={() => setAiDifficulty(d)}
                    style={[styles.chip, aiDifficulty === d && styles.chipActive]}
                  >
                    <Text style={[styles.chipText, aiDifficulty === d && styles.chipTextActive]}>
                      {d[0].toUpperCase() + d.slice(1)}
                    </Text>
                  </Pressable>
                ))}
              </View>

              <Text style={styles.label}>Focus Instructions (optional)</Text>
              <TextInput
                value={aiFocus}
                onChangeText={setAiFocus}
                placeholder="e.g. Emphasize interior angle sums and word problems"
                multiline
                style={[styles.input, { minHeight: 72 }]}
              />

              <View style={styles.footerRow}>
                <Pressable style={styles.secondaryBtn} onPress={() => setStep('editor')}>
                  <Text style={styles.secondaryBtnText}>Switch to Manual</Text>
                </Pressable>
                <Pressable
                  disabled={busy}
                  style={[styles.primaryBtn, busy && { opacity: 0.6 }]}
                  onPress={() => void handleGenerateAiDraft()}
                >
                  {busy ? (
                    <ActivityIndicator color="#FFF" size="small" />
                  ) : (
                    <Text style={styles.primaryBtnText}>Generate Draft</Text>
                  )}
                </Pressable>
              </View>
            </ScrollView>
          )}

          {step === 'editor' && (
            <ScrollView contentContainerStyle={styles.body}>
              {hasStartedAttempts && quizStatus !== 'draft' && (
                <View style={styles.warnBox}>
                  <MaterialIcons name="history" size={18} color="#92400E" />
                  <View style={{ flex: 1 }}>
                    <Text style={styles.warnTitle}>Students have already started this quiz</Text>
                    <Text style={styles.warnSub}>
                      Save your edits as a revised version (v{versionNumber + 1}) so existing attempts and scores stay intact.
                    </Text>
                  </View>
                </View>
              )}

              <Text style={styles.label}>Topic</Text>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipRow}>
                {skills.map((sk) => (
                  <Pressable
                    key={sk.id}
                    disabled={Boolean(quizId)}
                    onPress={() => setSkillId(sk.id)}
                    style={[styles.chip, skillId === sk.id && styles.chipActive, quizId && { opacity: 0.7 }]}
                  >
                    <Text style={[styles.chipText, skillId === sk.id && styles.chipTextActive]}>
                      T{sk.term_number}: {sk.display_name || sk.name}
                    </Text>
                  </Pressable>
                ))}
              </ScrollView>

              <View style={styles.row2}>
                <View style={{ flex: 2 }}>
                  <Text style={styles.label}>Quiz Title</Text>
                  <TextInput
                    value={name}
                    onChangeText={setName}
                    placeholder="e.g. Quiz 1: Angles & Polygons"
                    style={styles.input}
                  />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.label}>Pass %</Text>
                  <TextInput
                    value={passingScore}
                    onChangeText={setPassingScore}
                    keyboardType="number-pad"
                    style={styles.input}
                  />
                </View>
              </View>

              <Text style={[styles.label, { marginTop: 8 }]}>Questions ({problems.length})</Text>
              {problems.map((prob, idx) => (
                <View key={idx} style={styles.problemCard}>
                  <View style={styles.problemHeader}>
                    <Text style={styles.problemIndex}>Question {idx + 1}</Text>
                    <View style={{ flexDirection: 'row', gap: 6 }}>
                      {(['multiple_choice', 'text_input'] as const).map((st) => (
                        <Pressable
                          key={st}
                          onPress={() => updateProblem(idx, { step_type: st })}
                          style={[styles.miniChip, prob.step_type === st && styles.miniChipActive]}
                        >
                          <Text style={[styles.miniChipText, prob.step_type === st && styles.miniChipTextActive]}>
                            {st === 'multiple_choice' ? 'MC' : 'Text'}
                          </Text>
                        </Pressable>
                      ))}
                      {problems.length > 1 && (
                        <Pressable
                          onPress={() => setProblems((prev) => prev.filter((_, i) => i !== idx))}
                          style={styles.removeBtn}
                        >
                          <MaterialIcons name="delete-outline" size={16} color={teacherColors.danger} />
                        </Pressable>
                      )}
                    </View>
                  </View>

                  <TextInput
                    value={prob.text}
                    onChangeText={(t: string) => updateProblem(idx, { text: t })}
                    placeholder="Question prompt..."
                    multiline
                    style={styles.input}
                  />

                  {prob.step_type === 'multiple_choice' ? (
                    <View style={{ gap: 6 }}>
                      <Text style={styles.smallLabel}>Choices (tap radio to mark correct answer)</Text>
                      {prob.options.map((opt, oIdx) => {
                        const isCorrect = Boolean(opt.trim()) && prob.expected_answer.trim() === opt.trim();
                        return (
                          <View key={oIdx} style={styles.optionRow}>
                            <Pressable
                              onPress={() => opt.trim() && updateProblem(idx, { expected_answer: opt.trim() })}
                              style={[styles.radio, isCorrect && styles.radioSelected]}
                            >
                              {isCorrect && <MaterialIcons name="check" size={14} color="#FFF" />}
                            </Pressable>
                            <TextInput
                              value={opt}
                              onChangeText={(val: string) => {
                                const nextOpts = prob.options.map((o, j) => (j === oIdx ? val : o));
                                const patch: Partial<TeacherQuizProblemDraft> = { options: nextOpts };
                                if (isCorrect) patch.expected_answer = val.trim();
                                updateProblem(idx, patch);
                              }}
                              placeholder={`Choice ${oIdx + 1}`}
                              style={[styles.input, { flex: 1, marginBottom: 0 }]}
                            />
                          </View>
                        );
                      })}
                    </View>
                  ) : (
                    <View>
                      <Text style={styles.smallLabel}>Correct Answer</Text>
                      <TextInput
                        value={prob.expected_answer}
                        onChangeText={(val: string) => updateProblem(idx, { expected_answer: val })}
                        placeholder="Exact expected answer"
                        style={styles.input}
                      />
                    </View>
                  )}

                  <Text style={styles.smallLabel}>Explanation (shown on review)</Text>
                  <TextInput
                    value={prob.explanation}
                    onChangeText={(val: string) => updateProblem(idx, { explanation: val })}
                    placeholder="Optional step-by-step explanation..."
                    multiline
                    style={styles.input}
                  />
                </View>
              ))}

              <Pressable
                style={styles.addBtn}
                onPress={() => setProblems((prev) => [...prev, emptyProblem()])}
              >
                <MaterialIcons name="add" size={18} color={teacherColors.primary} />
                <Text style={styles.addBtnText}>Add Question</Text>
              </Pressable>

              <View style={styles.footerRow}>
                {hasStartedAttempts && quizStatus !== 'draft' ? (
                  <Pressable
                    disabled={busy}
                    style={[styles.primaryBtn, { flex: 1 }, busy && { opacity: 0.6 }]}
                    onPress={async () => {
                      const rev = await handleSaveDraft(true);
                      if (rev) {
                        Alert.alert('Revision Created', `Draft v${rev.version_number} created. You can now edit and publish it.`);
                      }
                    }}
                  >
                    <Text style={styles.primaryBtnText}>Create Revised Version (v{versionNumber + 1})</Text>
                  </Pressable>
                ) : (
                  <>
                    <Pressable
                      disabled={busy}
                      style={[styles.secondaryBtn, busy && { opacity: 0.6 }]}
                      onPress={async () => {
                        const saved = await handleSaveDraft(false);
                        if (saved) onClose();
                      }}
                    >
                      <Text style={styles.secondaryBtnText}>Save Draft</Text>
                    </Pressable>
                    <Pressable
                      disabled={busy}
                      style={[styles.primaryBtn, busy && { opacity: 0.6 }]}
                      onPress={handleOpenPublishStep}
                    >
                      <Text style={styles.primaryBtnText}>Publish Quiz…</Text>
                    </Pressable>
                  </>
                )}
              </View>
            </ScrollView>
          )}

          {step === 'publish' && (
            <ScrollView contentContainerStyle={styles.body}>
              <Text style={styles.label}>Target Classes (Grade {classroom.grade_level})</Text>
              <Pressable
                onPress={() =>
                  setPublishScope((s) => (s === 'all_relevant' ? 'selected' : 'all_relevant'))
                }
                style={[styles.classRow, publishScope === 'all_relevant' && styles.classRowActive]}
              >
                <MaterialIcons
                  name={publishScope === 'all_relevant' ? 'check-box' : 'check-box-outline-blank'}
                  size={20}
                  color={teacherColors.primary}
                />
                <View style={{ flex: 1 }}>
                  <Text style={styles.classTitle}>All relevant Grade {classroom.grade_level} classes</Text>
                  <Text style={styles.classSub}>
                    Publishes to all {sameGradeClasses.length} of your Grade {classroom.grade_level} classes immediately (no deadlines).
                  </Text>
                </View>
              </Pressable>

              {publishScope === 'selected' &&
                sameGradeClasses.map((cls) => {
                  const checked = selectedClassIds.includes(cls.id);
                  return (
                    <Pressable
                      key={cls.id}
                      onPress={() => toggleClass(cls.id)}
                      style={[styles.classRow, checked && styles.classRowActive]}
                    >
                      <MaterialIcons
                        name={checked ? 'check-box' : 'check-box-outline-blank'}
                        size={20}
                        color={teacherColors.primary}
                      />
                      <View style={{ flex: 1 }}>
                        <Text style={styles.classTitle}>{cls.name}</Text>
                        <Text style={styles.classSub}>
                          Grade {cls.grade_level} · {cls.student_count} students
                        </Text>
                      </View>
                    </Pressable>
                  );
                })}

              <View style={styles.footerRow}>
                <Pressable style={styles.secondaryBtn} onPress={() => setStep('editor')}>
                  <Text style={styles.secondaryBtnText}>Back to Editor</Text>
                </Pressable>
                <Pressable
                  disabled={busy || (publishScope === 'selected' && selectedClassIds.length === 0)}
                  style={[styles.primaryBtn, busy && { opacity: 0.6 }]}
                  onPress={() => void handlePublish()}
                >
                  {busy ? (
                    <ActivityIndicator color="#FFF" size="small" />
                  ) : (
                    <Text style={styles.primaryBtnText}>Confirm Publish</Text>
                  )}
                </Pressable>
              </View>
            </ScrollView>
          )}
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

export function TeacherQuizManagerPanel({
  api,
  classroom,
  skills,
  refreshNonce = 0,
  onPreviewQuiz,
}: {
  api: TeacherApi;
  classroom: TeacherClassroom;
  skills: SkillOption[];
  refreshNonce?: number;
  onPreviewQuiz?: (questId: string, name: string) => void;
}) {
  const [quizzes, setQuizzes] = useState<TeacherQuizRecord[]>([]);
  const [allClasses, setAllClasses] = useState<TeacherClassroom[]>([classroom]);
  const [skipMap, setSkipMap] = useState<Record<string, boolean>>({});
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'published' | 'draft'>('all');
  const [termFilter, setTermFilter] = useState<'all' | 1 | 2 | 3>('all');
  const [search, setSearch] = useState('');
  const [showAllEmptySkills, setShowAllEmptySkills] = useState(false);
  const [modalVisible, setModalVisible] = useState(false);
  const [modalMode, setModalMode] = useState<'manual' | 'ai'>('manual');
  const [editingQuiz, setEditingQuiz] = useState<TeacherQuizRecord | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const loadAll = useCallback(async () => {
    setLoading(true);
    setLoadError('');
    try {
      const [quizRes, classesRes, monitorRes] = await Promise.all([
        api.get('/teacher/quizzes/', { params: { grade_level: classroom.grade_level } }),
        api.get('/classes/'),
        api.get(`/classes/${classroom.id}/topic-monitoring/`),
      ]);
      setQuizzes(Array.isArray(quizRes.data) ? quizRes.data : []);
      const clsList = Array.isArray(classesRes.data)
        ? classesRes.data
        : classesRes.data?.results || [classroom];
      setAllClasses(clsList);
      const nextSkip: Record<string, boolean> = {};
      for (const t of monitorRes.data?.topics || []) {
        nextSkip[t.id] = Boolean(t.skip_in_progression);
      }
      setSkipMap(nextSkip);
    } catch (e: any) {
      setLoadError(formatTeacherError(e, 'Could not load teacher quizzes. Please check the server connection and retry.'));
    } finally {
      setLoading(false);
    }
  }, [api, classroom]);

  useEffect(() => {
    void loadAll();
  }, [loadAll, refreshNonce]);

  const handleWithdraw = async (quiz: TeacherQuizRecord) => {
    setBusyId(quiz.id);
    try {
      await api.post(
        `/teacher/quizzes/${quiz.id}/withdraw/`,
        { class_ids: [classroom.id] },
        { timeout: 60000 },
      );
      await loadAll();
    } catch (e: any) {
      Alert.alert('Withdraw Failed', formatTeacherError(e, 'Could not withdraw quiz from this class.'));
    } finally {
      setBusyId(null);
    }
  };

  const handleDeleteDraft = (quiz: TeacherQuizRecord) => {
    Alert.alert(
      'Delete draft quiz?',
      `"${quiz.name}" will be permanently deleted. This cannot be undone.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete Draft',
          style: 'destructive',
          onPress: async () => {
            setBusyId(quiz.id);
            try {
              await api.delete(`/teacher/quizzes/${quiz.id}/`, { timeout: 60000 });
              await loadAll();
            } catch (e: any) {
              Alert.alert('Delete Failed', formatTeacherError(e, 'Could not delete draft quiz.'));
            } finally {
              setBusyId(null);
            }
          },
        },
      ],
    );
  };

  const handleToggleSkip = async (skillId: string, nextVal: boolean) => {
    setBusyId(skillId);
    try {
      await api.patch(`/classes/${classroom.id}/topics/${skillId}/progression/`, {
        skip_in_progression: nextVal,
      });
      setSkipMap((prev) => ({ ...prev, [skillId]: nextVal }));
    } catch (e: any) {
      Alert.alert('Update Failed', formatTeacherError(e, 'Could not update empty-topic skip setting.'));
    } finally {
      setBusyId(null);
    }
  };

  const publishedCount = useMemo(
    () => quizzes.filter((q) => q.quiz_status === 'published').length,
    [quizzes],
  );
  const draftCount = useMemo(
    () => quizzes.filter((q) => q.quiz_status === 'draft').length,
    [quizzes],
  );

  const filteredQuizzes = useMemo(() => {
    const query = search.trim().toLowerCase();
    return quizzes
      .filter((q) => {
        if (statusFilter === 'published' && q.quiz_status !== 'published') return false;
        if (statusFilter === 'draft' && q.quiz_status !== 'draft') return false;
        if (termFilter !== 'all' && Number(q.term_number || 1) !== termFilter) return false;
        if (!query) return true;
        return `${q.name} ${q.skill_name} term ${q.term_number || 1} ${q.source_mode}`
          .toLowerCase()
          .includes(query);
      })
      .sort((a, b) =>
        (a.term_number || 1) - (b.term_number || 1) ||
        (a.quiz_status === b.quiz_status ? 0 : a.quiz_status === 'published' ? -1 : 1) ||
        (a.name || '').localeCompare(b.name || ''),
      );
  }, [quizzes, statusFilter, termFilter, search]);

  const assignedCountBySkill = useMemo(() => {
    const map: Record<string, number> = {};
    for (const q of quizzes) {
      if (q.quiz_status === 'published' && q.assigned_class_ids.includes(classroom.id)) {
        map[q.skill_id] = (map[q.skill_id] || 0) + 1;
      }
    }
    return map;
  }, [quizzes, classroom.id]);

  const emptySkills = useMemo(
    () => skills.filter((sk) => (assignedCountBySkill[sk.id] || 0) === 0),
    [skills, assignedCountBySkill],
  );

  return (
    <View style={styles.panelCard}>
      <View style={styles.panelHeader}>
        <View style={{ flex: 1 }}>
          <StudioBadge label="TEACHER QUIZZES · COMPLETION PROGRESSION" tone="primary" icon="quiz" />
          <Text style={styles.panelTitle}>Teacher Quizzes</Text>
          <Text style={styles.panelSub}>
            Published quizzes count toward topic progress, update BKT mastery, and trigger 5-item remedials on fail.
          </Text>
        </View>
      </View>

      <View style={styles.actionRow}>
        <Pressable
          style={styles.primaryBtn}
          onPress={() => {
            setEditingQuiz(null);
            setModalMode('manual');
            setModalVisible(true);
          }}
        >
          <Text style={styles.primaryBtnText}>+ Create Quiz Manually</Text>
        </Pressable>
        <Pressable
          style={styles.aiBtn}
          onPress={() => {
            setEditingQuiz(null);
            setModalMode('ai');
            setModalVisible(true);
          }}
        >
          <MaterialIcons name="auto-awesome" size={16} color={teacherColors.aiViolet} />
          <Text style={styles.aiBtnText}>+ Generate Quiz with AI</Text>
        </Pressable>
      </View>

      {quizzes.length > 0 && (
        <View style={{ gap: 8 }}>
          <View style={styles.chipRow}>
            {([
              { id: 'all', label: `All (${quizzes.length})` },
              { id: 'published', label: `Published (${publishedCount})` },
              { id: 'draft', label: `Drafts (${draftCount})` },
            ] as const).map((st) => {
              const active = statusFilter === st.id;
              return (
                <Pressable
                  key={st.id}
                  onPress={() => setStatusFilter(st.id)}
                  style={[styles.chip, active && styles.chipActive]}
                >
                  <Text style={[styles.chipText, active && styles.chipTextActive]}>{st.label}</Text>
                </Pressable>
              );
            })}
          </View>

          <View style={styles.chipRow}>
            {([
              { id: 'all', label: 'All Terms' },
              { id: 1, label: 'Term 1' },
              { id: 2, label: 'Term 2' },
              { id: 3, label: 'Term 3' },
            ] as const).map((t) => {
              const active = termFilter === t.id;
              return (
                <Pressable
                  key={String(t.id)}
                  onPress={() => setTermFilter(t.id)}
                  style={[styles.miniChip, active && styles.miniChipActive]}
                >
                  <Text style={[styles.miniChipText, active && styles.miniChipTextActive]}>{t.label}</Text>
                </Pressable>
              );
            })}
          </View>

          <View style={styles.searchRow}>
            <MaterialIcons name="search" size={17} color={teacherColors.inkSubtle} />
            <TextInput
              value={search}
              onChangeText={setSearch}
              placeholder="Search created quizzes by title or topic…"
              placeholderTextColor={teacherColors.inkSubtle}
              style={styles.searchInput}
            />
            {search.length > 0 && (
              <Pressable accessibilityLabel="Clear quiz search" onPress={() => setSearch('')}>
                <MaterialIcons name="close" size={17} color={teacherColors.inkMuted} />
              </Pressable>
            )}
          </View>
        </View>
      )}

      {!!loadError && (
        <View style={[styles.errorBox, { margin: 0, flexDirection: 'row', alignItems: 'center', gap: 8 }]}>
          <MaterialIcons name="error-outline" size={18} color="#B91C1C" />
          <Text style={[styles.errorText, { flex: 1 }]}>{loadError}</Text>
          <Pressable onPress={() => void loadAll()} style={styles.secondaryBtn} accessibilityRole="button">
            <Text style={styles.secondaryBtnText}>Retry</Text>
          </Pressable>
        </View>
      )}

      {loading ? (
        <ActivityIndicator color={teacherColors.primary} style={{ marginVertical: 14 }} />
      ) : quizzes.length === 0 ? (
        <Text style={styles.emptyNote}>
          No quizzes created yet for Grade {classroom.grade_level}. Create one manually or generate one with AI above.
        </Text>
      ) : filteredQuizzes.length === 0 ? (
        <Text style={styles.emptyNote}>
          No matching quizzes. Try clearing your search or switching Status / Term filters.
        </Text>
      ) : (
        <View style={{ gap: 10 }}>
          {filteredQuizzes.map((q) => {
            const assignedHere = q.assigned_class_ids.includes(classroom.id);
            return (
              <View key={q.id} style={styles.quizRow}>
                <View style={{ flex: 1, minWidth: 180 }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                    <Text style={styles.quizName}>{q.name}</Text>
                    <StudioBadge
                      label={
                        q.quiz_status === 'draft'
                          ? `Draft v${q.version_number}`
                          : assignedHere
                            ? `Published v${q.version_number}`
                            : `Other Classes`
                      }
                      tone={q.quiz_status === 'draft' ? 'warning' : assignedHere ? 'success' : 'neutral'}
                    />
                    <StudioBadge label={`Term ${q.term_number || 1}`} tone="neutral" />
                    <StudioBadge
                      label={q.source_mode === 'ai' ? 'AI' : 'Manual'}
                      tone={q.source_mode === 'ai' ? 'primary' : 'neutral'}
                    />
                  </View>
                  <Text style={styles.quizMeta}>
                    {q.skill_name} · {q.problem_count} {q.problem_count === 1 ? 'item' : 'items'} · Pass {q.passing_score_percent}% ·{' '}
                    {q.assigned_class_ids.length} {q.assigned_class_ids.length === 1 ? 'class' : 'classes'}
                  </Text>
                </View>
                <View style={{ flexDirection: 'row', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
                  {onPreviewQuiz && (
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={`Preview ${q.name}`}
                      style={styles.previewBtn}
                      onPress={() => onPreviewQuiz(q.id, q.name)}
                    >
                      <MaterialIcons name="visibility" size={16} color={teacherColors.primary} />
                    </Pressable>
                  )}
                  <Pressable
                    style={styles.secondaryBtn}
                    onPress={() => {
                      setEditingQuiz(q);
                      setModalMode('manual');
                      setModalVisible(true);
                    }}
                  >
                    <Text style={styles.secondaryBtnText}>
                      {q.has_started_attempts && q.quiz_status !== 'draft' ? 'Revise' : 'Edit / Publish'}
                    </Text>
                  </Pressable>
                  {q.quiz_status === 'draft' && !q.has_started_attempts && (
                    <Pressable
                      disabled={busyId === q.id}
                      style={styles.withdrawBtn}
                      onPress={() => handleDeleteDraft(q)}
                    >
                      <Text style={styles.withdrawBtnText}>Delete</Text>
                    </Pressable>
                  )}
                  {assignedHere && (
                    <Pressable
                      disabled={busyId === q.id}
                      style={styles.withdrawBtn}
                      onPress={() => void handleWithdraw(q)}
                    >
                      <Text style={styles.withdrawBtnText}>Withdraw</Text>
                    </Pressable>
                  )}
                </View>
              </View>
            );
          })}
        </View>
      )}

      {emptySkills.length > 0 && (
        <View style={styles.skipBox}>
          <Text style={styles.skipTitle}>
            Topics with 0 Assigned Quizzes ({emptySkills.length} — Blocking Unless Skipped)
          </Text>
          <Text style={{ fontSize: 11.5, color: '#92400E', lineHeight: 16 }}>
            Skip in progression can only be activated on topics with no teacher-assigned quizzes, and automatically turns off once you publish a quiz for that topic.
          </Text>
          {(showAllEmptySkills ? emptySkills : emptySkills.slice(0, 8)).map((sk) => (
            <View key={sk.id} style={styles.skipRow}>
              <Text style={styles.skipName} numberOfLines={1}>
                T{sk.term_number}: {sk.display_name || sk.name}
              </Text>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                <Text style={styles.skipLabel}>Skip in progression</Text>
                <Switch
                  value={Boolean(skipMap[sk.id])}
                  disabled={busyId === sk.id}
                  onValueChange={(val: boolean) => void handleToggleSkip(sk.id, val)}
                />
              </View>
            </View>
          ))}
          {emptySkills.length > 8 && (
            <Pressable
              onPress={() => setShowAllEmptySkills((v) => !v)}
              style={{ alignSelf: 'flex-start', paddingVertical: 4 }}
              accessibilityRole="button"
            >
              <Text style={{ fontSize: 12, fontWeight: '800', color: '#92400E' }}>
                {showAllEmptySkills
                  ? 'Show fewer topics'
                  : `Show all ${emptySkills.length} topics`}
              </Text>
            </Pressable>
          )}
        </View>
      )}

      <TeacherQuizStudioModal
        visible={modalVisible}
        onClose={() => setModalVisible(false)}
        api={api}
        classroom={classroom}
        allClasses={allClasses}
        skills={skills}
        initialQuiz={editingQuiz}
        initialMode={modalMode}
        onSaved={() => void loadAll()}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  panelCard: {
    backgroundColor: teacherColors.surface,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: teacherColors.border,
    padding: 14,
    marginBottom: 14,
    gap: 12,
    ...teacherCardShadow,
  },
  panelHeader: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  panelTitle: { fontSize: 17, fontWeight: '900', color: teacherColors.ink, marginTop: 4 },
  panelSub: { fontSize: 12.5, color: teacherColors.inkMuted, marginTop: 2 },
  actionRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  primaryBtn: {
    backgroundColor: teacherColors.primary,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  primaryBtnText: { color: '#FFF', fontWeight: '800', fontSize: 13 },
  aiBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: teacherColors.aiVioletSoft,
    borderWidth: 1,
    borderColor: teacherColors.aiVioletBorder,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 10,
  },
  aiBtnText: { color: teacherColors.aiViolet, fontWeight: '800', fontSize: 13 },
  secondaryBtn: {
    backgroundColor: teacherColors.surfaceSubtle,
    borderWidth: 1,
    borderColor: teacherColors.border,
    paddingHorizontal: 11,
    paddingVertical: 8,
    borderRadius: 9,
  },
  secondaryBtnText: { color: teacherColors.ink, fontWeight: '700', fontSize: 12 },
  withdrawBtn: {
    backgroundColor: '#FEF2F2',
    borderWidth: 1,
    borderColor: '#FECACA',
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderRadius: 9,
  },
  withdrawBtnText: { color: '#B91C1C', fontWeight: '700', fontSize: 12 },
  previewBtn: {
    backgroundColor: teacherColors.primarySoft,
    borderWidth: 1,
    borderColor: teacherColors.border,
    paddingHorizontal: 9,
    paddingVertical: 7,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
  },
  searchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderWidth: 1,
    borderColor: teacherColors.border,
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 7,
    backgroundColor: teacherColors.surfaceSubtle,
  },
  searchInput: {
    flex: 1,
    fontSize: 13,
    color: teacherColors.ink,
    paddingVertical: 0,
  },
  emptyNote: { fontSize: 13, color: teacherColors.inkMuted, fontStyle: 'italic' },
  quizRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 10,
    borderRadius: 12,
    backgroundColor: teacherColors.surfaceSubtle,
    borderWidth: 1,
    borderColor: teacherColors.border,
    flexWrap: 'wrap',
  },
  quizName: { fontSize: 14, fontWeight: '800', color: teacherColors.ink },
  quizMeta: { fontSize: 12, color: teacherColors.inkMuted, marginTop: 2 },
  skipBox: {
    marginTop: 4,
    padding: 10,
    borderRadius: 12,
    backgroundColor: '#FFFBEB',
    borderWidth: 1,
    borderColor: '#FDE68A',
    gap: 6,
  },
  skipTitle: { fontSize: 12, fontWeight: '800', color: '#92400E' },
  skipRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  skipName: { flex: 1, fontSize: 12.5, fontWeight: '700', color: teacherColors.ink },
  skipLabel: { fontSize: 11, color: '#92400E', fontWeight: '700' },
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(20, 15, 25, 0.5)',
    justifyContent: 'center',
    padding: 16,
  },
  sheet: {
    backgroundColor: teacherColors.surface,
    borderRadius: 18,
    maxHeight: '92%',
    width: '100%',
    maxWidth: 680,
    alignSelf: 'center',
    overflow: 'hidden',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 16,
    borderBottomWidth: 1,
    borderColor: teacherColors.border,
  },
  title: { fontSize: 18, fontWeight: '900', color: teacherColors.ink },
  subtitle: { fontSize: 12.5, color: teacherColors.inkMuted, marginTop: 2 },
  closeBtn: { padding: 6 },
  errorBox: { margin: 12, marginBottom: 0, padding: 10, borderRadius: 10, backgroundColor: '#FEF2F2', borderWidth: 1, borderColor: '#FECACA' },
  errorText: { color: '#B91C1C', fontSize: 12.5, fontWeight: '700' },
  warnBox: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    padding: 10,
    borderRadius: 10,
    backgroundColor: '#FFFBEB',
    borderWidth: 1,
    borderColor: '#FDE68A',
  },
  warnTitle: { fontSize: 13, fontWeight: '800', color: '#92400E' },
  warnSub: { fontSize: 12, color: '#92400E', marginTop: 2 },
  body: { padding: 16, gap: 10 },
  label: { fontSize: 12, fontWeight: '800', color: teacherColors.ink },
  smallLabel: { fontSize: 11, fontWeight: '700', color: teacherColors.inkMuted, marginTop: 4 },
  input: {
    borderWidth: 1,
    borderColor: teacherColors.border,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 9,
    backgroundColor: '#FFF',
    color: teacherColors.ink,
    fontSize: 13.5,
  },
  row2: { flexDirection: 'row', gap: 10 },
  chipRow: { flexDirection: 'row', gap: 6, flexWrap: 'wrap' },
  chip: {
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: teacherColors.border,
    backgroundColor: teacherColors.surfaceSubtle,
  },
  chipActive: { backgroundColor: teacherColors.primary, borderColor: teacherColors.primary },
  chipText: { fontSize: 12, fontWeight: '700', color: teacherColors.ink },
  chipTextActive: { color: '#FFF' },
  problemCard: {
    padding: 12,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: teacherColors.border,
    backgroundColor: teacherColors.surfaceSubtle,
    gap: 8,
  },
  problemHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  problemIndex: { fontSize: 13, fontWeight: '800', color: teacherColors.primary },
  miniChip: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: teacherColors.border,
    backgroundColor: '#FFF',
  },
  miniChipActive: { backgroundColor: teacherColors.primary, borderColor: teacherColors.primary },
  miniChipText: { fontSize: 11, fontWeight: '800', color: teacherColors.ink },
  miniChipTextActive: { color: '#FFF' },
  removeBtn: { padding: 4 },
  optionRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  radio: {
    width: 24,
    height: 24,
    borderRadius: 12,
    borderWidth: 2,
    borderColor: teacherColors.border,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#FFF',
  },
  radioSelected: { backgroundColor: teacherColors.success, borderColor: teacherColors.success },
  addBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    padding: 10,
    borderRadius: 10,
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: teacherColors.primary,
  },
  addBtnText: { fontSize: 13, fontWeight: '800', color: teacherColors.primary },
  footerRow: { flexDirection: 'row', justifyContent: 'flex-end', gap: 10, marginTop: 10 },
  classRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 12,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: teacherColors.border,
    backgroundColor: teacherColors.surfaceSubtle,
  },
  classRowActive: { borderColor: teacherColors.primary, backgroundColor: '#FDF2F8' },
  classTitle: { fontSize: 14, fontWeight: '800', color: teacherColors.ink },
  classSub: { fontSize: 12, color: teacherColors.inkMuted },
});
