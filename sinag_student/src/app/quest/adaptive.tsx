import AssessmentCalculator from '../../components/visual/AssessmentCalculator';
import MathEngineView from '../../components/visual/MathEngineView';
import ScratchpadModal from '../../components/ScratchpadModal';
import { subscribeOfflineChanges } from '../../lib/offlineSignals';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { View, Text, ScrollView, TouchableOpacity, ActivityIndicator } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { MaterialIcons } from '@expo/vector-icons';
import StudentScreen from '../../components/StudentScreen';
import StepCard from '../../components/quest/StepCard';
import api from '../../lib/api';
import { loadAdaptiveRun, reserveQuestEvent, saveAdaptiveCheckpoint } from '../../lib/offlineLearning';
import { submitSavedAnswer, queuedAttemptEvents, syncQueue } from '../../lib/offlineSync';
import { sessionScope, matchesSession } from '../../lib/sessionScope';
import { localGradeStep } from '../../lib/adaptive/localGrader';
import { AdaptivePack, advancePack } from '../../lib/adaptive/adaptivePack';

export default function AdaptiveQuest() {
  const { questId, completionItemId, assignmentId } = useLocalSearchParams<{
    questId: string;
    completionItemId?: string;
    assignmentId?: string;
  }>();
  const router = useRouter();
  const context = { questId, completionItemId, assignmentId };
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
      setPack(loaded.pack);
      setRun(loaded.run);
      setPending(
        queued.some(
          q => q.status !== 'pending' || !loaded.offline || !loaded.pack.state.provisional_event_ids?.includes(q.event_id)
        )
      );
      if (loaded.run.state === 'finalized') {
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
          : 'Server-connected adaptive activity · Questions adjust to your real-time BKT mastery.'
      );
    } catch (e: any) {
      if (valid()) setError(e.message || 'Unable to load adaptive activity.');
    } finally {
      if (valid()) setBusy(false);
    }
  }, [questId, completionItemId, assignmentId]);

  useEffect(() => {
    mounted.current = true;
    void load();
    return () => {
      mounted.current = false;
    };
  }, [load]);

  useEffect(
    () =>
      subscribeOfflineChanges(change => {
        if (change.kind === 'sync' && change.owner === owner.current.owner && valid() && !guard.current) void load();
      }),
    [load]
  );

  const step = pack?.steps.find(s => s.id === pack.state.next_step_id);

  const submit = async () => {
    if (guard.current || !pack || !run || !step || !answer.trim() || pending) return;
    guard.current = true;
    setBusy(true);
    setError('');
    try {
      if (run.local_deadline !== null && Date.now() >= run.local_deadline)
        throw new Error('Time has expired. Reconnect to finalize this run.');
      const event = await reserveQuestEvent(context, run.event_ids, run.content_version);
      if (!valid()) return;
      const provisional = await localGradeStep(answer, step, pack.mode);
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
            ? 'Answer saved on device. Grading requires the server.'
            : 'Saved with provisional feedback. Mastery, XP and unlocks await server confirmation.'
        );
      } else {
        setNotice(
          response.data.revoked_content
            ? 'This question was withdrawn. Continuing without changing your score.'
            : response.data.is_correct
            ? 'Correct! Answer confirmed — advancing adaptive path.'
            : 'Answer recorded. Let’s work through the next adaptive step.'
        );
        setAnswer('');
        if (response.data?.completion?.quest_complete) {
          router.replace({
            pathname: '/quest/victory',
            params: { questId, attemptId: run.attempt_id, completionItemId },
          } as any);
          return;
        }
        await load();
      }
    } catch (e: any) {
      if (valid()) {
        setError(e.message || 'Submission failed. No credit confirmed.');
        setPending(true);
      }
    } finally {
      guard.current = false;
      if (valid()) setBusy(false);
    }
  };

  const tierLabel = pack?.state?.tier ? pack.state.tier.toUpperCase() : 'ADAPTIVE';
  const answeredCount = pack?.state?.served_direct ?? 0;
  const totalTarget = Math.max(pack?.steps?.length || 6, answeredCount + 1);
  const progressPct = Math.min(100, Math.max(10, Math.round(((answeredCount + 1) / totalTarget) * 100)));

  return (
    <StudentScreen className="flex-1 bg-light-card/95">
      {/* Top Header Card */}
      <View className="px-5 pt-4 pb-4 bg-light-card shadow-sm z-10 border border-light-border rounded-2xl mx-3.5 mt-2.5">
        <View className="flex-row items-center justify-between mb-3">
          <TouchableOpacity
            accessibilityRole="button"
            onPress={() => router.back()}
            className="flex-row items-center px-3 py-2 rounded-xl bg-light-soft border border-light-border"
          >
            <MaterialIcons name="arrow-back" size={18} color="#7A304A" />
            <Text className="text-light-heading font-bold text-xs ml-1.5">Save and leave</Text>
          </TouchableOpacity>

          <View className="flex-row items-center bg-amber-50 px-3 py-1.5 rounded-full border border-amber-300">
            <MaterialIcons name="auto-awesome" size={15} color="#b45309" />
            <Text className="text-amber-900 font-extrabold text-xs ml-1 tracking-wider">
              {tierLabel} TIER
            </Text>
          </View>

          <TouchableOpacity
            accessibilityRole="button"
            onPress={() => setScratch(true)}
            className="flex-row items-center px-3 py-2 rounded-xl bg-light-primary shadow-sm"
          >
            <MaterialIcons name="draw" size={16} color="#ffffff" />
            <Text className="text-white font-bold text-xs ml-1.5">Open scratchpad</Text>
          </TouchableOpacity>
        </View>

        {/* Progress Bar */}
        <View className="w-full h-2.5 bg-light-track rounded-full overflow-hidden mb-1.5">
          <View
            className="h-full bg-light-primary rounded-full"
            style={{ width: `${progressPct}%` }}
          />
        </View>

        <View className="flex-row items-center justify-between">
          <Text className="text-xs font-extrabold text-light-heading uppercase tracking-wider">
            Adaptive practice
          </Text>
          {pack && (
            <Text className="text-xs font-bold text-light-muted">
              {pack.state.tier.toUpperCase()} · {pack.state.served_direct} questions answered
            </Text>
          )}
        </View>
      </View>

      <ScrollView
        keyboardShouldPersistTaps="handled"
        className="flex-1 px-4 pt-3"
        contentContainerStyle={{ paddingBottom: 32, gap: 14 }}
      >
        {/* Status / Notice Banner */}
        {!!notice && (
          <View className="bg-light-soft/80 px-4 py-3 rounded-2xl border border-light-border flex-row items-center">
            <MaterialIcons name="info-outline" size={18} color="#7A304A" />
            <Text accessibilityLiveRegion="polite" className="text-xs font-semibold text-light-heading ml-2.5 flex-1 leading-5">
              {notice}
            </Text>
          </View>
        )}

        {/* Error Alert Card */}
        {error ? (
          <View className="bg-rose-50 border border-rose-200 rounded-2xl p-4 flex-row items-center">
            <MaterialIcons name="error-outline" size={20} color="#9f1239" />
            <Text accessibilityRole="alert" className="text-rose-900 font-bold text-sm ml-2.5 flex-1">
              {error}
            </Text>
          </View>
        ) : null}

        {busy && (
          <View className="py-4 items-center">
            <ActivityIndicator size="small" color="#7A304A" />
          </View>
        )}

        {/* Main Problem & Step Card */}
        {step && !pending && (
          <View className="gap-4">
            <View className="bg-light-card p-5 rounded-2xl border border-light-border shadow-sm">
              <View className="flex-row items-center justify-between mb-2">
                <Text className="text-xs font-extrabold uppercase tracking-wider text-light-muted">
                  Problem Prompt
                </Text>
                <TouchableOpacity
                  accessibilityRole="button"
                  onPress={() => setScratch(true)}
                  className="flex-row items-center px-2.5 py-1 rounded-lg bg-light-soft border border-light-border"
                >
                  <MaterialIcons name="architecture" size={14} color="#7A304A" />
                  <Text className="text-xs font-bold text-light-primary ml-1">
                    Scratchpad & Visual Aids
                  </Text>
                </TouchableOpacity>
              </View>
              <Text className="text-xl font-bold text-light-heading leading-7">
                {step.problem_text}
              </Text>
              {!!step.instruction && step.instruction !== step.problem_text && (
                <Text className="text-sm font-semibold text-light-muted mt-2 leading-5">
                  {step.instruction}
                </Text>
              )}
            </View>

            <StepCard step={step} answer={answer} onChange={setAnswer} disabled={busy} />

            <TouchableOpacity
              accessibilityRole="button"
              disabled={busy || !answer.trim()}
              onPress={submit}
              className={`py-4 px-6 rounded-2xl flex-row items-center justify-center shadow-sm ${
                busy || !answer.trim() ? 'bg-light-muted/40' : 'bg-light-primary'
              }`}
            >
              <MaterialIcons name="check-circle" size={20} color="#ffffff" />
              <Text className="text-white text-center font-extrabold text-base ml-2">
                Submit answer
              </Text>
            </TouchableOpacity>
          </View>
        )}

        {/* Synchronize / Refresh Card when pending or no step */}
        {(pending || error || !step) && (
          <View className="bg-light-card rounded-2xl border border-light-border p-5 gap-3">
            <Text className="text-base font-bold text-light-heading">
              {pending
                ? 'Saved response waiting for server confirmation'
                : 'Reconnect or refresh this adaptive activity'}
            </Text>
            <Text className="text-xs text-light-muted leading-5">
              Connect to the local server or Wi-Fi and tap below to synchronize saved progress and load your next adaptive question.
            </Text>
            <TouchableOpacity
              accessibilityRole="button"
              disabled={busy}
              onPress={load}
              className="py-3.5 px-5 rounded-xl bg-light-primary flex-row items-center justify-center"
            >
              <MaterialIcons name="sync" size={18} color="#ffffff" />
              <Text className="text-white font-bold ml-2">Synchronize and refresh</Text>
            </TouchableOpacity>
          </View>
        )}
      </ScrollView>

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
        visible={!!step && step.step_type === 'widget' && !pending}
      />
      <ScratchpadModal
        question={[step?.problem_text, step?.instruction].filter(Boolean).join('\n')}
        visible={scratch}
        onClose={() => setScratch(false)}
        ownerId={owner.current.owner || ''}
        attemptId={run?.attempt_id || ''}
        stepId={step?.id || ''}
      />
    </StudentScreen>
  );
}
