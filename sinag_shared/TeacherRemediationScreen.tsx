import React, { useCallback, useEffect, useRef, useState } from 'react';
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
import { SvgXml } from 'react-native-svg';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { MobileScreen, SheetBackdrop } from './mobileUI';
import MicroSkillDraftEditor, {blankMicroSkillDraft} from './MicroSkillDraftEditor';
import { AI_REQUEST_TIMEOUT_MS } from './teacherApi';
import { StudioBadge, teacherCardShadow, teacherColors } from './teacherTheme';

export type RecordedAccuracy = { correct: number; denominator: number; value: number | null };
export type RemediationAssignment = {
  id: string;
  quest_id: string;
  name: string;
  mode: string;
  available: boolean;
  detail: string | null;
};
export type RemediationDraft = {
  queue_id: string;
  payload: Record<string, any>;
  generation_metadata: Record<string, any>;
  published_quest_id: string | null;
};
export type RemediationPlan = {
  origin?: string;
  micro_skill_name?: string | null;
  requested_by_student?: boolean;
  remedial_reason_label?: string;
  remedial_trigger?: string;
  id: string;
  source_attempt_id: string;
  student_id: string;
  student_lrn?: string;
  student_username?: string;
  student_name: string;
  class_id: string;
  class_name?: string;
  skill_id: string;
  skill_name: string;
  explanation: string;
  state: string;
  released_at: string | null;
  generation_metadata: Record<string, any>;
  practice: RemediationAssignment | null;
  followup: RemediationAssignment | null;
  practice_attempt_id: string | null;
  followup_attempt_id: string | null;
  baseline_independent: RecordedAccuracy;
  followup_independent: RecordedAccuracy;
  comparison_status: string;
  independent_accuracy_change: number | null;
  draft_status: Record<'practice' | 'followup', string | null>;
  drafts?: Record<'practice' | 'followup', RemediationDraft | null>;
};

type Candidate = {
  attempt_id: string;
  skill_id: string;
  skill_name: string;
  student_name: string;
};

function recordedAccuracy(score: RecordedAccuracy): string {
  return score.value === null || score.denominator === 0
    ? 'Unavailable — no independent evidence'
    : `${score.correct}/${score.denominator} (${Math.round(score.value * 100)}%)`;
}

function outcomeText(plan: RemediationPlan): string {
  if (plan.comparison_status === 'insufficient_independent_evidence') {
    return 'Comparison unavailable: hints, seen questions or missing independent evidence.';
  }
  if (plan.comparison_status !== 'recorded' || plan.independent_accuracy_change === null) {
    return 'Follow-up comparison pending.';
  }
  const points = plan.independent_accuracy_change * 100;
  return `${points > 0 ? '+' : ''}${points.toFixed(1)} percentage points in independent accuracy. This comparison does not by itself establish mastery.`;
}

const newQuestion = {
  quest_name: '',
  problem_text: '',
  steps: [
    { instruction: 'Enter your answer.', answer_plain: '', step_type: 'text_input', options: [] },
  ],
  diagram_type: 'none',
};

type Props = {
  api: {
    get: (url: string, config?: any) => Promise<{ data: any }>;
    post: (url: string, data?: any, config?: any) => Promise<{ data: any }>;
    patch: (url: string, data?: any, config?: any) => Promise<{ data: any }>;
  };
  viewerId?: string;
};

