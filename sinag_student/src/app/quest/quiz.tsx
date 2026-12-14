import AssessmentCalculator from '../../components/visual/AssessmentCalculator';
import MathEngineView from '../../components/visual/MathEngineView';
import StepCard from '../../components/quest/StepCard';
import { AppAlert as Alert } from '../../../../sinag_shared/mobileUI';
import React, { useState, useEffect, useCallback, useRef } from 'react';
import { View, Text, TouchableOpacity, ActivityIndicator, ScrollView, type ScrollViewInstance, TextInput, KeyboardAvoidingView, Platform, Modal } from 'react-native';
import StudentScreen from '../../components/StudentScreen';
import { MaterialIcons } from '@expo/vector-icons';
import { useRouter, useLocalSearchParams, useFocusEffect } from 'expo-router';
import api from '../../lib/api';
import { pendingActivityRoute } from '../../lib/pendingActivity';
import ScratchpadModal from '../../components/ScratchpadModal';
import { latexToReadable } from '../../lib/latexToReadable';
import { distinctInstruction } from '../../lib/questionPrompt';
import SinagDiagram from '../../components/SinagDiagram';
import { submissionResult } from '../../lib/submissionResult';
import { apiErrorMessage, feedbackAction } from '../../lib/availability';
import { queuedAnswer, queuedAttemptEvents, submitSavedAnswer, submitSavedBatch, syncQueue } from '../../lib/offlineSync';
import { loadQuestRun, reserveQuestEvent } from '../../lib/offlineLearning';
import { newSubmissionEvent } from '../../lib/submissionEvent';
import { cachedCoreGrant } from '../../lib/content/coreOffline';
import { sessionScope, matchesSession } from '../../lib/sessionScope';

