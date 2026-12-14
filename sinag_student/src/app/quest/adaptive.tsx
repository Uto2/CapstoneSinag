import React, { useCallback, useEffect, useRef, useState } from 'react';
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
import AssessmentCalculator from '../../components/visual/AssessmentCalculator';
import MathEngineView from '../../components/visual/MathEngineView';
import ScratchpadModal from '../../components/ScratchpadModal';
import StepCard from '../../components/quest/StepCard';
import { distinctInstruction } from '../../lib/questionPrompt';
import api from '../../lib/api';
import { pendingActivityRoute } from '../../lib/pendingActivity';
import { subscribeOfflineChanges } from '../../lib/offlineSignals';
import { loadAdaptiveRun, reserveQuestEvent, saveAdaptiveCheckpoint } from '../../lib/offlineLearning';
import { submitSavedAnswer, queuedAttemptEvents, syncQueue } from '../../lib/offlineSync';
import { newSubmissionEvent } from '../../lib/submissionEvent';
import { sessionScope, matchesSession } from '../../lib/sessionScope';
import { localGradeStep } from '../../lib/adaptive/localGrader';
import { AdaptivePack, advancePack } from '../../lib/adaptive/adaptivePack';
import {
  Card,
  ChunkyButton,
  Screen,
  StatusBanner,
  colors,
  radius,
  shadows,
  space,
  typography,
} from '../../../../sinag_shared/ui';