export default function TeacherRemediationScreen({ api, viewerId }: Props) {
  const { classId, studentId } = useLocalSearchParams<{
    classId?: string;
    studentId?: string;
  }>();
  const router = useRouter();
  const owner = useRef({ id: viewerId, epoch: 0 });
  if (owner.current.id !== viewerId) {
    owner.current = { id: viewerId, epoch: owner.current.epoch + 1 };
  }

  const [plans, setPlans] = useState<RemediationPlan[]>([]);
  const [candidates, setCandidates] = useState<Candidate[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [editor, setEditor] = useState<{
    planId: string;
    microSkill?: boolean;
    purpose: 'practice' | 'followup';
    queueId?: string;
    payload: Record<string, any>;
  } | null>(null);
  const [approved, setApproved] = useState<{
    planId: string;
    choices: { id: string; name: string }[];
  } | null>(null);

  const load = useCallback(async () => {
    const userId = owner.current;
    setLoading(true);
    setError('');
    try {
      const [p, c] = await Promise.all([
        api.get('/remediations/', { params: { class_id: classId, student_id: studentId } }),
        api.get('/remediations/candidates/', {
          params: { class_id: classId, student_id: studentId },
        }),
      ]);
      if (owner.current !== userId) return;
      setPlans(Array.isArray(p.data) ? p.data : []);
      setCandidates(c.data);
    } catch (e: any) {
      if (owner.current === userId) {
        setError(
          e.response?.data?.detail ||
            e.response?.data?.error ||
            'Could not load recorded remediation. Connect and refresh.'
        );
      }
    } finally {
      if (owner.current === userId) setLoading(false);
    }
  }, [api, classId, studentId, viewerId]);

  useEffect(() => {
    setPlans([]);
    setCandidates([]);
    setEditor(null);
    setApproved(null);
    setBusy(false);
    setMessage('');
    void load();
  }, [load]);

  useEffect(
    () => () => {
      owner.current = { id: undefined, epoch: owner.current.epoch + 1 };
    },
    []
  );

  const perform = async (work: () => Promise<unknown>, success: string) => {
    const userId = owner.current;
    setBusy(true);
    setError('');
    setMessage('');
    try {
      await work();
      if (owner.current !== userId) return;
      setMessage(success);
      setEditor(null);
      await load();
    } catch (e: any) {
      if (owner.current === userId) {
        setError(
          typeof e.response?.data?.detail === 'string'
            ? e.response.data.detail
            : e.response?.data?.error || JSON.stringify(e.response?.data || e.message)
        );
      }
    } finally {
      if (owner.current === userId) setBusy(false);
    }
  };

  return (
    <MobileScreen style={styles.screen}>
      {/* Clean Studio Top Bar */}
      <View style={styles.header}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Back to class"
          onPress={() => router.back()}
          style={styles.backBtn}
        >
          <MaterialIcons name="arrow-back" size={21} color={teacherColors.ink} />
        </Pressable>
        <View style={{ flex: 1 }}>
          <Text style={styles.heading} numberOfLines={1}>Remediation Plans</Text>
          <Text style={styles.headerSub} numberOfLines={1}>
            Targeted practice & follow-up from assessment gaps
          </Text>
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Refresh recorded plans"
          disabled={busy}
          onPress={() => void load()}
          style={[styles.refreshBtn, busy && { opacity: 0.5 }]}
        >
          <MaterialIcons name="refresh" size={20} color={teacherColors.primary} />
        </Pressable>
      </View>

      <ScrollView contentContainerStyle={styles.body}>
        {/* Policy Banner */}
        <View style={styles.policyBanner}>
          <MaterialIcons name="verified-user" size={20} color={teacherColors.primary} />
          <Text style={styles.policyText}>
            Plans use recorded assessment gaps. Review the math, answers and skill alignment before approval. Approve both drafts, then release them to the named student. Reading an explanation does not resolve a gap.
          </Text>
        </View>

        {error ? (
          <View style={styles.errorBanner}>
            <MaterialIcons name="error-outline" size={20} color={teacherColors.danger} />
            <Text accessibilityRole="alert" style={styles.errorText}>
              {error}
            </Text>
          </View>
        ) : null}

        {message ? (
          <View style={styles.successBanner}>
            <MaterialIcons name="check-circle" size={20} color={teacherColors.success} />
            <Text style={styles.successText}>{message}</Text>
          </View>
        ) : null}

        {loading && (
          <View style={styles.loaderBox}>
            <ActivityIndicator color={teacherColors.primary} size="large" />
            <Text style={styles.copy}>Loading recorded remediation plans…</Text>
          </View>
        )}

        {!loading && !plans.length && !candidates.length && (
          <View style={styles.emptyCard}>
            <View style={styles.emptyIconCircle}>
              <MaterialIcons name="fact-check" size={30} color={teacherColors.success} />
            </View>
            <Text style={styles.emptyTitle}>No confirmed assessment gaps</Text>
            <Text style={styles.copy}>
              No confirmed assessment gaps are currently available for this class.
            </Text>
          </View>
        )}

        {/* Section 1: Detected Skill Gaps (Candidates) */}
        {candidates.length > 0 && (
          <View style={styles.sectionBlock}>
            <View style={styles.sectionHeaderRow}>
              <StudioBadge
                label={`${candidates.length} DETECTED GAP${candidates.length === 1 ? '' : 'S'}`}
                tone="warning"
                icon="warning-amber"
              />
              <Text style={styles.sectionTitle}>Students Needing Targeted Practice</Text>
            </View>

            {candidates.map((c) => (
              <View style={styles.candidateCard} key={`${c.attempt_id}:${c.skill_id}`}>
                <View style={styles.candidateTopRow}>
                  <View style={styles.studentBadgeAvatar}>
                    <MaterialIcons name="person" size={18} color={teacherColors.warning} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.title}>
                      {c.student_name} · {c.skill_name}
                    </Text>
                    <Text style={styles.copy}>
                      A completed assessment recorded a skill needing practice.
                    </Text>
                  </View>
                </View>
                <Pressable
                  accessibilityRole="button"
                  disabled={busy}
                  onPress={() =>
                    void perform(
                      () =>
                        api.post('/remediations/', {
                          attempt_id: c.attempt_id,
                          skill_id: c.skill_id,
                        }),
                      'Plan created.'
                    )
                  }
                  style={[styles.primaryBtn, busy && { opacity: 0.5 }]}
                >
                  <MaterialIcons name="add-task" size={18} color="#FFF" />
                  <Text style={styles.primaryBtnText}>Create recorded plan</Text>
                </Pressable>
              </View>
            ))}
          </View>
        )}

        {/* Section 2: Active Remediation Plans */}
        {plans.map((plan) => {
          const pracStatus = plan.draft_status.practice;
          const followStatus = plan.draft_status.followup;
          const isReleased = Boolean(plan.released_at);

          return (
            <View key={plan.id} style={styles.card}>
              {/* Plan Header */}
              <View style={styles.planHeaderRow}>
                <View style={styles.planAvatar}>
                  <MaterialIcons name="school" size={20} color={teacherColors.primary} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.title}>
                    {plan.student_lrn ? `LRN ${plan.student_lrn} · ` : ''}{plan.student_name} · {plan.micro_skill_name || plan.skill_name}{plan.origin==='struggle_event'?' · Micro-skill struggle':''}
                  </Text>
                  <Text style={styles.planMetaSub}>
                    Status: {plan.state.replace(/_/g, ' ')}
                    {plan.released_at ? ' · Released to this student only' : ''}
                  </Text>
                </View>
                <StudioBadge
                  label={isReleased ? 'RELEASED' : 'IN REVIEW'}
                  tone={isReleased ? 'success' : 'warning'}
                  icon={isReleased ? 'check-circle' : 'pending-actions'}
                />
              </View>

              {/* Automatic Trigger Banner */}
              {plan.remedial_reason_label ? (
                <View style={[styles.reasonBanner, styles.reasonBannerRequired]}>
                  <MaterialIcons name="warning-amber" size={16} color="#B91C1C" />
                  <Text style={[styles.reasonBannerText, { color: '#991B1B' }]}>
                    {plan.remedial_reason_label}
                  </Text>
                </View>
              ) : null}

              {/* 3-Step Visual Pipeline */}
              <View style={styles.pipelineStrip}>
                <View
                  style={[
                    styles.pipelineStep,
                    pracStatus === 'approved' && styles.pipelineStepDone,
                  ]}
                >
                  <MaterialIcons
                    name={pracStatus === 'approved' ? 'check-circle' : 'radio-button-unchecked'}
                    size={15}
                    color={
                      pracStatus === 'approved'
                        ? teacherColors.success
                        : teacherColors.inkMuted
                    }
                  />
                  <Text style={styles.pipelineStepText}>1. Practice</Text>
                </View>
                <MaterialIcons name="chevron-right" size={16} color={teacherColors.inkMuted} />
                <View
                  style={[
                    styles.pipelineStep,
                    followStatus === 'approved' && styles.pipelineStepDone,
                  ]}
                >
                  <MaterialIcons
                    name={
                      followStatus === 'approved' ? 'check-circle' : 'radio-button-unchecked'
                    }
                    size={15}
                    color={
                      followStatus === 'approved'
                        ? teacherColors.success
                        : teacherColors.inkMuted
                    }
                  />
                  <Text style={styles.pipelineStepText}>2. Follow-Up</Text>
                </View>
                <MaterialIcons name="chevron-right" size={16} color={teacherColors.inkMuted} />
                <View style={[styles.pipelineStep, isReleased && styles.pipelineStepDone]}>
                  <MaterialIcons
                    name={isReleased ? 'check-circle' : 'radio-button-unchecked'}
                    size={15}
                    color={isReleased ? teacherColors.success : teacherColors.inkMuted}
                  />
                  <Text style={styles.pipelineStepText}>3. Released</Text>
                </View>
              </View>

              {/* Accuracy Comparison Grid */}
              <View style={styles.accuracyGrid}>
                <View style={styles.accuracyCell}>
                  <Text style={styles.accuracyLabel}>Source independent accuracy</Text>
                  <Text style={styles.accuracyValue}>
                    {recordedAccuracy(plan.baseline_independent)}
                  </Text>
                </View>
                <View style={styles.accuracyCell}>
                  <Text style={styles.accuracyLabel}>Follow-up independent accuracy</Text>
                  <Text style={styles.accuracyValue}>
                    {recordedAccuracy(plan.followup_independent)}
                  </Text>
                </View>
              </View>

              <View style={styles.outcomeBox}>
                <MaterialIcons name="analytics" size={16} color={teacherColors.primary} />
                <Text style={styles.outcomeText}>{outcomeText(plan)}</Text>
              </View>

              {plan.explanation ? (
                <View style={styles.explanationBox}>
                  <Text style={styles.explanationLabel}>TARGETED REMEDIAL MINI-LESSON</Text>
                  <Text style={styles.copy} numberOfLines={8}>
                    {plan.explanation}
                  </Text>
                </View>
              ) : null}

              {/* Pre-Release Teacher Controls */}
              {!plan.released_at && (
                <>
                  <View style={styles.generatorRow}>
                    <Pressable
                      accessibilityRole="button"
                      disabled={busy}
                      onPress={() =>
                        void perform(
                          () => api.post(`/remediations/${plan.id}/generate-drafts/`, undefined, { timeout: AI_REQUEST_TIMEOUT_MS }),
                          plan.origin === 'struggle_event' ? 'Draft request accepted. Refresh after the worker processes it.' : '3-part remedial package drafted for review. Nothing has been assigned yet.'
                        )
                      }
                      style={[styles.aiBtn, busy && { opacity: 0.5 }]}
                    >
                      <MaterialIcons name="auto-awesome" size={18} color="#FFF" />
                      <Text style={styles.aiBtnText}>
                        Generate 3-part remedial (recap + practice + fresh quiz)
                      </Text>
                    </Pressable>

                    {plan.origin !== 'struggle_event' && (
                    <Pressable
                      accessibilityRole="button"
                      disabled={busy}
                      onPress={() =>
                        void perform(async () => {
                          const requestedOwner = owner.current;
                          const response = await api.get('/remediations/approved-practice/', {
                            params: { skill_id: plan.skill_id },
                          });
                          if (owner.current !== requestedOwner) return;
                          setApproved({
                            planId: plan.id,
                            choices: response.data.filter(
                              (row: any) => !row.class_id || row.class_id === plan.class_id
                            ),
                          });
                        }, 'Approved practice choices loaded.')
                      }
                      style={[styles.secondaryBtn, busy && { opacity: 0.5 }]}
                    >
                      <MaterialIcons
                        name="library-books"
                        size={17}
                        color={teacherColors.primary}
                      />
                      <Text style={styles.secondaryBtnText}>Choose existing approved practice</Text>
                    </Pressable>
                    )}
                  </View>

                  {(['practice', 'followup'] as const).map((purpose) => {
                    const draft = plan.drafts?.[purpose];
                    const status = plan.draft_status[purpose];
                    const statusTone =
                      status === 'approved'
                        ? 'success'
                        : (status === 'pending' || status === 'in_review')
                          ? 'warning'
                          : status === 'rejected'
                            ? 'danger'
                            : 'neutral';

                    return (
                      <View key={purpose} style={styles.draftCard}>
                        <View style={styles.draftHeaderRow}>
                          <Text style={styles.draftTitle}>
                            {purpose === 'followup'
                              ? 'New-question follow-up assessment'
                              : 'Practice'}{' '}
                            · {status || 'No draft'}
                          </Text>
                          <StudioBadge
                            label={(status || 'no draft').toUpperCase()}
                            tone={statusTone}
                          />
                        </View>

                        {draft && (
                          <>
                            <Text style={styles.draftQuestName}>{draft.payload.quest_name}</Text>
                            {!!draft.payload.concept_refresher && <Text style={styles.copy}>{draft.payload.concept_refresher}</Text>}
                            {(draft.payload.problems || [draft.payload]).map((problem: any, problemIndex: number) => <View key={problemIndex} style={{gap:8}}>
                              <Text style={styles.fieldLabel}>Problem {problemIndex + 1}</Text>
                            <View style={styles.problemBox}>
                              <Text style={styles.problemText}>{problem.problem_text}</Text>
                            </View>

                            {problem.diagram_type === 'svg' && (
                              <View
                                accessibilityLabel={problem.diagram_alt_text}
                                style={styles.svgWrap}
                              >
                                <SvgXml
                                  xml={problem.diagram_data}
                                  width="100%"
                                  height="100%"
                                />
                                <Text style={styles.copy}>{problem.diagram_alt_text}</Text>
                              </View>
                            )}

                            <View style={styles.stepsList}>
                              {(problem.steps || []).map((step: any, i: number) => (
                                <View key={i} style={styles.stepRow}>
                                  <View style={styles.stepNumBadge}>
                                    <Text style={styles.stepNumText}>{i + 1}</Text>
                                  </View>
                                  <View style={{ flex: 1 }}>
                                    <Text style={styles.stepInstruction}>
                                      {step.instruction || 'Enter your answer.'}
                                    </Text>
                                    <Text style={styles.stepExpected}>
                                      Expected:{' '}
                                      {step.answer_plain || step.expected_display || step.regex}
                                      {step.options?.length
                                        ? ` · Choices: ${step.options.join(', ')}`
                                        : ''}
                                    </Text>
                                  </View>
                                </View>
                              ))}
                            </View>

                            </View>)}

                            <Text style={styles.ragMetaText}>
                              {draft.generation_metadata?.sources?.length || 0} recorded source
                              chunks · Grade {draft.generation_metadata?.grade ?? 'unavailable'}
                            </Text>

                            {(status === 'pending' || status === 'in_review') && (
                              <View style={styles.draftActionRow}>
                                <Pressable
                                  accessibilityRole="button"
                                  disabled={busy}
                                  onPress={() =>
                                    void perform(
                                      async () => {
                                        await api.post(
                                          `/teacher/review-queue/${draft.queue_id}/approve/`
                                        );
                                        // Automatically release once both drafts are approved so the
                                        // student doesn't stay stuck on "Awaiting teacher approval".
                                        await api
                                          .post(`/remediations/${plan.id}/release/`)
                                          .catch(() => null);
                                      },
                                      'Draft approved. If both practice and follow-up are approved, the plan is automatically released to the student.'
                                    )
                                  }
                                  style={[styles.approveBtn, busy && { opacity: 0.5 }]}
                                >
                                  <MaterialIcons name="check" size={17} color="#FFF" />
                                  <Text style={styles.approveBtnText}>Approve {purpose}</Text>
                                </Pressable>

                                <Pressable
                                  accessibilityRole="button"
                                  disabled={busy}
                                  onPress={() =>
                                    setEditor({
                                      planId: plan.id,
                                      microSkill: plan.origin === 'struggle_event',
                                      purpose,
                                      queueId: draft.queue_id,
                                      payload: JSON.parse(JSON.stringify(draft.payload)),
                                    })
                                  }
                                  style={[styles.editOutlineBtn, busy && { opacity: 0.5 }]}
                                >
                                  <MaterialIcons
                                    name="edit"
                                    size={16}
                                    color={teacherColors.primary}
                                  />
                                  <Text style={styles.editOutlineBtnText}>Edit {purpose}</Text>
                                </Pressable>

                                <Pressable
                                  accessibilityRole="button"
                                  disabled={busy}
                                  onPress={() =>
                                    void perform(
                                      async () => {
                                        await api.post(
                                          `/teacher/review-queue/${draft.queue_id}/reject/`
                                        );
                                        await api.post(
                                          `/remediations/${plan.id}/generate-drafts/`,
                                          undefined,
                                          { timeout: AI_REQUEST_TIMEOUT_MS }
                                        );
                                      },
                                      `Rejected old ${purpose} draft and generated a fresh replacement for review.`
                                    )
                                  }
                                  style={[styles.rejectOutlineBtn, busy && { opacity: 0.5 }]}
                                >
                                  <MaterialIcons
                                    name="refresh"
                                    size={16}
                                    color={teacherColors.danger}
                                  />
                                  <Text style={styles.rejectOutlineBtnText}>Reject & Regenerate</Text>
                                </Pressable>
                              </View>
                            )}
                          </>
                        )}

                        {(!draft || status === 'rejected') && (
                          <Pressable
                            accessibilityRole="button"
                            disabled={busy}
                            onPress={() =>
                              setEditor({
                                planId: plan.id,
                                microSkill: plan.origin === 'struggle_event',
                                purpose,
                                payload: JSON.parse(JSON.stringify(plan.origin === 'struggle_event' ? (draft?.payload || blankMicroSkillDraft(purpose)) : newQuestion)),
                              })
                            }
                            style={[styles.secondaryBtn, busy && { opacity: 0.5 }]}
                          >
                            <MaterialIcons
                              name="edit-note"
                              size={18}
                              color={teacherColors.primary}
                            />
                            <Text style={styles.secondaryBtnText}>Write {purpose} draft</Text>
                          </Pressable>
                        )}
                      </View>
                    );
                  })}

                  {plan.draft_status.practice === 'approved' &&
                    plan.draft_status.followup === 'approved' && (
                      <Pressable
                        accessibilityRole="button"
                        disabled={busy}
                        onPress={() =>
                          void perform(
                            () => api.post(`/remediations/${plan.id}/release/`),
                            'Approved plan released to the named student. Follow-up unlocks after practice completion.'
                          )
                        }
                        style={[styles.releaseBtn, busy && { opacity: 0.5 }]}
                      >
                        <MaterialIcons name="rocket-launch" size={18} color="#FFF" />
                        <Text style={styles.releaseBtnText}>
                          Release approved plan to this student
                        </Text>
                      </Pressable>
                    )}
                </>
              )}
            </View>
          );
        })}
      </ScrollView>

      {/* Modal 1: Choose Approved Practice */}
      <Modal
        visible={!!approved}
        transparent
        animationType="fade"
        onRequestClose={() => setApproved(null)}
      >
        <SheetBackdrop style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <View style={styles.modalHeader}>
              <Text style={styles.title}>Choose approved same-skill practice</Text>
              <Pressable onPress={() => setApproved(null)}>
                <MaterialIcons name="close" size={22} color={teacherColors.inkSecondary} />
              </Pressable>
            </View>
            {!approved?.choices.length && (
              <Text style={styles.copy}>
                No approved practice is available. You can write a practice draft without using AI.
              </Text>
            )}
            <ScrollView style={{ maxHeight: 320 }} contentContainerStyle={{ gap: 8 }}>
              {approved?.choices.map((choice) => (
                <Pressable
                  key={choice.id}
                  accessibilityRole="button"
                  disabled={busy}
                  onPress={() =>
                    void perform(
                      () =>
                        api.post(`/remediations/${approved.planId}/attach-approved/`, {
                          template_id: choice.id,
                        }),
                      'Previously approved practice selected. Follow-up still requires review.'
                    )
                  }
                  style={styles.choiceItem}
                >
                  <MaterialIcons
                    name="assignment-turned-in"
                    size={18}
                    color={teacherColors.primary}
                  />
                  <Text style={styles.choiceItemText}>{choice.name}</Text>
                </Pressable>
              ))}
            </ScrollView>
            <Pressable
              accessibilityRole="button"
              onPress={() => setApproved(null)}
              style={styles.secondaryBtn}
            >
              <Text style={styles.secondaryBtnText}>Close choices</Text>
            </Pressable>
          </View>
        </SheetBackdrop>
      </Modal>

      {/* Modal 2: Draft Content Editor */}
      <Modal
        visible={!!editor}
        transparent
        animationType="fade"
        onRequestClose={() => setEditor(null)}
      >
        <SheetBackdrop style={styles.modalBackdrop}>
          {editor && (
            <View style={[styles.modalCard, { maxHeight: '90%' }]}>
              <View style={styles.modalHeader}>
                <View style={{ flex: 1 }}>
                  <StudioBadge
                    label={`EDIT ${editor.purpose.toUpperCase()} DRAFT`}
                    tone="primary"
                  />
                  <Text style={[styles.title, { marginTop: 6 }]}>
                    Review and edit draft content
                  </Text>
                </View>
                <Pressable onPress={() => setEditor(null)}>
                  <MaterialIcons name="close" size={22} color={teacherColors.inkSecondary} />
                </Pressable>
              </View>

              <ScrollView
                showsVerticalScrollIndicator={false}
                contentContainerStyle={{ gap: 12, paddingBottom: 16 }}
              >
                <Text style={styles.copy}>
                  Keep the same skill. Follow-up must use a new problem. Write the exact expected answers in plain text.
                </Text>

                <View>
                  <Text style={styles.fieldLabel}>Title</Text>
                  <TextInput
                    accessibilityLabel="Draft title"
                    value={editor.payload.quest_name}
                    onChangeText={(quest_name) =>
                      setEditor({ ...editor, payload: { ...editor.payload, quest_name } })
                    }
                    placeholder="e.g. Polygon Angle Practice"
                    placeholderTextColor={teacherColors.inkMuted}
                    style={styles.input}
                  />
                </View>

                {editor.microSkill ? (
                  <MicroSkillDraftEditor payload={editor.payload} onChange={payload=>setEditor({...editor,payload})}/>
                ) : Array.isArray(editor.payload.problems) && editor.payload.problems.length > 1 ? (
                  <>
                    {editor.payload.problems.map((prob: any, pIdx: number) => {
                      const updateProblem = (updater: (cur: any) => any) => {
                        const nextProblems = editor.payload.problems.map((p: any, idx: number) =>
                          idx === pIdx ? updater(p) : p
                        );
                        setEditor({
                          ...editor,
                          payload: {
                            ...editor.payload,
                            problems: nextProblems,
                            problem_text: nextProblems[0]?.problem_text ?? editor.payload.problem_text,
                            steps: nextProblems[0]?.steps ?? editor.payload.steps,
                          },
                        });
                      };
                      return (
                        <View key={pIdx} style={[styles.editorStepCard, { gap: 10 }]}>
                          <Text style={styles.fieldLabel}>Problem {pIdx + 1}</Text>
                          <TextInput
                            accessibilityLabel={`Problem ${pIdx + 1} text`}
                            multiline
                            value={prob.problem_text || ''}
                            onChangeText={(problem_text) =>
                              updateProblem((cur) => ({ ...cur, problem_text }))
                            }
                            style={[styles.input, { minHeight: 76 }]}
                          />
                          {(prob.steps || []).map((step: any, sIdx: number) => (
                            <View key={sIdx} style={{ gap: 6, paddingTop: 6, borderTopWidth: 1, borderTopColor: teacherColors.border }}>
                              <Text style={styles.copy}>Step {sIdx + 1} instruction</Text>
                              <TextInput
                                accessibilityLabel={`Problem ${pIdx + 1} Step ${sIdx + 1} instruction`}
                                value={step.instruction || ''}
                                onChangeText={(instruction) =>
                                  updateProblem((cur) => ({
                                    ...cur,
                                    steps: (cur.steps || []).map((row: any, i: number) =>
                                      i === sIdx ? { ...row, instruction } : row
                                    ),
                                  }))
                                }
                                style={styles.input}
                              />
                              <Text style={styles.copy}>Expected answer</Text>
                              <TextInput
                                accessibilityLabel={`Problem ${pIdx + 1} Step ${sIdx + 1} answer`}
                                value={step.answer_plain || step.expected_display || ''}
                                onChangeText={(answer_plain) =>
                                  updateProblem((cur) => ({
                                    ...cur,
                                    steps: (cur.steps || []).map((row: any, i: number) =>
                                      i === sIdx
                                        ? { ...row, answer_plain, answer_latex: '', expected_display: answer_plain }
                                        : row
                                    ),
                                  }))
                                }
                                style={styles.input}
                              />
                              {step.step_type === 'multiple_choice' && (
                                <>
                                  <Text style={styles.copy}>Choices (one per line)</Text>
                                  <TextInput
                                    accessibilityLabel={`Problem ${pIdx + 1} Step ${sIdx + 1} choices`}
                                    multiline
                                    value={(step.options || []).join('\n')}
                                    onChangeText={(text) =>
                                      updateProblem((cur) => ({
                                        ...cur,
                                        steps: (cur.steps || []).map((row: any, i: number) =>
                                          i === sIdx
                                            ? { ...row, options: text.split('\n').filter(Boolean) }
                                            : row
                                        ),
                                      }))
                                    }
                                    style={[styles.input, { minHeight: 76 }]}
                                  />
                                </>
                              )}
                            </View>
                          ))}
                        </View>
                      );
                    })}
                  </>
                ) : <>
                <View>
                  <Text style={styles.fieldLabel}>Problem</Text>
                  <TextInput
                    accessibilityLabel="Draft problem"
                    multiline
                    value={editor.payload.problem_text}
                    onChangeText={(problem_text) =>
                      setEditor({ ...editor, payload: { ...editor.payload, problem_text } })
                    }
                    placeholder="Enter the full math problem statement..."
                    placeholderTextColor={teacherColors.inkMuted}
                    style={[styles.input, { minHeight: 92 }]}
                  />
                </View>

                {(editor.payload.steps || []).map((step: any, index: number) => (
                  <View key={index} style={styles.editorStepCard}>
                    <View style={styles.editorStepHeader}>
                      <Text style={styles.fieldLabel}>Step {index + 1}</Text>
                      <View style={{ flexDirection: 'row', gap: 6 }}>
                        {(['text_input', 'multiple_choice'] as const).map((st) => {
                          const active = (step.step_type || 'text_input') === st;
                          return (
                            <Pressable
                              key={st}
                              onPress={() =>
                                setEditor({
                                  ...editor,
                                  payload: {
                                    ...editor.payload,
                                    steps: editor.payload.steps.map((row: any, i: number) =>
                                      i === index ? { ...row, step_type: st } : row
                                    ),
                                  },
                                })
                              }
                              style={[
                                styles.stepTypeChip,
                                active && styles.stepTypeChipActive,
                              ]}
                            >
                              <Text
                                style={[
                                  styles.stepTypeChipText,
                                  active && { color: '#FFF' },
                                ]}
                              >
                                {st === 'multiple_choice' ? 'Multiple Choice' : 'Text Input'}
                              </Text>
                            </Pressable>
                          );
                        })}
                      </View>
                    </View>

                    <Text style={styles.copy}>Step {index + 1} instruction</Text>
                    <TextInput
                      accessibilityLabel={`Step ${index + 1} instruction`}
                      value={step.instruction || ''}
                      onChangeText={(instruction) =>
                        setEditor({
                          ...editor,
                          payload: {
                            ...editor.payload,
                            steps: editor.payload.steps.map((row: any, i: number) =>
                              i === index ? { ...row, instruction } : row
                            ),
                          },
                        })
                      }
                      style={styles.input}
                    />

                    <Text style={styles.copy}>Expected answer</Text>
                    <TextInput
                      accessibilityLabel={`Step ${index + 1} answer`}
                      value={step.answer_plain || step.expected_display || ''}
                      onChangeText={(answer_plain) =>
                        setEditor({
                          ...editor,
                          payload: {
                            ...editor.payload,
                            steps: editor.payload.steps.map((row: any, i: number) =>
                              i === index
                                ? {
                                    ...row,
                                    answer_plain,
                                    answer_latex: '',
                                    expected_display: answer_plain,
                                  }
                                : row
                            ),
                          },
                        })
                      }
                      style={styles.input}
                    />

                    {step.step_type === 'multiple_choice' && (
                      <>
                        <Text style={styles.copy}>Choices (one per line)</Text>
                        <TextInput
                          accessibilityLabel={`Step ${index + 1} choices`}
                          multiline
                          value={(step.options || []).join('\n')}
                          onChangeText={(text) =>
                            setEditor({
                              ...editor,
                              payload: {
                                ...editor.payload,
                                steps: editor.payload.steps.map((row: any, i: number) =>
                                  i === index
                                    ? { ...row, options: text.split('\n').filter(Boolean) }
                                    : row
                                ),
                              },
                            })
                          }
                          style={[styles.input, { minHeight: 80 }]}
                        />
                      </>
                    )}
                  </View>
                ))}

                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                  <Pressable
                    accessibilityRole="button"
                    onPress={() =>
                      setEditor({
                        ...editor,
                        payload: {
                          ...editor.payload,
                          steps: [
                            ...editor.payload.steps,
                            {
                              instruction: '',
                              answer_plain: '',
                              step_type: 'text_input',
                              options: [],
                            },
                          ],
                        },
                      })
                    }
                    style={[styles.secondaryBtn, { flex: 1 }]}
                  >
                    <Text style={styles.secondaryBtnText}>Add answer step</Text>
                  </Pressable>

                  {editor.payload.steps.length > 1 && (
                    <Pressable
                      accessibilityRole="button"
                      onPress={() =>
                        setEditor({
                          ...editor,
                          payload: {
                            ...editor.payload,
                            steps: editor.payload.steps.slice(0, -1),
                          },
                        })
                      }
                      style={[styles.rejectOutlineBtn, { flex: 1 }]}
                    >
                      <Text style={styles.rejectOutlineBtnText}>Remove last answer step</Text>
                    </Pressable>
                  )}
                </View>

                </>}

                <Pressable
                  accessibilityRole="button"
                  disabled={busy}
                  onPress={() =>
                    void perform(async () => {
                      const payload = editor.payload;
                      if (editor.queueId) {
                        await api.patch(
                          `/teacher/review-queue/${editor.queueId}/update-content/`,
                          { content_payload: payload }
                        );
                      } else {
                        await api.post(`/remediations/${editor.planId}/submit-drafts/`, {
                          [editor.purpose]: payload,
                        });
                      }
                    }, 'Draft saved. Teacher approval is still required.')
                  }
                  style={[styles.primaryBtn, busy && { opacity: 0.5 }]}
                >
                  <MaterialIcons name="save" size={18} color="#FFF" />
                  <Text style={styles.primaryBtnText}>Save draft for review</Text>
                </Pressable>

                <Pressable
                  accessibilityRole="button"
                  onPress={() => setEditor(null)}
                  style={styles.secondaryBtn}
                >
                  <Text style={styles.secondaryBtnText}>Cancel editing</Text>
                </Pressable>
              </ScrollView>
            </View>
          )}
        </SheetBackdrop>
      </Modal>
    </MobileScreen>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: teacherColors.canvas,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 18,
    paddingVertical: 11,
    backgroundColor: '#FFFDF8',
    borderBottomWidth: 1,
    borderBottomColor: teacherColors.border,
  },
  backBtn: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: teacherColors.surfaceSubtle,
    borderWidth: 1,
    borderColor: teacherColors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  heading: {
    fontSize: 18,
    fontWeight: '900',
    color: teacherColors.ink,
  },
  headerSub: {
    fontSize: 11.5,
    color: teacherColors.inkMuted,
    marginTop: 1,
  },
  refreshBtn: {
    width: 40,
    height: 40,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: teacherColors.primarySoft,
    borderWidth: 1,
    borderColor: teacherColors.primaryBorder,
  },
  body: {
    padding: 20,
    paddingBottom: 56,
    gap: 14,
  },
  policyBanner: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    padding: 14,
    borderRadius: 16,
    backgroundColor: teacherColors.surfaceWarm,
    borderWidth: 1,
    borderColor: teacherColors.border,
  },
  policyText: {
    flex: 1,
    fontSize: 12,
    lineHeight: 18,
    color: teacherColors.inkSecondary,
  },
  errorBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 14,
    borderRadius: 14,
    backgroundColor: teacherColors.dangerSoft,
    borderWidth: 1,
    borderColor: teacherColors.dangerBorder,
  },
  errorText: {
    color: teacherColors.danger,
    fontSize: 13,
    fontWeight: '600',
    flex: 1,
  },
  successBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 14,
    borderRadius: 14,
    backgroundColor: teacherColors.successSoft,
    borderWidth: 1,
    borderColor: teacherColors.successBorder,
  },
  successText: {
    color: teacherColors.success,
    fontSize: 13,
    fontWeight: '700',
    flex: 1,
  },
  loaderBox: {
    padding: 32,
    alignItems: 'center',
    gap: 10,
  },
  emptyCard: {
    backgroundColor: teacherColors.surface,
    borderRadius: 20,
    padding: 28,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: teacherColors.border,
    gap: 8,
  },
  emptyIconCircle: {
    width: 54,
    height: 54,
    borderRadius: 27,
    backgroundColor: teacherColors.successSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyTitle: {
    fontSize: 16,
    fontWeight: '800',
    color: teacherColors.ink,
  },
  sectionBlock: {
    gap: 10,
  },
  sectionHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    flexWrap: 'wrap',
  },
  sectionTitle: {
    fontSize: 15,
    fontWeight: '800',
    color: teacherColors.ink,
  },
  candidateCard: {
    backgroundColor: teacherColors.surface,
    borderRadius: 18,
    padding: 16,
    borderWidth: 1,
    borderColor: teacherColors.warningBorder,
    gap: 12,
    ...teacherCardShadow,
  },
  candidateTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  studentBadgeAvatar: {
    width: 38,
    height: 38,
    borderRadius: 12,
    backgroundColor: teacherColors.warningSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  card: {
    backgroundColor: teacherColors.surface,
    borderRadius: 20,
    padding: 18,
    borderWidth: 1,
    borderColor: teacherColors.border,
    gap: 12,
    ...teacherCardShadow,
  },
  planHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  planAvatar: {
    width: 40,
    height: 40,
    borderRadius: 13,
    backgroundColor: teacherColors.primarySoft,
    borderWidth: 1,
    borderColor: teacherColors.primaryBorder,
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: {
    fontSize: 16,
    fontWeight: '800',
    color: teacherColors.ink,
  },
  planMetaSub: {
    fontSize: 12,
    color: teacherColors.inkMuted,
    marginTop: 2,
  },
  reasonBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 11,
    borderWidth: 1,
  },
  reasonBannerStudent: {
    backgroundColor: '#F3E8FF',
    borderColor: '#C084FC',
  },
  reasonBannerRequired: {
    backgroundColor: '#FEF2F2',
    borderColor: '#FECACA',
  },
  reasonBannerText: {
    flex: 1,
    fontSize: 12.5,
    fontWeight: '800',
  },
  copy: {
    fontSize: 13,
    lineHeight: 19,
    color: teacherColors.inkSecondary,
  },
  pipelineStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: 10,
    borderRadius: 12,
    backgroundColor: teacherColors.canvas,
    borderWidth: 1,
    borderColor: teacherColors.border,
  },
  pipelineStep: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
  },
  pipelineStepDone: {
    backgroundColor: teacherColors.successSoft,
  },
  pipelineStepText: {
    fontSize: 11,
    fontWeight: '700',
    color: teacherColors.inkSecondary,
  },
  accuracyGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  accuracyCell: {
    flex: 1,
    minWidth: 150,
    padding: 12,
    borderRadius: 12,
    backgroundColor: teacherColors.surfaceWarm,
    borderWidth: 1,
    borderColor: teacherColors.border,
  },
  accuracyLabel: {
    fontSize: 11,
    fontWeight: '700',
    color: teacherColors.inkMuted,
  },
  accuracyValue: {
    fontSize: 14,
    fontWeight: '800',
    color: teacherColors.ink,
    marginTop: 4,
    fontVariant: ['tabular-nums'],
  },
  outcomeBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    padding: 11,
    borderRadius: 11,
    backgroundColor: teacherColors.primarySoft,
    borderWidth: 1,
    borderColor: teacherColors.primaryBorder,
  },
  outcomeText: {
    flex: 1,
    fontSize: 12,
    fontWeight: '600',
    color: teacherColors.ink,
  },
  explanationBox: {
    padding: 12,
    borderRadius: 12,
    backgroundColor: teacherColors.canvas,
    borderWidth: 1,
    borderColor: teacherColors.border,
    gap: 4,
  },
  explanationLabel: {
    fontSize: 10,
    fontWeight: '800',
    color: teacherColors.primary,
    letterSpacing: 0.4,
  },
  generatorRow: {
    gap: 8,
  },
  aiBtn: {
    minHeight: 46,
    paddingHorizontal: 16,
    paddingVertical: 11,
    borderRadius: 13,
    backgroundColor: teacherColors.ai,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  aiBtnText: {
    color: '#FFF',
    fontSize: 13,
    fontWeight: '800',
    textAlign: 'center',
  },
  primaryBtn: {
    minHeight: 46,
    paddingHorizontal: 16,
    paddingVertical: 11,
    borderRadius: 13,
    backgroundColor: teacherColors.primary,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  primaryBtnText: {
    color: '#FFF',
    fontSize: 13,
    fontWeight: '800',
    textAlign: 'center',
  },
  secondaryBtn: {
    minHeight: 44,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 12,
    backgroundColor: teacherColors.primarySoft,
    borderWidth: 1,
    borderColor: teacherColors.primaryBorder,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
  },
  secondaryBtnText: {
    color: teacherColors.primary,
    fontSize: 13,
    fontWeight: '800',
    textAlign: 'center',
  },
  draftCard: {
    padding: 14,
    borderRadius: 15,
    backgroundColor: teacherColors.canvas,
    borderWidth: 1,
    borderColor: teacherColors.border,
    gap: 10,
  },
  draftHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    flexWrap: 'wrap',
  },
  draftTitle: {
    fontSize: 14,
    fontWeight: '800',
    color: teacherColors.ink,
    flex: 1,
  },
  draftQuestName: {
    fontSize: 13,
    fontWeight: '700',
    color: teacherColors.primary,
  },
  problemBox: {
    padding: 12,
    borderRadius: 11,
    backgroundColor: teacherColors.surface,
    borderWidth: 1,
    borderColor: teacherColors.border,
  },
  problemText: {
    fontSize: 13,
    lineHeight: 20,
    color: teacherColors.ink,
  },
  svgWrap: {
    height: 220,
    padding: 10,
    borderRadius: 12,
    backgroundColor: teacherColors.surface,
    borderWidth: 1,
    borderColor: teacherColors.border,
  },
  stepsList: {
    gap: 7,
  },
  stepRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 9,
    padding: 10,
    borderRadius: 10,
    backgroundColor: teacherColors.surface,
    borderWidth: 1,
    borderColor: teacherColors.border,
  },
  stepNumBadge: {
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: teacherColors.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepNumText: {
    fontSize: 11,
    fontWeight: '800',
    color: teacherColors.primary,
  },
  stepInstruction: {
    fontSize: 12,
    fontWeight: '700',
    color: teacherColors.ink,
  },
  stepExpected: {
    fontSize: 12,
    color: teacherColors.inkSecondary,
    marginTop: 2,
  },
  ragMetaText: {
    fontSize: 11,
    color: teacherColors.inkMuted,
  },
  draftActionRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  approveBtn: {
    flex: 1,
    minWidth: 120,
    minHeight: 42,
    paddingHorizontal: 12,
    borderRadius: 11,
    backgroundColor: teacherColors.success,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  approveBtnText: {
    color: '#FFF',
    fontSize: 12,
    fontWeight: '800',
  },
  editOutlineBtn: {
    minHeight: 42,
    paddingHorizontal: 14,
    borderRadius: 11,
    backgroundColor: teacherColors.surface,
    borderWidth: 1,
    borderColor: teacherColors.primaryBorder,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
  },
  editOutlineBtnText: {
    color: teacherColors.primary,
    fontSize: 12,
    fontWeight: '800',
  },
  rejectOutlineBtn: {
    minHeight: 42,
    paddingHorizontal: 14,
    borderRadius: 11,
    backgroundColor: teacherColors.dangerSoft,
    borderWidth: 1,
    borderColor: teacherColors.dangerBorder,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
  },
  rejectOutlineBtnText: {
    color: teacherColors.danger,
    fontSize: 12,
    fontWeight: '800',
  },
  releaseBtn: {
    minHeight: 48,
    paddingHorizontal: 16,
    borderRadius: 13,
    backgroundColor: teacherColors.success,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  releaseBtnText: {
    color: '#FFF',
    fontSize: 14,
    fontWeight: '800',
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(61, 34, 48, 0.52)',
    justifyContent: 'center',
    padding: 18,
  },
  modalCard: {
    width: '100%',
    maxWidth: 500,
    alignSelf: 'center',
    backgroundColor: teacherColors.surface,
    borderRadius: 22,
    padding: 20,
    borderWidth: 1,
    borderColor: teacherColors.border,
    gap: 14,
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 12,
  },
  choiceItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 13,
    borderRadius: 12,
    backgroundColor: teacherColors.canvas,
    borderWidth: 1,
    borderColor: teacherColors.border,
  },
  choiceItemText: {
    fontSize: 13,
    fontWeight: '700',
    color: teacherColors.ink,
    flex: 1,
  },
  fieldLabel: {
    fontSize: 12,
    fontWeight: '800',
    color: teacherColors.ink,
    marginBottom: 5,
  },
  input: {
    minHeight: 46,
    textAlignVertical: 'top',
    paddingHorizontal: 13,
    paddingVertical: 11,
    backgroundColor: teacherColors.canvas,
    borderWidth: 1,
    borderColor: teacherColors.border,
    borderRadius: 12,
    color: teacherColors.ink,
    fontSize: 14,
  },
  editorStepCard: {
    padding: 13,
    borderRadius: 14,
    backgroundColor: teacherColors.surfaceWarm,
    borderWidth: 1,
    borderColor: teacherColors.border,
    gap: 8,
  },
  editorStepHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: 8,
  },
  stepTypeChip: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 8,
    backgroundColor: teacherColors.surface,
    borderWidth: 1,
    borderColor: teacherColors.border,
  },
  stepTypeChipActive: {
    backgroundColor: teacherColors.primary,
    borderColor: teacherColors.primary,
  },
  stepTypeChipText: {
    fontSize: 11,
    fontWeight: '700',
    color: teacherColors.inkSecondary,
  },
});