export default function QuizScreen() {
  const router = useRouter();
  const { questId, completionItemId, assignmentId, topicSessionId, practice, skillId } = useLocalSearchParams<{ questId: string; completionItemId?: string; assignmentId?: string; topicSessionId?: string; practice?: string; skillId?: string }>();
  const practiceReplay = practice === '1';
  
  const [questions, setQuestions] = useState<any[]>([]);
  const [remedialExplanation, setRemedialExplanation] = useState('');
  const [showRemedialIntro, setShowRemedialIntro] = useState(false);
  const [attemptId, setAttemptId] = useState<string | null>(null);
  const attemptIdRef = useRef<string | null>(null);
  const [currentIdx, setCurrentIdx] = useState(0);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [pendingValidation, setPendingValidation] = useState(false);
  const [isReconciling, setIsReconciling] = useState(false);
  const reconcilingRef = useRef(false);
  const submitting = useRef(false);
  const eventIds = useRef<string[]>([]);
  const pendingAnswer = useRef<{ key: string; payload: any } | null>(null);
  const pendingHint = useRef<{ stepId: string; eventId: string } | null>(null);
  const bgPipelineRef = useRef<Promise<void>>(Promise.resolve());
  const bgBatchBufferRef = useRef<{ payload: any; topicName: string }[]>([]);
  const bgFailedTopicsRef = useRef<string[]>([]);
  const bgFatalErrorRef = useRef<string | null>(null);
  const bgHasPendingRef = useRef(false);
  const submittedStepIdsRef = useRef<Set<string>>(new Set());
  const [isPractice, setIsPractice] = useState(false);
  const [hintId, setHintId] = useState<string | null>(null);

  const [offlineLoaded, setOfflineLoaded] = useState(false);
  const contentVersion = useRef('');
  const [webFeedback, setWebFeedback] = useState<{ title: string; message: string; label: string } | null>(null);
  const webFeedbackAction = useRef<(() => void) | null>(null);
  const [inlineToast, setInlineToast] = useState<{ tone: 'recorded' | 'correct' | 'retry'; text: string } | null>(null);
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const showInlineToast = useCallback((tone: 'recorded' | 'correct' | 'retry', text: string, durationMs = 2400) => {
    if (toastTimer.current) clearTimeout(toastTimer.current);
    setInlineToast({ tone, text });
    if (durationMs > 0) {
      toastTimer.current = setTimeout(() => {
        setInlineToast(null);
      }, durationMs);
    }
  }, []);

  useEffect(() => {
    return () => {
      if (toastTimer.current) clearTimeout(toastTimer.current);
      // Best-effort flush if the student leaves mid-quiz so buffered answers are durably saved & synced
      if (bgBatchBufferRef.current.length > 0 && attemptIdRef.current) {
        const leftover = bgBatchBufferRef.current.splice(0, bgBatchBufferRef.current.length);
        void submitSavedBatch(
          api,
          attemptIdRef.current,
          leftover.map(item => item.payload),
          { completionItemId, contentVersion: contentVersion.current },
        ).catch(() => undefined);
      }
    };
  }, [completionItemId]);

  const showFeedback = (title: string, message: string, onContinue?: () => void, label = 'OK') => {
    if (Platform.OS !== 'web') {
      Alert.alert(title, message, [{ text: label, onPress: onContinue }]);
      return;
    }
    webFeedbackAction.current = onContinue ?? null;
    setWebFeedback({ title, message, label });
  };
  const confirmFeedback = () => {
    const action = webFeedbackAction.current;
    webFeedbackAction.current = null;
    setWebFeedback(null);
    action?.();
  };

  // Scaffolding State
  const [activeStepIdx, setActiveStepIdx] = useState(0);
  const [savedStepAnswers, setSavedStepAnswers] = useState<Record<string, string>>({});
  const [textAnswer, setTextAnswer] = useState('');
  const [chipAnswer, setChipAnswer] = useState('');
  const [hint, setHint] = useState<string | null>(null);
  const [isHintLoading, setIsHintLoading] = useState(false);
  
  // Scratchpad State
  const [showScratchpad, setShowScratchpad] = useState(false);
  const scrollViewRef = useRef<ScrollViewInstance>(null);

  const fetchQuest = useCallback(async () => {
    const scope = sessionScope();
    if (!scope.owner) return;
    if (!questId) { setLoadError('No quest was selected.'); setIsLoading(false); return; }
    setLoadError('');
    setIsLoading(true);
    try {
      if (!practiceReplay && await cachedCoreGrant({questId,assignmentId,completionItemId})) {
        if (matchesSession(scope.owner,scope.epoch)) router.replace({pathname:'/quest/adaptive',params:{questId,completionItemId,assignmentId,topicSessionId}} as any);
        return;
      }
      const loaded = await loadQuestRun(api, { questId, assignmentId, completionItemId, practice: practiceReplay });
      if (!matchesSession(scope.owner, scope.epoch)) return;
      if (loaded.run?.adaptive || loaded.data?.adaptive_pack) { router.replace({ pathname: '/quest/adaptive', params: { questId, completionItemId, assignmentId, topicSessionId, ...(practiceReplay ? { practice: '1' } : {}) } } as any); return; }
      const { data } = loaded;
      setOfflineLoaded(loaded.offline);
      if (data && data.problems && data.problems.length > 0) {
        const run = { data: loaded.run };
        contentVersion.current = run.data.content_version;
        if (!run.data.attempt_id) throw new Error('Could not start the activity run.');
        if (run.data.state === 'awaiting_validation' || run.data.state === 'submitted') throw new Error('This run is awaiting server validation. Ask your teacher to review it.');
        setAttemptId(run.data.attempt_id);
        attemptIdRef.current = run.data.attempt_id;
        eventIds.current = run.data.event_ids || [];
        bgPipelineRef.current = Promise.resolve();
        bgBatchBufferRef.current = [];
        bgFailedTopicsRef.current = [...(run.data.failed_topics || [])];
        bgFatalErrorRef.current = null;
        bgHasPendingRef.current = false;
        submittedStepIdsRef.current = new Set(run.data.submitted_step_ids || []);
        setIsPractice(loaded.run.mode === 'practice');
        const expl = String(run.data.remedial_explanation || '').trim();
        setRemedialExplanation(expl);
        setShowRemedialIntro(Boolean(expl) && (run.data.submitted_step_ids || []).length === 0);

        setFailedTopics(run.data.failed_topics || []);
        setPendingValidation(false);
        const submitted = new Set(run.data.submitted_step_ids || []);
        const savedEvents = await queuedAttemptEvents(run.data.attempt_id);
        if (!matchesSession(scope.owner, scope.epoch)) return;
        const pendingSteps = new Set(savedEvents.filter(event => event.status === 'pending').map(event => event.step_id));
        if (run.data.state === 'finalized') {
          if (topicSessionId) { router.replace({ pathname: '/quest/topic', params: { sessionId: topicSessionId, completed: '1' } } as any); return; }
          router.replace({ pathname: '/quest/victory', params: { questId, completionItemId, attemptId: run.data.attempt_id } } as any);
          return;
        }
        let firstQuestion = 0;
        let firstStep = 0;
        let found = false;
        data.problems.forEach((problem: any, questionIndex: number) => {
          (problem.steps || []).forEach((step: any, stepIndex: number) => {
            if (!found && !submitted.has(step.id) && !pendingSteps.has(step.id)) {
              firstQuestion = questionIndex; firstStep = stepIndex; found = true;
            }
          });
        });
        if (!found) {
          data.problems.forEach((problem: any, questionIndex: number) => {
            (problem.steps || []).forEach((step: any, stepIndex: number) => {
              if (!found && !submitted.has(step.id)) { firstQuestion = questionIndex; firstStep = stepIndex; found = true; }
            });
          });
        }
        setCurrentIdx(firstQuestion);
        setActiveStepIdx(firstStep);
        setTextAnswer(''); setChipAnswer(''); setHint(null); setHintId(null); pendingHint.current = null;
        setQuestions(data.problems);
        const step = data.problems[firstQuestion]?.steps[firstStep];
        const restoredHint = (run.data.hints || []).filter((saved: any) => saved.step_id === step?.id).at(-1);
        if (restoredHint) {
          setHint(restoredHint.hint_text); setHintId(restoredHint.id);
          pendingHint.current = { stepId: step.id, eventId: restoredHint.event_id };
        }
        const queued = step && savedEvents.length > 0 ? await queuedAnswer(run.data.attempt_id, step.id) : null;
        if (!matchesSession(scope.owner, scope.epoch)) return;
        pendingAnswer.current = null;
        if (queued) {
          if (queued._queueErrorStatus) throw new Error(`Your saved answer was rejected by the server (${queued._queueErrorStatus}). No grade or credit was confirmed. Ask your teacher to review this run.`);
          const { _queueErrorStatus, ...payload } = queued;
          pendingAnswer.current = { key: JSON.stringify([run.data.attempt_id, step.id, payload.answer, payload.hint_id || null]), payload };
          setTextAnswer(payload.answer); setChipAnswer(payload.answer);
          setPendingValidation(true);
        }
      } else {
        throw new Error("No problems found");
      }
    } catch (error: any) {
      if (!matchesSession(scope.owner, scope.epoch)) return;
      const errData = error?.response?.data;
      const errCode = Array.isArray(errData?.code) ? errData.code[0] : errData?.code;
      const errAttemptId = Array.isArray(errData?.attempt_id) ? errData.attempt_id[0] : errData?.attempt_id;
      if (errCode === 'already_completed' && errAttemptId) {
        router.replace({
          pathname: '/quest/victory',
          params: {
            questId,
            attemptId: String(errAttemptId),
            ...(completionItemId ? { completionItemId } : {}),
            ...(assignmentId ? { assignmentId } : {}),
            ...(skillId ? { skillId } : {}),
          },
        } as any);
        return;
      }
      const pendingRoute = pendingActivityRoute(error);
      if (pendingRoute) { router.replace(pendingRoute as any); return; }
      setQuestions([]);
      setLoadError(apiErrorMessage(error, error.message || 'This quest could not be loaded. Connect and try again.'));
    } finally {
      if (matchesSession(scope.owner, scope.epoch)) setIsLoading(false);
    }
  }, [questId, completionItemId, assignmentId, topicSessionId, practiceReplay]);

  useEffect(() => {
    fetchQuest();
  }, [fetchQuest]);



  const currentQuestion = questions[currentIdx];
  const steps = currentQuestion?.steps || [];
  const activeStep = steps[activeStepIdx];
  const progress = questions.length > 0 ? ((currentIdx + (activeStepIdx / Math.max(steps.length, 1))) / questions.length) * 100 : 0;

  // Review & Master: Track failed topics silently
  const [failedTopics, setFailedTopics] = useState<string[]>([]);

  // Auto-scroll to bottom when advancing scaffolded steps within the same question,
  // and scroll back to top when switching to the next question.
  useEffect(() => {
    if (activeStepIdx > 0) {
      const t = setTimeout(() => {
        scrollViewRef.current?.scrollToEnd({ animated: true });
      }, 80);
      return () => clearTimeout(t);
    }
  }, [activeStepIdx]);

  useEffect(() => {
    scrollViewRef.current?.scrollTo({ y: 0, animated: false });
  }, [currentIdx]);

  const handleNextStep = async () => {
    const answer = activeStep?.step_type === 'multiple_choice' ? chipAnswer : textAnswer.trim();
    if (!answer || submitting.current || pendingValidation) return;
    const isFinalStep = currentIdx === questions.length - 1 && activeStepIdx === steps.length - 1;

    // Optimistic zero-loading transition for non-final assessment steps:
    // Assessment mode always advances immediately, so we show the next question
    // instantly and coalesce answers into fast batched server submissions.
    if (!isPractice && !isFinalStep) {
      if (!activeStep?.id || !attemptId) return;
      if (submittedStepIdsRef.current.has(activeStep.id)) return;
      submittedStepIdsRef.current.add(activeStep.id);

      const stepId = activeStep.id;
      const stepAnswer = answer;
      const usedHint = !!hint;
      const stepHintId = hintId;
      const stepAttemptId = attemptId;
      const stepContentVersion = contentVersion.current;
      const topicName = currentQuestion?.topic || 'Current Topic';
      const scope = sessionScope();

      setInlineToast(null);
      setSavedStepAnswers(prev => ({ ...prev, [stepId]: stepAnswer }));
      advanceStep(failedTopics);

      // Fast path while online: allocate event_id synchronously in memory with 0 AsyncStorage I/O
      // so short quizzes (<= 5 items) accumulate in RAM and fire ONE single batch POST on Submit!
      const fastOnlineEvent =
        !offlineLoaded && eventIds.current.length > 0
          ? { ...newSubmissionEvent(eventIds.current), content_version: stepContentVersion }
          : null;

      if (fastOnlineEvent && bgBatchBufferRef.current.length + 1 < 5) {
        bgBatchBufferRef.current.push({
          payload: {
            step_id: stepId,
            answer: stepAnswer,
            used_hint: usedHint,
            hint_id: stepHintId,
            completion_item_id: completionItemId,
            attempt_id: stepAttemptId,
            ...fastOnlineEvent,
          },
          topicName,
        });
        return;
      }

      bgPipelineRef.current = bgPipelineRef.current.then(async () => {
        if (!scope.owner || !matchesSession(scope.owner, scope.epoch)) return;
        if (bgFatalErrorRef.current) return;
        try {
          const event =
            fastOnlineEvent ??
            (await reserveQuestEvent(
              { questId, completionItemId, assignmentId },
              eventIds.current,
              stepContentVersion,
            ));
          const payload = {
            step_id: stepId,
            answer: stepAnswer,
            used_hint: usedHint,
            hint_id: stepHintId,
            completion_item_id: completionItemId,
            attempt_id: stepAttemptId,
            ...event,
          };
          bgBatchBufferRef.current.push({ payload, topicName });
          // Flush silently every 5 answers on long quizzes to save mid-quiz progress
          // while keeping short quizzes (<= 5 steps) to 1 single batch HTTP request on Submit!
          if (bgBatchBufferRef.current.length >= 5) {
            const chunk = bgBatchBufferRef.current.splice(0, bgBatchBufferRef.current.length);
            const batchRes = await submitSavedBatch(
              api,
              stepAttemptId,
              chunk.map(item => item.payload),
              { completionItemId, contentVersion: stepContentVersion },
            );
            const result = submissionResult(batchRes.data);
            if (result === 'pending') {
              bgHasPendingRef.current = true;
            } else {
              for (let i = 0; i < chunk.length; i++) {
                const itemData = batchRes.results[i];
                if (itemData && submissionResult(itemData) === 'incorrect') {
                  const returnedTopic = itemData.struggle_topic || chunk[i].topicName;
                  if (returnedTopic && !bgFailedTopicsRef.current.includes(returnedTopic)) {
                    bgFailedTopicsRef.current = [...bgFailedTopicsRef.current, returnedTopic];
                  }
                }
              }
            }
          }
        } catch (error: any) {
          if (error?.response && error.response.status >= 400 && error.response.status < 500) {
            if (error.response.data?.code === 'answer_already_submitted') return;
            bgFatalErrorRef.current = apiErrorMessage(error, 'A previous answer could not be validated.');
          } else {
            bgHasPendingRef.current = true;
          }
        }
      });
      return;
    }

    submitting.current = true;
    setIsSubmitting(true);
    setInlineToast(null);

    let isCorrect = false;
    let returnedTopic = "";
    let feedbackAnswer: string | null = null;
    
    try {
      if (!activeStep?.id || !attemptId) throw new Error('Missing activity run or step');
      // Wait for any earlier event reservations / periodic chunk flushes
      if (!isPractice) {
        await bgPipelineRef.current;
        if (bgFatalErrorRef.current) {
          const fatal = bgFatalErrorRef.current;
          bgFatalErrorRef.current = null;
          throw new Error(fatal);
        }
        const scope = sessionScope();
        if (bgHasPendingRef.current && scope.owner) {
          await syncQueue(api, scope.owner);
          bgHasPendingRef.current = false;
        }
      }
      const key = JSON.stringify([attemptId, activeStep.id, answer, hintId]);
      if (pendingAnswer.current && pendingAnswer.current.key !== key) {
        throw new Error('Retry the previous answer before changing it, or reopen after synchronization.');
      }
      if (!pendingAnswer.current) {
        const finalEvent =
          !offlineLoaded && eventIds.current.length > 0
            ? { ...newSubmissionEvent(eventIds.current), content_version: contentVersion.current }
            : await reserveQuestEvent({ questId, completionItemId, assignmentId }, eventIds.current, contentVersion.current);
        pendingAnswer.current = { key, payload: {
          step_id: activeStep.id, answer, used_hint: !!hint, hint_id: hintId,
          completion_item_id: completionItemId, attempt_id: attemptId,
          ...finalEvent,
        } };
      }

      let res: { data: any };
      if (!isPractice && bgBatchBufferRef.current.length > 0) {
        const buffered = bgBatchBufferRef.current.splice(0, bgBatchBufferRef.current.length);
        const allPayloads = [...buffered.map(item => item.payload), pendingAnswer.current.payload];
        const batchRes = await submitSavedBatch(api, attemptId, allPayloads, {
          completionItemId,
          contentVersion: contentVersion.current,
        });
        for (let i = 0; i < buffered.length; i++) {
          const itemData = batchRes.results[i];
          if (itemData && submissionResult(itemData) === 'incorrect') {
            const topic = itemData.struggle_topic || buffered[i].topicName;
            if (topic && !bgFailedTopicsRef.current.includes(topic)) {
              bgFailedTopicsRef.current = [...bgFailedTopicsRef.current, topic];
            }
          }
        }
        res = { data: batchRes.data };
      } else {
        res = await submitSavedAnswer(api, pendingAnswer.current.payload);
      }
      const result = submissionResult(res.data);
      if (result === 'pending') {
        setPendingValidation(true);
        showInlineToast('recorded', 'Connection slow — answer saved on your device. Tap Retry Validation or Continue below.', 0);
        return;
      }
      pendingAnswer.current = null;
      if (topicSessionId && (res.data.completion?.quest_complete)) {
        router.replace({ pathname: '/quest/topic', params: { sessionId: topicSessionId, completed: '1' } } as any);
        return;
      }
      isCorrect = result === 'correct';
      feedbackAnswer = res.data.feedback?.expected_answer || null;
      returnedTopic = res.data.struggle_topic || currentQuestion.topic || 'Current Topic';
    } catch (error: any) {
      if (error.response && error.response.status < 500) pendingAnswer.current = null;
      showFeedback('Answer not graded', apiErrorMessage(error, error?.message || 'Your answer could not be validated. Please try again when connected.'));
      return;
    } finally {
      submitting.current = false;
      setIsSubmitting(false);
    }

    const mergedFailedTopics = [...new Set([...failedTopics, ...bgFailedTopicsRef.current])];
    if (!isCorrect) {
      let updatedFailedTopics = mergedFailedTopics;
      if (returnedTopic && !updatedFailedTopics.includes(returnedTopic)) {
        updatedFailedTopics = [...updatedFailedTopics, returnedTopic];
      }
      setFailedTopics(updatedFailedTopics);
      
      const action = feedbackAction(isPractice ? 'practice' : 'assessment', false, feedbackAnswer);
      if (!action.advance) {
        // Practice mode: show immediate inline guidance so the student can retry without a modal blocking them
        setTextAnswer('');
        setChipAnswer('');
        showInlineToast('retry', action.message, 6000);
        return;
      }
      // Assessment mode: advance immediately without a blocking popup modal!
      if (activeStep?.id) setSavedStepAnswers(prev => ({ ...prev, [activeStep.id]: answer }));
      advanceStep(updatedFailedTopics);
      return;
    }

    if (activeStep?.id) setSavedStepAnswers(prev => ({ ...prev, [activeStep.id]: answer }));
    if (isPractice) {
      showInlineToast('correct', 'Correct! Moving to next step.', 1800);
    }
    advanceStep(mergedFailedTopics);
  };

  const advanceStep = (currentFailedTopics: string[]) => {
    setPendingValidation(false);
    pendingAnswer.current = null;
    // Move to next step or next question
    if (activeStepIdx < steps.length - 1) {
      setActiveStepIdx(prev => prev + 1);
      setTextAnswer('');
      setChipAnswer('');
      setHint(null); setHintId(null); pendingHint.current = null;
    } else {
      if (currentIdx < questions.length - 1) {
        setCurrentIdx(prev => prev + 1);
        setActiveStepIdx(0);
        setTextAnswer('');
        setChipAnswer('');
        setHint(null); setHintId(null); pendingHint.current = null;
      } else {
        if (topicSessionId) { router.replace({ pathname: '/quest/topic', params: { sessionId: topicSessionId, completed: '1' } } as any); return; }
        router.replace({
          pathname: '/quest/victory',
          params: {
            questId,
            completionItemId,
            attemptId,
            ...(skillId ? { skillId } : {}),
            failedTopics: currentFailedTopics.join(','),
          },
        } as any);
      }
    }
  };

  const reconcilePendingNow = useCallback(async () => {
    const scope = sessionScope();
    if (reconcilingRef.current || !pendingValidation || !attemptId || !pendingAnswer.current || !scope.owner) return;
    reconcilingRef.current = true;
    setIsReconciling(true);
    try {
      const pending = pendingAnswer.current;
      if (!pending) return;
      // Actively flush the local offline queue first so the server receives the saved event
      await syncQueue(api, scope.owner);
      const queued = await queuedAnswer(attemptId, pending.payload.step_id);
      if (queued?._queueErrorStatus) {
        setPendingValidation(false);
        setLoadError(`Your saved answer was rejected by the server (${queued._queueErrorStatus}). No grade or credit was confirmed. Ask your teacher to review this run.`);
        return;
      }
      const res = await api.get(`/quests/${questId}/run-status/`, { params: {
        attempt_id: attemptId, event_id: pending.payload.event_id,
      } });
      if (!res.data.submission_result) return;
      const result = submissionResult(res.data.submission_result);
      if (result === 'pending') return;
      pendingAnswer.current = null;
      setPendingValidation(false);
      const topic = res.data.submission_result.struggle_topic || 'Current Topic';
      const topics = result === 'incorrect' && !failedTopics.includes(topic) ? [...failedTopics, topic] : failedTopics;
      setFailedTopics(topics);
      const action = feedbackAction(isPractice ? 'practice' : 'assessment', result === 'correct', res.data.submission_result.feedback?.expected_answer);
      if (action.advance) {
        showInlineToast('recorded', 'Saved answer confirmed by server!', 2000);
        advanceStep(topics);
      } else {
        setTextAnswer('');
        setChipAnswer('');
        showInlineToast('retry', action.message, 6000);
      }
    } catch {
      // Keep pending on connectivity/access errors; never synthesize credit.
    } finally {
      reconcilingRef.current = false;
      setIsReconciling(false);
    }
  }, [pendingValidation, attemptId, questId, activeStep?.id, failedTopics, isPractice, showInlineToast]);

  // Offline replay can finish while this screen stays open. Reconcile only a
  // stored server response for this exact event; pending never implies a grade.
  useFocusEffect(useCallback(() => {
    if (!pendingValidation || !attemptId || !pendingAnswer.current) return;
    void reconcilePendingNow();
    const timer = setInterval(() => { void reconcilePendingNow(); }, 6000);
    return () => { clearInterval(timer); };
  }, [pendingValidation, attemptId, reconcilePendingNow]));

  const handleGenerateHint = async () => {
    if (offlineLoaded || !activeStep?.id || isHintLoading || pendingValidation || pendingAnswer.current) return;
    setIsHintLoading(true);
    try {
      if (!pendingHint.current || pendingHint.current.stepId !== activeStep.id) {
        pendingHint.current = { stepId: activeStep.id, eventId: (await reserveQuestEvent({ questId, completionItemId, assignmentId }, eventIds.current, contentVersion.current)).event_id };
      }
      const res = await api.post('/rag/generate-hint/', { step_id: activeStep.id, completion_item_id: completionItemId, attempt_id: attemptId, event_id: pendingHint.current.eventId }, { timeout: 120000 });
      setHintId(res.data.hint_id);
      setHint(res.data.hint_text);
    } catch (e: any) {
      showFeedback('Hint Error', e.response?.data?.error || 'Failed to generate hint.');
    } finally {
      setIsHintLoading(false);
    }
  };

  function renderScreen() {
  if (isLoading) {
    return (
      <StudentScreen className="flex-1 justify-center items-center">
        <ActivityIndicator size="large" color="#7A304A" />
        <Text className="text-light-muted mt-3 font-medium">Preparing your quest...</Text>
      </StudentScreen>
    );
  }

  if (loadError) {
    return (
      <StudentScreen className="flex-1 items-center justify-center p-6">
        <View className="bg-light-card rounded-2xl p-6 border border-light-border w-full">
          <Text className="text-lg font-bold text-light-heading">Quest unavailable</Text>
          <Text className="text-light-muted mt-3">{loadError}</Text>
          <TouchableOpacity onPress={fetchQuest} className="bg-light-primary rounded-xl p-4 mt-5"><Text className="text-white text-center font-bold">Try again</Text></TouchableOpacity>
          <TouchableOpacity onPress={() => router.push('/offline' as any)} className="p-4"><Text className="text-light-primary text-center">Offline learning and saved work</Text></TouchableOpacity>
          <TouchableOpacity onPress={() => router.back()} className="p-4"><Text className="text-light-primary text-center">Go back</Text></TouchableOpacity>
        </View>
      </StudentScreen>
    );
  }

  const questionText = latexToReadable(currentQuestion?.text || "");
  const currentAnswer = activeStep?.step_type === 'multiple_choice' ? chipAnswer : textAnswer;

  if (showRemedialIntro && remedialExplanation) {
    return (
      <StudentScreen className="flex-1 bg-light-card/95 p-5">
        <ScrollView contentContainerStyle={{ paddingBottom: 32 }}>
          <View className="bg-light-card rounded-2xl p-6 border border-light-border shadow-sm">
            <View className="flex-row items-center mb-3">
              <MaterialIcons name="auto-fix-high" size={22} color="#7A304A" />
              <Text className="text-lg font-extrabold text-light-heading ml-2">
                Quick Concept Review
              </Text>
            </View>
            <Text className="text-xs font-bold text-light-muted mb-3">
              Review this teacher-approved note before starting your 5-item remedial.
            </Text>
            <Text className="text-base leading-6 text-light-heading mb-6">
              {remedialExplanation}
            </Text>
            <TouchableOpacity
              onPress={() => setShowRemedialIntro(false)}
              className="bg-light-primary rounded-xl p-4"
            >
              <Text className="text-white text-center font-extrabold text-base">
                Start Remedial Questions
              </Text>
            </TouchableOpacity>
          </View>
        </ScrollView>
      </StudentScreen>
    );
  }


  return (
    <StudentScreen className="flex-1 bg-light-card/95">
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} className="flex-1">
      {offlineLoaded && <View className="bg-light-soft p-3"><Text className="text-light-heading">Downloaded activity. Answers remain pending until the server confirms your answers.</Text></View>}
      
      {/* Header & Progress */}
      <View className="px-5 pt-4 pb-4 bg-light-card/95 shadow-sm z-10 border border-light-border rounded-2xl mx-3.5 mt-2.5">
        <View className="flex-row items-center justify-between mb-3">
          <TouchableOpacity accessibilityLabel="Leave quiz and keep submitted progress" disabled={isSubmitting || pendingValidation} accessibilityRole="button" style={{ minWidth: 48, minHeight: 48, alignItems: 'center', justifyContent: 'center' }} onPress={() => topicSessionId ? router.replace('/(tabs)/skill-tree') : router.back()} className="p-2 -ml-2">
            <Text className="text-light-primary font-bold">Back</Text>
          </TouchableOpacity>
          <View className="flex-row items-center bg-light-soft px-3 py-1 rounded-full border border-light-border">
            <MaterialIcons name="school" size={16} color={isPractice ? '#15803d' : '#ba1a1a'} />
            <Text className="text-light-heading font-bold ml-1 tracking-widest">
              {'Topic questions'}
            </Text>
          </View>
          <TouchableOpacity accessibilityLabel="Open scratchpad" accessibilityRole="button" style={{ minWidth: 48, minHeight: 48, alignItems: 'center', justifyContent: 'center' }} onPress={() => setShowScratchpad(true)} className="p-2 -mr-2 bg-light-track rounded-full shadow-sm">
            <MaterialIcons name="draw" size={24} color="#7A304A" />
          </TouchableOpacity>
        </View>

        {/* Progress Bar */}
        <View className="w-full h-2.5 bg-light-track rounded-full overflow-hidden mb-1.5">
          <View className="h-full bg-light-primary rounded-full" style={{ width: `${Math.min(100, Math.max(8, progress))}%` }} />
        </View>
        <View className="flex-row flex-wrap justify-between gap-2">
          <Text className="text-xs font-bold text-light-muted tracking-widest uppercase">
            Question {currentIdx + 1}{questions.length > 0 ? ` of ${questions.length}` : ''}
          </Text>
          {steps.length > 1 && <Text className="text-xs font-bold text-light-primary tracking-widest uppercase">
            Step {activeStepIdx + 1} of {steps.length}
          </Text>}
        </View>
      </View>

      {/* Non-blocking Inline Feedback Banner */}
      {inlineToast && (
        <View
          className={`mx-4 mt-2.5 px-4 py-3 rounded-xl border flex-row items-center ${
            inlineToast.tone === 'retry'
              ? 'bg-amber-50 border-amber-300'
              : inlineToast.tone === 'correct'
              ? 'bg-emerald-50 border-emerald-300'
              : 'bg-light-soft border-light-primary/30'
          }`}
        >
          <MaterialIcons
            name={inlineToast.tone === 'retry' ? 'refresh' : 'check-circle'}
            size={20}
            color={inlineToast.tone === 'retry' ? '#b45309' : inlineToast.tone === 'correct' ? '#15803d' : '#7A304A'}
          />
          <Text
            className={`ml-2.5 flex-1 text-sm font-bold ${
              inlineToast.tone === 'retry'
                ? 'text-amber-900'
                : inlineToast.tone === 'correct'
                ? 'text-emerald-900'
                : 'text-light-heading'
            }`}
          >
            {inlineToast.text}
          </Text>
        </View>
      )}

      {/* Question Content */}
      <ScrollView keyboardShouldPersistTaps="handled" ref={scrollViewRef} className="flex-1 px-5 pt-4" contentContainerStyle={{ paddingBottom: 24 }}>
        <View className="bg-light-soft/60 px-3.5 py-2.5 rounded-xl border border-light-border mb-4 flex-row items-center">
          <MaterialIcons name={isPractice ? 'school' : 'verified-user'} size={16} color="#7A304A" />
          <Text className="text-xs text-light-muted ml-2 flex-1">
            {isPractice
              ? 'Practice Mode: Retry freely until correct. Practice steps do not affect your BKT assessment score.'
              : 'Answer each question once. Review your answers when you finish the session.'}
          </Text>
        </View>

        
        {/* Render Diagram if present */}
        {currentQuestion?.diagram_type && currentQuestion.diagram_type !== 'none' && (
          <SinagDiagram 
            type={currentQuestion.diagram_type} 
            data={currentQuestion.diagram_data} 
            altText={currentQuestion.diagram_alt_text} 
          />
        )}

        <View className="bg-light-card/95 p-6 rounded-2xl border border-light-border mb-6 shadow-sm">
          <Text className="text-xl font-bold text-light-heading leading-8 text-left">
            {questionText}
          </Text>
        </View>

        {/* All Scaffolded Steps — always visible (Completed, Current, and Upcoming) */}
        {steps.length > 1 && (
          <View className="flex-row items-center justify-between mb-3 px-1">
            <Text className="text-xs font-extrabold uppercase tracking-wider text-light-primary">
              Scaffolded Steps ({steps.length} Steps)
            </Text>
            <Text className="text-xs font-semibold text-light-muted">
              Complete in order
            </Text>
          </View>
        )}

        {steps.map((step: any, idx: number) => {
          const isCompleted = idx < activeStepIdx;
          const isActive = idx === activeStepIdx;
          const stepTitle = latexToReadable(distinctInstruction(questionText, step.instruction) || step.instruction || `Step ${idx + 1}`);

          if (isCompleted) {
            const recorded = savedStepAnswers[step.id];
            return (
              <View key={step.id || `step-${idx}`} className="mb-3.5 bg-emerald-50/70 p-4 rounded-2xl border border-emerald-200">
                <View className="flex-row items-center justify-between mb-1.5">
                  <View className="flex-row items-center">
                    <MaterialIcons name="check-circle" size={18} color="#16a34a" style={{ marginRight: 6 }} />
                    <Text className="text-xs font-extrabold uppercase tracking-wider text-emerald-700">
                      Step {idx + 1} of {steps.length} · Completed
                    </Text>
                  </View>
                </View>
                {!!stepTitle && (
                  <Text className="text-light-heading font-bold text-base mb-2 opacity-85">
                    {stepTitle}
                  </Text>
                )}
                <View className="bg-white/80 px-3 py-2.5 rounded-xl border border-emerald-200/80">
                  <Text className="text-emerald-800 font-bold text-sm">
                    {recorded ? `Your answer: ${recorded}` : 'Response saved'}
                  </Text>
                </View>
              </View>
            );
          }

          if (isActive) {
            return (
              <View
                key={step.id || `step-${idx}`}
                className={steps.length > 1 ? 'mb-4 bg-light-card p-4 rounded-2xl border-2 border-light-primary shadow-sm' : 'mb-6'}
              >
                {steps.length > 1 && (
                  <View className="flex-row items-center mb-2">
                    <View className="bg-light-primary px-2.5 py-0.5 rounded-full">
                      <Text className="text-white text-[11px] font-extrabold uppercase tracking-wider">
                        Step {idx + 1} of {steps.length} · Current
                      </Text>
                    </View>
                  </View>
                )}
                {!!distinctInstruction(questionText, step.instruction) && (
                  <Text className="text-lg font-bold text-light-heading mb-3 ml-0.5">
                    {latexToReadable(distinctInstruction(questionText, step.instruction))}
                  </Text>
                )}

                <StepCard
                  step={{ ...step, widget_config: currentQuestion?.visual_widget_config }}
                  answer={step.step_type === 'multiple_choice' ? chipAnswer : textAnswer}
                  onChange={step.step_type === 'multiple_choice' ? setChipAnswer : setTextAnswer}
                  disabled={pendingValidation || isSubmitting}
                />

                <TouchableOpacity disabled={offlineLoaded} style={{ minHeight: 44 }} accessibilityRole="button" className="flex-row items-center mt-3 ml-1" onPress={handleGenerateHint}>
                  <MaterialIcons name="lightbulb-outline" size={18} color="#d97706" />
                  <Text className="text-amber-600 font-bold ml-1 text-sm">{offlineLoaded ? 'Connect for a new hint' : 'Need a hint?'}</Text>
                </TouchableOpacity>

                {isHintLoading && (
                  <View className="mt-3 p-4 bg-amber-50 rounded-xl border border-amber-200 flex-row items-center">
                    <ActivityIndicator size="small" color="#d97706" />
                    <Text className="text-amber-800 ml-3 font-medium">SINAG AI is preparing a hint...</Text>
                  </View>
                )}

                {hint && (
                  <View className="mt-3 p-4 bg-amber-50 rounded-xl border border-amber-200">
                    <View className="flex-row items-center mb-1.5">
                      <MaterialIcons name="auto-awesome" size={16} color="#d97706" />
                      <Text className="text-amber-800 font-bold ml-2 uppercase tracking-wider text-xs">AI Hint</Text>
                    </View>
                    <Text className="text-amber-900 leading-6">{latexToReadable(hint)}</Text>
                  </View>
                )}
              </View>
            );
          }

          // Upcoming scaffolded step — always shown clearly so students see the full problem breakdown
          return (
            <View key={step.id || `step-${idx}`} className="mb-3.5 bg-light-soft/50 p-4 rounded-2xl border border-light-border">
              <View className="flex-row items-center justify-between mb-1.5">
                <View className="flex-row items-center">
                  <MaterialIcons name="radio-button-unchecked" size={17} color="#7A304A" style={{ marginRight: 6, opacity: 0.7 }} />
                  <Text className="text-xs font-extrabold uppercase tracking-wider text-light-muted">
                    Step {idx + 1} of {steps.length} · Up Next
                  </Text>
                </View>
                <Text className="text-[11px] font-semibold text-light-muted">
                  Unlocks after Step {activeStepIdx + 1}
                </Text>
              </View>
              <Text className="text-base font-bold text-light-heading/85 leading-6">
                {stepTitle}
              </Text>
            </View>
          );
        })}

      </ScrollView>

      {/* Footer Action */}
      <View className="px-5 py-3 bg-light-card/95 border-t border-light-border">
        {pendingValidation && (
          <View className="bg-amber-50 p-3.5 rounded-xl border border-amber-200 mb-3">
            <Text className="text-amber-900 font-bold text-sm">Answer saved on device · Syncing with server</Text>
            <Text className="text-amber-800 text-xs mt-1">
              Your response is safely stored. You can retry server validation right now or continue to the next step.
            </Text>
            <View className="flex-row gap-2.5 mt-3">
              <TouchableOpacity
                accessibilityRole="button"
                disabled={isReconciling}
                className="flex-1 bg-light-primary py-2.5 px-3 rounded-lg items-center flex-row justify-center"
                onPress={() => void reconcilePendingNow()}
              >
                {isReconciling ? <ActivityIndicator size="small" color="#ffffff" /> : <MaterialIcons name="sync" size={16} color="#ffffff" />}
                <Text className="text-white font-bold text-xs ml-1.5">{isReconciling ? 'Syncing...' : 'Retry Validation Now'}</Text>
              </TouchableOpacity>
              <TouchableOpacity
                accessibilityRole="button"
                className="flex-1 bg-white border border-amber-300 py-2.5 px-3 rounded-lg items-center justify-center"
                onPress={() => advanceStep(failedTopics)}
              >
                <Text className="text-amber-900 font-bold text-xs">Continue to Next Step</Text>
              </TouchableOpacity>
            </View>
          </View>
        )}
        <TouchableOpacity 
          className={`w-full py-3.5 rounded-xl items-center justify-center flex-row shadow-sm
            ${currentAnswer.trim() && !pendingValidation && !isSubmitting ? 'bg-light-primary' : 'bg-light-track/60'}`}
          onPress={handleNextStep}
          disabled={!currentAnswer.trim() || isSubmitting || pendingValidation}
        >
          {isSubmitting ? (
            <>
              <ActivityIndicator size="small" color="#ffffff" />
              <Text className="font-bold text-base ml-2 text-white">
                {isPractice ? 'Checking Answer...' : 'Submitting Quiz...'}
              </Text>
            </>
          ) : (
            <>
              <Text className={`font-bold text-base mr-2 ${currentAnswer.trim() && !pendingValidation ? 'text-white' : 'text-light-muted'}`}>
                {pendingValidation
                  ? 'Syncing saved answer...'
                  : isPractice
                  ? 'Check Answer'
                  : activeStepIdx < steps.length - 1
                  ? 'Next Step'
                  : currentIdx < questions.length - 1
                  ? 'Next Question'
                  : 'Submit Quiz'}
              </Text>
              {currentAnswer.trim() && !pendingValidation ? <MaterialIcons name="arrow-forward" size={22} color="white" /> : null}
            </>
          )}
        </TouchableOpacity>
      </View>

      {/* Scratchpad Modal */}

      <Modal visible={webFeedback !== null} transparent animationType="fade" onRequestClose={confirmFeedback}>
        <View className="flex-1 items-center justify-center p-6 bg-black/40">
          <View className="w-full max-w-md bg-light-card p-6 rounded-2xl border border-light-border" accessibilityViewIsModal>
            <Text className="text-xl font-bold text-light-heading">{webFeedback?.title}</Text>
            <Text className="text-light-muted mt-3 leading-6">{webFeedback?.message}</Text>
            <TouchableOpacity accessibilityRole="button" className="bg-light-primary rounded-full p-4 mt-5" onPress={confirmFeedback}>
              <Text className="text-white text-center font-bold">{webFeedback?.label}</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
      
      </KeyboardAvoidingView>
    </StudentScreen>
  );
  }
  return <View style={{flex:1}}>{renderScreen()}<AssessmentCalculator questId={questId||''} attemptId={attemptId||''}/><MathEngineView stepKey={JSON.stringify([sessionScope().owner,attemptId,activeStep?.id])} config={currentQuestion?.visual_widget_config} value={textAnswer} onChange={setTextAnswer} readOnly={isLoading||!!loadError||isSubmitting||pendingValidation} visible={!isLoading&&!loadError&&activeStep?.step_type==='widget'}/><ScratchpadModal question={[latexToReadable(currentQuestion?.text||""),activeStep?.instruction].filter(Boolean).join("\n")} visible={showScratchpad} onClose={()=>setShowScratchpad(false)} ownerId={sessionScope().owner||''} attemptId={attemptId||''} stepId={activeStep?.id||''}/></View>;

}
