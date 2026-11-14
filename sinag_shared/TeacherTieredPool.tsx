import React, { useEffect, useRef, useState } from 'react';
import { View, Text, Pressable, TextInput, ActivityIndicator } from 'react-native';
import { randomUUID } from 'expo-crypto';
import type { TeacherApi } from './teacherApi';
import { formatTeacherError } from './TeacherMarkdownPreview';
import { teacherColors } from './teacherTheme';

export default function TeacherTieredPool({
  api,
  ownerId,
  classId,
  skillId,
  moduleId,
  onReview,
  onVisualModeInvalidated,
}: {
  api: TeacherApi;
  ownerId: string;
  classId: string;
  skillId: string | null;
  moduleId?: string;
  onReview: () => void;
  onVisualModeInvalidated?: (invalidatedMode: string, message: string) => void;
}) {
  const [options, setOptions] = useState<any>(null);
  const [mode, setMode] = useState('none');
  const [count, setCount] = useState(3);
  const [focus, setFocus] = useState('');
  const [job, setJob] = useState<any>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [showMicroSkills, setShowMicroSkills] = useState(false);
  const [showAllModes, setShowAllModes] = useState(false);

  const generation = useRef(0);
  const request = useRef<{ key: string; id: string } | null>(null);
  const scopeRef = useRef('');
  const modeRef = useRef('none');

  const updateMode = (nextMode: string) => {
    modeRef.current = nextMode;
    setMode(nextMode);
  };

  useEffect(() => {
    const ticket = ++generation.current;
    const nextScope = `${ownerId}:${classId}`;
    const scopeChanged = scopeRef.current !== nextScope;
    scopeRef.current = nextScope;

    const priorMode = scopeChanged ? 'none' : modeRef.current;
    if (scopeChanged) {
      updateMode('none');
      setCount(3);
      setFocus('');
    }
    setOptions(null);
    setJob(null);
    setError('');
    setNotice('');
    setBusy(false);
    setShowMicroSkills(false);
    setShowAllModes(false);
    request.current = null;
    if (!skillId) return;
    api
      .get('/teacher/tiered-pools/', { params: { class_id: classId, skill_id: skillId } })
      .then(({ data }) => {
        if (generation.current === ticket) {
          setOptions(data);
          const mappedModes: string[] = Array.isArray(data.visual_modes) ? data.visual_modes : [];
          const acceptedModes = mappedModes.length > 0 ? ['none', 'auto', ...mappedModes] : ['none'];
          if (priorMode !== 'none' && !acceptedModes.includes(priorMode)) {
            const label = priorMode === 'auto' ? 'Choose from mapped modes' : priorMode.replaceAll('_', ' ');
            const resetMsg = `Visual mode was reset to Plain text / MCQ because "${label}" is not supported for the newly selected topic.`;
            updateMode('none');
            setNotice(resetMsg);
            onVisualModeInvalidated?.(priorMode, resetMsg);
          }
          setJob(
            data.jobs?.find((j: any) => ['queued', 'running'].includes(j.status)) ||
              data.jobs?.[0] ||
              null
          );
        }
      })
      .catch(e => {
        if (generation.current === ticket) {
          setError(formatTeacherError(e, 'Could not load adaptive topics.'));
        }
      });
    return () => {
      generation.current++;
    };
  }, [api, ownerId, classId, skillId]);

  useEffect(() => {
    if (!job?.job_id || !['queued', 'running'].includes(job.status)) return;
    let active = true;
    let timer: ReturnType<typeof setTimeout>;
    const ticket = generation.current;
    const poll = async () => {
      try {
        const { data } = await api.get(`/teacher/tiered-pools/${job.job_id}/`);
        if (active && ticket === generation.current) {
          setJob(data);
          setError('');
        }
      } catch (e) {
        if (active && ticket === generation.current) {
          setError(
            formatTeacherError(e, 'Job status unavailable; your request may still be queued.')
          );
        }
      } finally {
        if (active && ticket === generation.current) timer = setTimeout(poll, 5000);
      }
    };
    timer = setTimeout(poll, 1500);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [api, job?.job_id, job?.status]);

  const submit = async () => {
    if (!skillId || busy) return;
    const ticket = generation.current;
    const body = {
      class_id: classId,
      skill_id: skillId,
      module_id: moduleId,
      per_tier: count,
      visual_mode: mode,
      focus_context: focus,
    };
    const key = JSON.stringify(body);
    if (request.current?.key !== key) request.current = { key, id: randomUUID() };
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const { data } = await api.post('/teacher/tiered-pools/', {
        ...body,
        request_id: request.current.id,
      });
      if (ticket === generation.current) setJob(data);
    } catch (e) {
      if (ticket === generation.current) {
        setError(formatTeacherError(e, 'Could not confirm the request. Retry keeps the same request ID.'));
      }
    } finally {
      if (ticket === generation.current) setBusy(false);
    }
  };

  const cancelQueued = async () => {
    if (busy || job?.status !== 'queued') return;
    const ticket = generation.current;
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const res = await api.post(`/teacher/tiered-pools/${job.job_id}/`, { action: 'cancel' });
      if (ticket === generation.current) {
        if (res?.data?.status && res.data.status !== 'cancelled') {
          setJob(res.data);
          setError('Cancellation was not confirmed because this request is no longer queued.');
        } else {
          request.current = null;
          setJob(null);
          setError('');
          setNotice('Request cancelled. You can edit your settings.');
        }
      }
    } catch (e: any) {
      if (ticket === generation.current) {
        if (e?.response?.data?.job) {
          setJob(e.response.data.job);
        }
        setError(
          formatTeacherError(e, 'Cancellation was not confirmed. Your existing request is retained.')
        );
      }
    } finally {
      if (ticket === generation.current) setBusy(false);
    }
  };
  const pending = busy || ['queued', 'running'].includes(job?.status);
  const mappedVisualModes: string[] = Array.isArray(options?.visual_modes) ? options.visual_modes : [];
  const acceptedModes = mappedVisualModes.length > 0 ? ['none', 'auto', ...mappedVisualModes] : ['none'];
  const suggestedMode = mappedVisualModes[0] || 'none';
  const suggestedModeLabel =
    suggestedMode === 'none'
      ? 'Plain text / MCQ (only mode accepted for this topic)'
      : `${suggestedMode.replaceAll('_', ' ')} (or "Choose from mapped modes")`;
  const visibleModes =
    mappedVisualModes.length <= 2 || showAllModes
      ? acceptedModes
      : Array.from(new Set(['none', 'auto', suggestedMode, mode].filter((m) => acceptedModes.includes(m))));

  return (
    <View style={styles.container}>
      {/* How It Works Header Banner */}
      <View style={styles.bannerCard}>
        <View style={styles.bannerTopRow}>
          <Text style={styles.bannerTitle}>Adaptive tiered pool (BKT Studio)</Text>
          <View style={styles.workflowPill}>
            <Text style={styles.workflowPillText}>1. Configure → 2. Generate → 3. Review Queue</Text>
          </View>
        </View>
        <Text style={styles.bannerSub}>
          Generates Easy, Medium, and Hard problem tiers (1 direct question + up to 6 guided BKT scaffolds per problem). Drafts stay private in your AI Review Queue until you review and approve them.
        </Text>
      </View>

      {!skillId ? (
        <View style={styles.selectPromptCard}>
          <Text style={styles.selectPromptTitle}>Step 1: Select a curriculum skill above</Text>
          <Text style={styles.selectPromptSub}>
            Choose a DepEd curriculum topic in Step 2 above to configure pool size, visual modes, and AI generation.
          </Text>
        </View>
      ) : !options && !error ? (
        <View style={styles.loadingCard}>
          <ActivityIndicator color={teacherColors.primary || '#7A304A'} />
          <Text style={styles.loadingText}>Loading micro-skills and visual modes for this topic…</Text>
        </View>
      ) : null}

      {options && (
        <View style={styles.configCard}>
          {/* Mapped Micro-Skills Summary with Expandable Details */}
          <View style={styles.microSkillBox}>
            <View style={styles.microSkillHeaderRow}>
              <View style={{ flex: 1 }}>
                <Text style={styles.sectionLabel}>
                  MAPPED DEPED MICRO-SKILLS ({options.micro_skills.length})
                </Text>
                <Text style={styles.microSkillCount}>
                  Active micro-skills: {options.micro_skills.length}
                </Text>
              </View>
              {options.micro_skills.length > 0 && (
                <Pressable
                  accessibilityRole="button"
                  onPress={() => setShowMicroSkills((prev) => !prev)}
                  style={styles.expandDetailsBtn}
                >
                  <Text style={styles.expandDetailsBtnText}>
                    {showMicroSkills ? 'Hide details' : 'Show details'}
                  </Text>
                </Pressable>
              )}
            </View>
            {showMicroSkills && options.micro_skills.length > 0 && (
              <View style={styles.chipWrap}>
                {options.micro_skills.map((ms: any, idx: number) => (
                  <View key={ms.code || idx} style={styles.microSkillPill}>
                    <Text style={styles.microSkillPillText}>
                      {ms.code ? `${ms.code} · ` : ''}
                      {ms.name || ms.code || `Micro-skill ${idx + 1}`}
                    </Text>
                  </View>
                ))}
              </View>
            )}
          </View>

          {/* Step A: Problems Per Tier */}
          <View style={styles.stepSection}>
            <Text style={styles.sectionLabel}>STEP A · PROBLEMS PER TIER (EASY, MEDIUM, HARD)</Text>
            <Text style={styles.helperText}>
              Choose how many problems to generate inside each difficulty tier:
            </Text>
            <View style={styles.chipWrap}>
              {[1, 2, 3, 4, 5].map(n => {
                const selected = count === n;
                return (
                  <Pressable
                    key={n}
                    disabled={pending}
                    accessibilityRole="radio"
                    accessibilityState={{ selected }}
                    onPress={() => setCount(n)}
                    style={[
                      styles.numberChoiceBtn,
                      selected && styles.choiceBtnSelected,
                      pending && styles.disabledBtn,
                    ]}
                  >
                    <Text style={[styles.choiceBtnText, selected && styles.choiceBtnTextSelected]}>
                      {n}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
            <View style={styles.totalSummaryBar}>
              <Text style={styles.totalSummaryTitle}>
                {count} Easy + {count} Medium + {count} Hard = {count * 3} total problems.
              </Text>
              <Text style={styles.totalSummarySub}>
                A small pool may exhaust fresh evidence before mastery. (3 per tier = 9 problems recommended)
              </Text>
            </View>
          </View>

          {/* Step B: Visual Mode */}
          <View style={styles.stepSection}>
            <View style={styles.microSkillHeaderRow}>
              <View style={{ flex: 1 }}>
                <Text style={styles.sectionLabel}>STEP B · VISUAL MATH MODE</Text>
                <Text style={styles.suggestedModeText}>
                  Suggested mode: {suggestedModeLabel}
                </Text>
              </View>
              {mappedVisualModes.length > 2 && (
                <Pressable
                  accessibilityRole="button"
                  onPress={() => setShowAllModes((prev) => !prev)}
                  style={styles.expandDetailsBtn}
                >
                  <Text style={styles.expandDetailsBtnText}>
                    {showAllModes
                      ? 'Fewer modes'
                      : `All modes (${acceptedModes.length})`}
                  </Text>
                </Pressable>
              )}
            </View>
            <Text style={styles.helperText}>
              Only modes accepted by the backend for this topic are offered:
            </Text>
            <View style={styles.chipWrap}>
              {visibleModes.map((m: string) => {
                const selected = mode === m;
                const label =
                  m === 'none'
                    ? 'Plain text / MCQ'
                    : m === 'auto'
                    ? 'Choose from mapped modes'
                    : m.replaceAll('_', ' ');
                return (
                  <Pressable
                    key={m}
                    disabled={pending}
                    accessibilityRole="radio"
                    accessibilityState={{ selected }}
                    onPress={() => updateMode(m)}
                    style={[
                      styles.modeChoiceBtn,
                      selected && styles.choiceBtnSelected,
                      pending && styles.disabledBtn,
                    ]}
                  >
                    <Text style={[styles.choiceBtnText, selected && styles.choiceBtnTextSelected]}>
                      {label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </View>

          {/* Step C: Optional Teacher Focus */}
          <View style={styles.stepSection}>
            <Text style={styles.sectionLabel}>STEP C · OPTIONAL TEACHER FOCUS / CONTEXT</Text>
            <TextInput
              accessibilityLabel="Adaptive pool teacher focus"
              value={focus}
              onChangeText={setFocus}
              editable={!pending}
              maxLength={2000}
              multiline
              placeholder="e.g. Use real-world angle measurements from ramps, clocks, and roofs..."
              placeholderTextColor="#8C725A"
              style={[styles.focusInput, pending && styles.disabledBtn]}
            />
          </View>

          {/* Step D: Submit / Generate Button */}
          <View style={styles.stepSection}>
            <Text style={styles.sectionLabel}>STEP D · SUBMIT GENERATION REQUEST</Text>
            <Pressable
              disabled={pending || !options.micro_skills.length}
              onPress={submit}
              style={[
                styles.generatePrimaryBtn,
                (pending || !options.micro_skills.length) && styles.generatePrimaryBtnPending,
              ]}
            >
              <Text style={styles.generatePrimaryBtnText}>
                {busy
                  ? 'Queuing…'
                  : pending
                  ? job?.display_status === 'needs_attention'
                    ? 'Curriculum setup needs attention'
                    : job?.status === 'running'
                    ? 'Generating draft…'
                    : 'Request queued — waiting for worker'
                  : 'Generate tiered pool'}
              </Text>
            </Pressable>
          </View>
        </View>
      )}

      {/* Live Job Status Card & Next-Step Actions */}
      {job && (
        <View
          style={[
            styles.jobStatusCard,
            job.status === 'succeeded'
              ? styles.jobStatusSuccess
              : job.status === 'failed'
              ? styles.jobStatusFailed
              : styles.jobStatusPending,
          ]}
        >
          <View style={styles.jobHeaderRow}>
            {['queued', 'running'].includes(job.status) && (
              <ActivityIndicator size="small" color="#6D28D9" />
            )}
            <Text accessibilityLiveRegion="polite" style={styles.jobStatusTitle}>
              Status: {(job.display_status || job.status).replaceAll('_', ' ')}. {job.message || ''}
            </Text>
          </View>

          {['queued', 'running'].includes(job.status) && (
            <Text style={styles.jobGuideText}>
              Your request is in the background queue. In local preview mode, run the local AI worker command to process queued jobs, Queued work can be cancelled below before changing settings. Running generation must finish first.
            </Text>
          )}

          {job.warnings?.length > 0 && (
            <Text style={styles.warningText}>
              {job.warnings.length} validation notes require teacher review.
            </Text>
          )}

          {job.status === 'succeeded' && (
            <View style={styles.succeededActionWrap}>
              <Text style={styles.succeededHintText}>
                Your adaptive tiered pool draft is ready! Open the AI Review Queue to inspect problems, edit answers, and approve it for your class.
              </Text>
              <Pressable onPress={onReview} style={styles.openQueuePrimaryBtn}>
                <Text style={styles.openQueuePrimaryBtnText}>Open AI Review Queue</Text>
              </Pressable>
            </View>
          )}

          {job.status === 'queued' && (
            <Pressable
              disabled={busy}
              accessibilityRole="button"
              accessibilityState={{ disabled: busy, busy }}
              onPress={cancelQueued}
              style={[styles.unlockSecondaryBtn, busy && styles.disabledBtn]}
            >
              <Text style={styles.unlockSecondaryBtnText}>
                Cancel queued request and edit settings
              </Text>
            </Pressable>
          )}

          {job.status === 'failed' && (
            <Pressable
              onPress={() => {
                request.current = null;
                setJob(null);
              }}
              style={styles.unlockSecondaryBtn}
            >
              <Text style={styles.unlockSecondaryBtnText}>Prepare a new request</Text>
            </Pressable>
          )}
        </View>
      )}

      {!!notice && (
        <View style={styles.noticeBox}>
          <Text
            accessibilityLiveRegion="polite"
            style={styles.noticeText}
          >
            {notice}
          </Text>
        </View>
      )}

      {!!error && (
        <View style={styles.errorBox}>
          <Text accessibilityRole="alert" style={styles.errorText}>
            {error}
          </Text>
        </View>
      )}
    </View>
  );
}

const styles = {
  container: {
    gap: 12,
    paddingVertical: 10,
  },
  bannerCard: {
    padding: 14,
    borderRadius: 14,
    backgroundColor: '#F5F3FF',
    borderWidth: 1.5,
    borderColor: '#DDD6FE',
    gap: 6,
  },
  bannerTopRow: {
    flexDirection: 'row' as const,
    flexWrap: 'wrap' as const,
    alignItems: 'center' as const,
    justifyContent: 'space-between' as const,
    gap: 6,
  },
  bannerTitle: {
    fontSize: 15,
    fontWeight: '900' as const,
    color: '#4C1D95',
  },
  workflowPill: {
    paddingHorizontal: 9,
    paddingVertical: 3,
    borderRadius: 999,
    backgroundColor: '#EDE9FE',
    borderWidth: 1,
    borderColor: '#C4B5FD',
  },
  workflowPillText: {
    fontSize: 10.5,
    fontWeight: '800' as const,
    color: '#5B21B6',
  },
  bannerSub: {
    fontSize: 12,
    lineHeight: 18,
    color: '#5B21B6',
  },
  selectPromptCard: {
    padding: 16,
    borderRadius: 14,
    backgroundColor: '#FFFBEB',
    borderWidth: 1.5,
    borderColor: '#FCD34D',
    gap: 4,
  },
  selectPromptTitle: {
    fontSize: 14,
    fontWeight: '900' as const,
    color: '#92400E',
  },
  selectPromptSub: {
    fontSize: 12,
    color: '#78350F',
    lineHeight: 17,
  },
  loadingCard: {
    padding: 18,
    borderRadius: 14,
    backgroundColor: '#FFFDF9',
    borderWidth: 1,
    borderColor: '#E6D5C3',
    alignItems: 'center' as const,
    gap: 8,
  },
  loadingText: {
    fontSize: 12,
    fontWeight: '700' as const,
    color: '#6E5A4F',
  },
  configCard: {
    padding: 14,
    borderRadius: 16,
    backgroundColor: '#FFFDF9',
    borderWidth: 1.5,
    borderColor: '#E6D5C3',
    gap: 14,
  },
  microSkillBox: {
    padding: 10,
    borderRadius: 12,
    backgroundColor: '#FFF8ED',
    borderWidth: 1,
    borderColor: '#EAD7B7',
    gap: 8,
  },
  microSkillHeaderRow: {
    flexDirection: 'row' as const,
    alignItems: 'center' as const,
    justifyContent: 'space-between' as const,
    gap: 8,
  },
  expandDetailsBtn: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
    backgroundColor: '#FFFDF8',
    borderWidth: 1,
    borderColor: '#D8C3A5',
  },
  expandDetailsBtnText: {
    fontSize: 11,
    fontWeight: '800' as const,
    color: '#7A304A',
  },
  sectionLabel: {
    fontSize: 11,
    fontWeight: '900' as const,
    color: '#7A304A',
    letterSpacing: 0.5,
  },
  microSkillCount: {
    fontSize: 12,
    fontWeight: '800' as const,
    color: teacherColors.ink || '#2B1B22',
    marginTop: 2,
  },
  suggestedModeText: {
    fontSize: 12,
    fontWeight: '700' as const,
    color: '#542E43',
    marginTop: 2,
  },
  chipWrap: {
    flexDirection: 'row' as const,
    flexWrap: 'wrap' as const,
    gap: 8,
    alignItems: 'center' as const,
  },
  microSkillPill: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
    backgroundColor: '#FFFDF8',
    borderWidth: 1,
    borderColor: '#D8C3A5',
  },
  microSkillPillText: {
    fontSize: 11,
    fontWeight: '800' as const,
    color: '#542E43',
  },
  stepSection: {
    gap: 8,
  },
  helperText: {
    fontSize: 12,
    color: '#6E5A4F',
  },
  numberChoiceBtn: {
    minWidth: 52,
    minHeight: 44,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 12,
    borderWidth: 1.5,
    borderColor: '#D5C4B7',
    backgroundColor: '#FFF9F0',
    alignItems: 'center' as const,
    justifyContent: 'center' as const,
  },
  modeChoiceBtn: {
    minHeight: 42,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 12,
    borderWidth: 1.5,
    borderColor: '#D5C4B7',
    backgroundColor: '#FFF9F0',
    alignItems: 'center' as const,
    justifyContent: 'center' as const,
  },
  choiceBtnSelected: {
    backgroundColor: '#7A304A',
    borderColor: '#7A304A',
  },
  choiceBtnText: {
    fontSize: 13,
    fontWeight: '800' as const,
    color: '#3D2230',
    textTransform: 'capitalize' as const,
  },
  choiceBtnTextSelected: {
    color: '#FFFFFF',
  },
  disabledBtn: {
    opacity: 0.55,
  },
  totalSummaryBar: {
    padding: 10,
    borderRadius: 10,
    backgroundColor: '#FEF3C7',
    borderWidth: 1,
    borderColor: '#F59E0B',
    gap: 2,
  },
  totalSummaryTitle: {
    fontSize: 12.5,
    fontWeight: '900' as const,
    color: '#92400E',
  },
  totalSummarySub: {
    fontSize: 11.5,
    color: '#78350F',
  },
  focusInput: {
    minHeight: 74,
    padding: 12,
    borderWidth: 1.5,
    borderColor: '#D5C4B7',
    borderRadius: 12,
    backgroundColor: '#FFF9F0',
    color: teacherColors.ink || '#2B1B22',
    fontSize: 13,
  },
  generatePrimaryBtn: {
    minHeight: 50,
    paddingVertical: 14,
    paddingHorizontal: 18,
    borderRadius: 14,
    backgroundColor: '#6D28D9',
    alignItems: 'center' as const,
    justifyContent: 'center' as const,
  },
  generatePrimaryBtnPending: {
    backgroundColor: '#8B5CF6',
  },
  generatePrimaryBtnText: {
    fontSize: 14,
    fontWeight: '900' as const,
    color: '#FFFFFF',
    textTransform: 'uppercase' as const,
    letterSpacing: 0.4,
  },
  jobStatusCard: {
    padding: 14,
    borderRadius: 14,
    borderWidth: 1.5,
    gap: 8,
  },
  jobStatusPending: {
    backgroundColor: '#F5F3FF',
    borderColor: '#C4B5FD',
  },
  jobStatusSuccess: {
    backgroundColor: '#ECFDF5',
    borderColor: '#6EE7B7',
  },
  jobStatusFailed: {
    backgroundColor: '#FFF1F2',
    borderColor: '#FDA4AF',
  },
  jobHeaderRow: {
    flexDirection: 'row' as const,
    alignItems: 'center' as const,
    gap: 8,
  },
  jobStatusTitle: {
    flex: 1,
    fontSize: 13,
    fontWeight: '900' as const,
    color: '#2B1B22',
  },
  jobGuideText: {
    fontSize: 12,
    color: '#5B21B6',
    lineHeight: 17,
  },
  warningText: {
    fontSize: 12,
    fontWeight: '800' as const,
    color: '#92400E',
  },
  succeededActionWrap: {
    gap: 8,
  },
  succeededHintText: {
    fontSize: 12,
    fontWeight: '700' as const,
    color: '#065F46',
    lineHeight: 17,
  },
  openQueuePrimaryBtn: {
    minHeight: 46,
    paddingVertical: 12,
    paddingHorizontal: 16,
    borderRadius: 12,
    backgroundColor: '#059669',
    alignItems: 'center' as const,
    justifyContent: 'center' as const,
  },
  openQueuePrimaryBtnText: {
    fontSize: 13.5,
    fontWeight: '900' as const,
    color: '#FFFFFF',
  },
  unlockSecondaryBtn: {
    flexDirection: 'row' as const,
    alignItems: 'center' as const,
    gap: 8,
    paddingVertical: 9,
    paddingHorizontal: 14,
    borderRadius: 10,
    backgroundColor: '#FFFFFF',
    borderWidth: 1.5,
    borderColor: '#7A304A',
    alignSelf: 'flex-start' as const,
  },
  unlockSecondaryBtnText: {
    fontSize: 12,
    fontWeight: '800' as const,
    color: '#7A304A',
  },
  noticeBox: {
    padding: 12,
    borderRadius: 12,
    backgroundColor: '#ECFDF5',
    borderWidth: 1,
    borderColor: '#6EE7B7',
  },
  noticeText: {
    fontSize: 12,
    fontWeight: '800' as const,
    color: '#065F46',
  },
  errorBox: {
    padding: 12,
    borderRadius: 12,
    backgroundColor: '#FFF1F2',
    borderWidth: 1,
    borderColor: '#FDA4AF',
  },
  errorText: {
    fontSize: 12,
    fontWeight: '800' as const,
    color: '#A12B38',
  },
};