export default function AdaptiveQuest() {
  const { questId, completionItemId, assignmentId, topicSessionId, practice } = useLocalSearchParams<{
    questId: string;
    completionItemId?: string;
    assignmentId?: string;
    topicSessionId?: string;
    practice?: string;
  }>();
  const router = useRouter();
  const context = { questId, completionItemId, assignmentId, practice: practice === '1' };

  const [pack, setPack] = useState<AdaptivePack | null>(null);
  const [run, setRun] = useState<any>(null);
  const [answer, setAnswer] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);
  const [pending, setPending] = useState(false);
  const [scratch, setScratch] = useState(false);

  const guard = useRef(false);
  const mounted = useRef(true);
  const isOfflineRef = useRef(false);
  const owner = useRef(sessionScope());
  const valid = () =>
    mounted.current && !!owner.current.owner && matchesSession(owner.current.owner, owner.current.epoch);

  const load = useCallback(async () => {
    setBusy(true);
    setError('');
    try {
      const scope = sessionScope();
      if (!scope.owner) throw new Error('Sign in first.');
      owner.current = scope;
      await syncQueue(api, scope.owner);
      if (!valid()) return;

      const loaded = await loadAdaptiveRun(api, context);
      if (!valid()) return;

      const queued = await queuedAttemptEvents(loaded.run.attempt_id);
      if (!valid()) return;

      if (!loaded.offline && loaded.run.expired && queued.length === 0) {
        await api.post(`/quests/${questId}/finalize/`, { attempt_id: loaded.run.attempt_id });
        if (!valid()) return;
        router.replace({
          pathname: '/quest/victory',
          params: { questId, attemptId: loaded.run.attempt_id, completionItemId },
        } as any);
        return;
      }

      isOfflineRef.current = Boolean(loaded.offline);
      setPack(loaded.pack);
      setRun(loaded.run);
      setPending(
        queued.some(
          (q) =>
            q.status !== 'pending' ||
            !loaded.offline ||
            !loaded.pack.state.provisional_event_ids?.includes(q.event_id),
        ),
      );

      if (loaded.run.state === 'finalized') {
        if (topicSessionId) { router.replace({ pathname: '/quest/topic', params: { sessionId: topicSessionId, completed: '1' } } as any); return; }
        router.replace({
          pathname: '/quest/victory',
          params: { questId, attemptId: loaded.run.attempt_id, completionItemId },
        } as any);
      }

      setNotice(
        queued.length
          ? 'Saved answers need synchronization before continuing.'
          : loaded.offline
          ? 'Offline provisional feedback · Mastery and rewards require server confirmation.'
          : '',
      );
    } catch (e: any) {
      const pendingRoute = pendingActivityRoute(e);
      if (valid() && pendingRoute) { router.replace(pendingRoute as any); return; }
      if (valid()) setError(e.message || 'Unable to load adaptive activity.');
    } finally {
      if (valid()) setBusy(false);
    }
  }, [questId, completionItemId, assignmentId, topicSessionId, practice]);

  useEffect(() => {
    mounted.current = true;
    void load();
    return () => {
      mounted.current = false;
    };
  }, [load]);

  useEffect(
    () =>
      subscribeOfflineChanges((change) => {
        if (change.kind === 'sync' && change.owner === owner.current.owner && valid() && !guard.current) {
          void load();
        }
      }),
    [load],
  );

  const step = pack?.steps.find((s) => s.id === pack.state.next_step_id);

  const submit = async () => {
    if (guard.current || !pack || !run || !step || !answer.trim() || pending) return;
    guard.current = true;
    setBusy(true);
    setError('');

    try {
      const canUseFastOnline =
        !isOfflineRef.current &&
        run.origin !== 'offline_started' &&
        Array.isArray(run.event_ids) &&
        run.event_ids.length > 0;
      const event = canUseFastOnline
        ? { ...newSubmissionEvent(run.event_ids), content_version: run.content_version }
        : await reserveQuestEvent(context, run.event_ids, run.content_version);
      if (!valid()) return;

      // Avoid running 20,000-iteration PBKDF2 local grading on the JS thread when online:
      // the server grades authoritatively, so only compute local provisional grades if offline.
      let provisional: boolean | null = isOfflineRef.current
        ? await localGradeStep(answer, step, pack.mode)
        : null;
      if (!valid()) return;

      const response = await submitSavedAnswer(api, {
        ...event,
        attempt_id: run.attempt_id,
        step_id: step.id,
        completion_item_id: completionItemId,
        assignment_id: assignmentId,
        answer,
        client_provisional: { is_correct: provisional, pack_version: pack.pack_version },
      });

      if (!valid()) return;

      if (response.data?.offline) {
        isOfflineRef.current = true;
        if (provisional === null) {
          provisional = await localGradeStep(answer, step, pack.mode);
          if (!valid()) return;
        }
        if (provisional !== null) {
          const next = advancePack(pack, step.id, provisional);
          next.state.provisional_event_ids = [...(pack.state.provisional_event_ids || []), event.event_id];
          await saveAdaptiveCheckpoint(context, next);
          if (!valid()) return;
          setPack(next);
        }
        setPending(provisional === null);
        setAnswer('');
        setNotice(
          provisional === null
            ? 'Answer saved on device. Grading requires server connection.'
            : 'Answer saved! +XP and mastery will sync once online.',
        );
      } else {
        setNotice(
          response.data.revoked_content
            ? 'This question was updated. Advancing without affecting your score.'
            : response.data.is_correct
            ? 'Correct answer! Advancing your adaptive quest.'
            : 'Answer recorded. Let’s keep working through the questions!',
        );
        setAnswer('');
        if (response.data?.completion?.quest_complete) {
          if (topicSessionId) { router.replace({ pathname: '/quest/topic', params: { sessionId: topicSessionId, completed: '1' } } as any); return; }
          router.replace({
            pathname: '/quest/victory',
            params: { questId, attemptId: run.attempt_id, completionItemId },
          } as any);
          return;
        }
        const serverAdaptive = response.data?.adaptive;
        const nextStepId = serverAdaptive?.next_step_id;
        if (nextStepId && pack.steps.some((s) => s.id === nextStepId)) {
          let nextPack: AdaptivePack;
          try {
            nextPack = advancePack(pack, step.id, Boolean(response.data.is_correct));
          } catch {
            nextPack = JSON.parse(JSON.stringify(pack));
          }
          nextPack.state = {
            ...nextPack.state,
            tier: serverAdaptive.tier ?? nextPack.state.tier,
            tier_path: serverAdaptive.tier_path ?? nextPack.state.tier_path,
            next_step_id: nextStepId,
            terminal_reason: serverAdaptive.terminal_reason ?? nextPack.state.terminal_reason,
            micro_scores: serverAdaptive.micro_skill_probabilities ?? nextPack.state.micro_scores,
          };
          if (Array.isArray(serverAdaptive.served_step_ids)) {
            nextPack.served_step_ids = serverAdaptive.served_step_ids;
          }
          setPack(nextPack);
          void saveAdaptiveCheckpoint(context, nextPack).catch(() => undefined);
        } else {
          await load();
        }
      }
    } catch (e: any) {
      if (valid()) {
        setError(e.message || 'Submission failed. Please try again.');
        setPending(true);
      }
    } finally {
      guard.current = false;
      if (valid()) setBusy(false);
    }
  };

  const answeredCount = pack?.state?.served_direct ?? 0;
  const totalTarget = Math.max(pack?.steps?.length || 6, answeredCount + 1);
  const progressPct = Math.min(100, Math.max(10, Math.round(((answeredCount + 1) / totalTarget) * 100)));
  const tierLabel = pack?.state?.tier ? pack.state.tier.toUpperCase() : 'ADAPTIVE';

  return (
    <Screen scrollable={false}>
      {/* 1. Header Row: Save & leave button, progress indicator, scratchpad button */}
      <View style={styles.headerCard}>
        <View style={styles.headerTopRow}>
          <TouchableOpacity
            accessibilityRole="button"
            accessibilityLabel="Leave quiz and keep submitted progress"
            disabled={busy || pending}
            onPress={() => topicSessionId ? router.replace('/(tabs)/skill-tree') : router.back()}
            style={styles.backButton}
          >
            <Feather name="arrow-left" size={18} color={colors.ink} />
            <Text style={styles.backButtonText}>Back</Text>
          </TouchableOpacity>

          <View style={styles.tierPill}>
            <MaterialIcons name="auto-awesome" size={15} color={colors.action} />
            <Text style={styles.tierPillText}>{tierLabel} TIER</Text>
          </View>

          <TouchableOpacity
            accessibilityRole="button"
            accessibilityLabel="Open scratchpad and drawing tools"
            onPress={() => setScratch(true)}
            style={styles.scratchButton}
          >
            <Feather name="edit-3" size={16} color={colors.surfaceWhite} />
            <Text style={styles.scratchButtonText}>Scratchpad</Text>
          </TouchableOpacity>
        </View>

        {/* Progress Bar & Counter */}
        <View style={styles.progressContainer}>
          <View style={styles.progressBarTrack}>
            <View style={[styles.progressBarFill, { width: `${progressPct}%` }]} />
          </View>
          <View style={styles.progressLabelRow}>
            <Text style={styles.progressSubLabel}>Adaptive practice</Text>
            <Text style={styles.progressCountLabel}>
              Question {answeredCount + 1}
              {(pack?.state as any)?.config?.max_items ? ` of up to ${(pack?.state as any).config.max_items}` : ''}
            </Text>
          </View>
        </View>
      </View>

      <ScrollView
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.scrollContent}
      >
        {/* Status / Notice Banner */}
        {!!notice && (
          <StatusBanner
            type="info"
            title={notice}
            onDismiss={() => setNotice('')}
            style={{ marginBottom: space.xs }}
          />
        )}

        {/* Error Alert */}
        {!!error && (
          <StatusBanner
            type="error"
            title={error}
            actionLabel="Retry"
            onAction={load}
            style={{ marginBottom: space.xs }}
          />
        )}

        {busy && (
          <View style={styles.busyBox}>
            <ActivityIndicator size="small" color={colors.brand} />
          </View>
        )}

        {/* Problem Card */}
        {step && !pending && (
          <View style={styles.stepContainer}>
            <Card variant="elevated" style={styles.problemCard}>
              <View style={styles.problemPromptHeader}>
                <Text style={styles.problemEyebrow}>QUESTION PROMPT</Text>
                <TouchableOpacity
                  accessibilityRole="button"
                  onPress={() => setScratch(true)}
                  style={styles.scratchInlineBtn}
                >
                  <MaterialIcons name="architecture" size={15} color={colors.brand} />
                  <Text style={styles.scratchInlineText}>Drawing Tools</Text>
                </TouchableOpacity>
              </View>

              <Text style={styles.problemText}>{step.problem_text}</Text>

              {!!distinctInstruction(step.problem_text, step.instruction) && (
                <Text style={styles.instructionText}>{distinctInstruction(step.problem_text, step.instruction)}</Text>
              )}
            </Card>

            {/* Answer Choices or Input */}
            <StepCard
              step={step}
              answer={answer}
              onChange={setAnswer}
              disabled={busy}
            />

            {/* Submit Button */}
            <ChunkyButton
              title="Submit Answer"
              variant="primary"
              size="lg"
              fullWidth
              icon="check-circle"
              disabled={busy || !answer.trim()}
              loading={busy}
              onPress={submit}
              style={styles.submitBtn}
            />
          </View>
        )}

        {/* Sync / Refresh Card when pending or waiting */}
        {(pending || (!step && !busy)) && (
          <Card style={styles.syncCard}>
            <Feather name="refresh-cw" size={32} color={colors.brand} />
            <Text style={styles.syncTitle}>
              {pending
                ? 'Saved response waiting for server confirmation'
                : 'Adaptive run completed or needs refresh'}
            </Text>
            <Text style={styles.syncDesc}>
              Tap below to synchronize your saved progress with the server and advance your quest.
            </Text>
            <ChunkyButton
              title="Synchronize & Continue"
              variant="brand"
              size="md"
              icon="refresh-cw"
              disabled={busy}
              loading={busy}
              onPress={load}
              style={{ marginTop: space.sm }}
            />
          </Card>
        )}
      </ScrollView>

      {/* Floating Visual Calculator & Scratchpad */}
      <AssessmentCalculator
        questId={questId}
        attemptId={run?.attempt_id || ''}
        policy={pack?.workspace_policy}
      />
      <MathEngineView
        stepKey={JSON.stringify([owner.current.owner, run?.attempt_id, step?.id])}
        config={step?.widget_config}
        value={answer}
        onChange={setAnswer}
        readOnly={busy || pending}
        visible={Boolean(step && step.step_type === 'widget' && !pending)}
      />
      <ScratchpadModal
        question={[step?.problem_text, step?.instruction].filter(Boolean).join('\n')}
        visible={scratch}
        onClose={() => setScratch(false)}
        ownerId={owner.current.owner || ''}
        attemptId={run?.attempt_id || ''}
        stepId={step?.id || ''}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  headerCard: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1.5,
    borderColor: colors.line,
    borderBottomWidth: 3.5,
    borderBottomColor: colors.lineStrong,
    padding: space.sm,
    marginHorizontal: 2,
    marginBottom: space.xs,
    ...shadows.sm,
  },
  headerTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: space.xs,
    marginBottom: space.sm,
  },
  backButton: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 6,
    paddingHorizontal: space.sm,
    borderRadius: radius.md,
    backgroundColor: colors.surfaceWhite,
    borderWidth: 1.5,
    borderColor: colors.line,
    gap: 4,
  },
  backButtonText: {
    ...typography.label,
    fontSize: 12,
    color: colors.ink,
  },
  tierPill: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 5,
    paddingHorizontal: space.sm,
    borderRadius: radius.full,
    backgroundColor: colors.goldSoft,
    borderWidth: 1,
    borderColor: colors.goldLight,
    gap: 4,
  },
  tierPillText: {
    ...typography.caption,
    fontSize: 11,
    fontWeight: '800',
    color: colors.action,
  },
  scratchButton: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 6,
    paddingHorizontal: space.sm,
    borderRadius: radius.md,
    backgroundColor: colors.brand,
    gap: 5,
  },
  scratchButtonText: {
    ...typography.label,
    fontSize: 12,
    color: colors.surfaceWhite,
  },
  progressContainer: {
    gap: 5,
  },
  progressBarTrack: {
    height: 8,
    borderRadius: 4,
    backgroundColor: '#EFE7D8',
    overflow: 'hidden',
  },
  progressBarFill: {
    height: '100%',
    backgroundColor: colors.action,
    borderRadius: 4,
  },
  progressLabelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  progressSubLabel: {
    ...typography.caption,
    fontSize: 11,
    fontWeight: '800',
    color: colors.muted,
    textTransform: 'uppercase',
  },
  progressCountLabel: {
    ...typography.caption,
    fontSize: 11,
    fontWeight: '800',
    color: colors.ink,
    ...typography.tabular,
  },
  scrollContent: {
    paddingVertical: space.xs,
    paddingBottom: space.huge,
    gap: space.sm,
  },
  busyBox: {
    paddingVertical: space.xs,
    alignItems: 'center',
  },
  stepContainer: {
    gap: space.sm,
  },
  problemCard: {
    backgroundColor: colors.surface,
    padding: space.md,
  },
  problemPromptHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: space.xs,
  },
  problemEyebrow: {
    ...typography.caption,
    fontSize: 11,
    fontWeight: '800',
    color: colors.muted,
    letterSpacing: 0.8,
  },
  scratchInlineBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingVertical: 3,
    paddingHorizontal: 8,
    borderRadius: radius.sm,
    backgroundColor: colors.brandSoft,
    borderWidth: 1,
    borderColor: '#FBCFE8',
  },
  scratchInlineText: {
    ...typography.caption,
    fontSize: 11,
    fontWeight: '700',
    color: colors.brand,
  },
  problemText: {
    ...typography.title,
    fontSize: 19,
    lineHeight: 26,
    color: colors.ink,
  },
  instructionText: {
    ...typography.bodySm,
    color: colors.inkSecondary,
    marginTop: space.xs,
    lineHeight: 20,
  },
  submitBtn: {
    marginTop: space.xs,
  },
  syncCard: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: space.xl,
    paddingHorizontal: space.md,
    gap: space.xs,
  },
  syncTitle: {
    ...typography.heading,
    fontSize: 16,
    color: colors.ink,
    textAlign: 'center',
  },
  syncDesc: {
    ...typography.bodySm,
    color: colors.muted,
    textAlign: 'center',
  },
});
