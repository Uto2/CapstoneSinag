import { AppAlert as Alert } from '../../../../sinag_shared/mobileUI';
import React, { useState, useEffect, useCallback, useRef } from 'react';
import { View, Text, TouchableOpacity, ActivityIndicator, ScrollView, TextInput, KeyboardAvoidingView, Platform, Modal } from 'react-native';
import StudentScreen from '../../components/StudentScreen';
import { MaterialIcons } from '@expo/vector-icons';
import { useRouter, useLocalSearchParams, useFocusEffect } from 'expo-router';
import api from '../../lib/api';
import ScratchpadModal from '../../components/ScratchpadModal';
import { latexToReadable } from '../../lib/latexToReadable';
import SinagDiagram from '../../components/SinagDiagram';
import { submissionResult } from '../../lib/submissionResult';
import { apiErrorMessage, feedbackAction } from '../../lib/availability';
import { queuedAnswer, queuedAttemptEvents, submitSavedAnswer } from '../../lib/offlineSync';
import { loadQuestRun, reserveQuestEvent } from '../../lib/offlineLearning';
import { localQuestDeadline, remainingSeconds } from '../../lib/questTiming';
import { sessionScope, matchesSession } from '../../lib/sessionScope';

export default function QuizScreen() {
  const router = useRouter();
  const { questId, completionItemId, assignmentId } = useLocalSearchParams<{ questId: string; completionItemId?: string; assignmentId?: string }>();
  
  const [questions, setQuestions] = useState<any[]>([]);
  const [attemptId, setAttemptId] = useState<string | null>(null);
  const [currentIdx, setCurrentIdx] = useState(0);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [pendingValidation, setPendingValidation] = useState(false);
  const submitting = useRef(false);
  const eventIds = useRef<string[]>([]);
  const pendingAnswer = useRef<{ key: string; payload: any } | null>(null);
  const pendingHint = useRef<{ stepId: string; eventId: string } | null>(null);
  const [isPractice, setIsPractice] = useState(false);
  const [hintId, setHintId] = useState<string | null>(null);
  const [timeLeft, setTimeLeft] = useState(0);
  const [deadline, setDeadline] = useState<number | null>(null);
  const [offlineLoaded, setOfflineLoaded] = useState(false);
  const contentVersion = useRef('');
  const [webFeedback, setWebFeedback] = useState<{ title: string; message: string; label: string } | null>(null);
  const webFeedbackAction = useRef<(() => void) | null>(null);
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
  const [textAnswer, setTextAnswer] = useState('');
  const [chipAnswer, setChipAnswer] = useState('');
  const [hint, setHint] = useState<string | null>(null);
  const [isHintLoading, setIsHintLoading] = useState(false);
  
  // Scratchpad State
  const [showScratchpad, setShowScratchpad] = useState(false);
  const scrollViewRef = useRef<ScrollView>(null);

  const fetchQuest = useCallback(async () => {
    const scope = sessionScope();
    if (!scope.owner) return;
    if (!questId) { setLoadError('No quest was selected.'); setIsLoading(false); return; }
    setLoadError('');
    setIsLoading(true);
    try {
      const loaded = await loadQuestRun(api, { questId, assignmentId, completionItemId });
      if (!matchesSession(scope.owner, scope.epoch)) return;
      const { data } = loaded;
      setOfflineLoaded(loaded.offline);
      if (data && data.problems && data.problems.length > 0) {
        const run = { data: loaded.run };
        contentVersion.current = run.data.content_version;
        if (!run.data.attempt_id) throw new Error('Could not start the activity run.');
        if (run.data.state === 'awaiting_validation' || run.data.state === 'submitted') throw new Error('This run is awaiting server validation. Ask your teacher to review it.');
        setAttemptId(run.data.attempt_id);
        eventIds.current = run.data.event_ids || [];
        const practice = run.data.mode === 'practice';
        setIsPractice(practice);
        const runDeadline = practice ? null : localQuestDeadline(run.data.expires_at, run.data.server_now);
        setDeadline(runDeadline);
        setTimeLeft(runDeadline === null ? 0 : remainingSeconds(runDeadline));
        setFailedTopics(run.data.failed_topics || []);
        setPendingValidation(false);
        const submitted = new Set(run.data.submitted_step_ids || []);
        const savedEvents = await queuedAttemptEvents(run.data.attempt_id);
        if (!matchesSession(scope.owner, scope.epoch)) return;
        const pendingSteps = new Set(savedEvents.filter(event => event.status === 'pending').map(event => event.step_id));
        if (run.data.state === 'finalized') {
          router.replace({ pathname: '/quest/analytics', params: { questId, attemptId: run.data.attempt_id } } as any);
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
        const queued = step ? await queuedAnswer(run.data.attempt_id, step.id) : null;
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
      setQuestions([]);
      setLoadError(apiErrorMessage(error, error.message || 'This quest could not be loaded. Connect and try again.'));
    } finally {
      if (matchesSession(scope.owner, scope.epoch)) setIsLoading(false);
    }
  }, [questId, completionItemId, assignmentId]);

  useEffect(() => {
    fetchQuest();
  }, [fetchQuest]);

  useEffect(() => {
    if (deadline === null) return;
    setTimeLeft(remainingSeconds(deadline));
    const timer = setInterval(() => {
      setTimeLeft(remainingSeconds(deadline));
    }, 500);
    return () => clearInterval(timer);
  }, [deadline]);

  const currentQuestion = questions[currentIdx];
  const steps = currentQuestion?.steps || [];
  const activeStep = steps[activeStepIdx];
  const progress = questions.length > 0 ? (currentIdx / questions.length) * 100 : 0;

  // Review & Master: Track failed topics silently
  const [failedTopics, setFailedTopics] = useState<string[]>([]);

  // Auto-scroll to bottom when new step activates
  useEffect(() => {
    setTimeout(() => {
      scrollViewRef.current?.scrollToEnd({ animated: true });
    }, 100);
  }, [activeStepIdx]);

  const handleNextStep = async () => {
    const answer = activeStep?.step_type === 'multiple_choice' ? chipAnswer : textAnswer.trim();
    if (!answer || submitting.current || pendingValidation || (!isPractice && (deadline === null || remainingSeconds(deadline) === 0))) return;
    submitting.current = true;
    setIsSubmitting(true);

    let isCorrect = false;
    let returnedTopic = "";
    let feedbackAnswer: string | null = null;
    
    try {
      if (!activeStep?.id || !attemptId) throw new Error('Missing activity run or step');
      const key = JSON.stringify([attemptId, activeStep.id, answer, hintId]);
      if (pendingAnswer.current && pendingAnswer.current.key !== key) {
        throw new Error('Retry the previous answer before changing it, or reopen after synchronization.');
      }
      if (!pendingAnswer.current) {
        pendingAnswer.current = { key, payload: {
          step_id: activeStep.id, answer, used_hint: !!hint, hint_id: hintId,
          completion_item_id: completionItemId, attempt_id: attemptId,
          ...await reserveQuestEvent({ questId, completionItemId, assignmentId }, eventIds.current, contentVersion.current),
        } };
      }
      const res = await submitSavedAnswer(api, pendingAnswer.current.payload);
      const result = submissionResult(res.data);
      if (result === 'pending') {
        setPendingValidation(true);
        showFeedback('Saved on this device', 'Your answer is pending server validation. No grade or reward has been confirmed. You can save the next step while disconnected. Practice retries become available after grading.');
        return;
      }
      pendingAnswer.current = null;
      isCorrect = result === 'correct';
      feedbackAnswer = res.data.feedback?.expected_answer || null;
      returnedTopic = res.data.struggle_topic || currentQuestion.topic || 'Current Topic';
    } catch (error: any) {
      if (error.response && error.response.status < 500) pendingAnswer.current = null;
      if (error.response?.data?.code === 'attempt_expired') setTimeLeft(0);
      showFeedback('Answer not graded', apiErrorMessage(error, 'Your answer could not be validated. Please try again when connected.'));
      return;
    } finally {
      submitting.current = false;
      setIsSubmitting(false);
    }

    if (!isCorrect) {
      // Record failed topic
      let updatedFailedTopics = failedTopics;
      if (returnedTopic && !failedTopics.includes(returnedTopic)) {
        updatedFailedTopics = [...failedTopics, returnedTopic];
        setFailedTopics(updatedFailedTopics);
      }
      
      const action = feedbackAction(isPractice ? 'practice' : 'assessment', false, feedbackAnswer);
      showFeedback(isPractice ? 'Try again' : 'Response recorded', action.message, () => {
          if (action.advance) advanceStep(updatedFailedTopics);
          else { setTextAnswer(''); setChipAnswer(''); }
        }, action.advance ? 'Continue' : 'Try again');
      return;
    }

    advanceStep(failedTopics);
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
        router.replace({
          pathname: '/quest/victory',
          params: { questId, completionItemId, attemptId, failedTopics: currentFailedTopics.join(',') }
        } as any);
      }
    }
  };

  // Offline replay can finish while this screen stays open. Reconcile only a
  // stored server response for this exact event; pending never implies a grade.
  useFocusEffect(useCallback(() => {
    if (!pendingValidation || !attemptId || !pendingAnswer.current) return;
    let disposed = false;
    const reconcile = async () => {
      try {
        const pending = pendingAnswer.current;
        if (!pending) return;
        const queued = await queuedAnswer(attemptId, pending.payload.step_id);
        if (disposed) return;
        if (queued?._queueErrorStatus) {
          setPendingValidation(false);
          setLoadError(`Your saved answer was rejected by the server (${queued._queueErrorStatus}). No grade or credit was confirmed. Ask your teacher to review this run.`);
          return;
        }
        const res = await api.get(`/quests/${questId}/run-status/`, { params: {
          attempt_id: attemptId, event_id: pending.payload.event_id,
        } });
        if (disposed || !res.data.submission_result) return;
        const result = submissionResult(res.data.submission_result);
        if (result === 'pending') return;
        pendingAnswer.current = null;
        setPendingValidation(false);
        const topic = res.data.submission_result.struggle_topic || 'Current Topic';
        const topics = result === 'incorrect' && !failedTopics.includes(topic) ? [...failedTopics, topic] : failedTopics;
        setFailedTopics(topics);
        const action = feedbackAction(isPractice ? 'practice' : 'assessment', result === 'correct', res.data.submission_result.feedback?.expected_answer);
        showFeedback(result === 'correct' ? 'Answer confirmed' : isPractice ? 'Try again' : 'Response recorded', action.message, () => {
            if (action.advance) advanceStep(topics);
            else { setTextAnswer(''); setChipAnswer(''); }
          }, action.advance ? 'Continue' : 'Try again');
      } catch {
        // Keep pending on connectivity/access errors; never synthesize credit.
      }
    };
    void reconcile();
    const timer = setInterval(() => { void reconcile(); }, 5000);
    return () => { disposed = true; clearInterval(timer); };
  }, [pendingValidation, attemptId, questId, activeStep?.id, failedTopics, isPractice]));

  const handleGenerateHint = async () => {
    if (offlineLoaded || !activeStep?.id || isHintLoading || pendingValidation || pendingAnswer.current || (!isPractice && timeLeft === 0)) return;
    setIsHintLoading(true);
    try {
      if (!pendingHint.current || pendingHint.current.stepId !== activeStep.id) {
        pendingHint.current = { stepId: activeStep.id, eventId: (await reserveQuestEvent({ questId, completionItemId, assignmentId }, eventIds.current, contentVersion.current)).event_id };
      }
      const res = await api.post('/rag/generate-hint/', { step_id: activeStep.id, completion_item_id: completionItemId, attempt_id: attemptId, event_id: pendingHint.current.eventId });
      setHintId(res.data.hint_id);
      setHint(res.data.hint_text);
    } catch (e: any) {
      showFeedback('Hint Error', e.response?.data?.error || 'Failed to generate hint.');
    } finally {
      setIsHintLoading(false);
    }
  };

  if (isLoading) {
    return (
      <StudentScreen className="flex-1 justify-center items-center">
        <ActivityIndicator size="large" color="#7A304A" />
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
  const completedSteps = steps.slice(0, activeStepIdx);
  const currentAnswer = activeStep?.step_type === 'multiple_choice' ? chipAnswer : textAnswer;
  const minutes = Math.floor(timeLeft / 60);
  const seconds = timeLeft % 60;

  return (
    <StudentScreen className="flex-1 bg-light-card/95">
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} className="flex-1">
      {offlineLoaded && <View className="bg-light-soft p-3"><Text className="text-light-heading">Downloaded activity. Answers remain pending until the server checks access, content and deadlines.</Text></View>}
      
      {/* Header & Progress */}
      <View className="px-5 pt-4 pb-4 bg-light-card/95 shadow-sm z-10 border border-light-border rounded-2xl mx-3.5 mt-2.5">
        <View className="flex-row items-center justify-between mb-4">
          <TouchableOpacity accessibilityLabel="Leave activity" accessibilityRole="button" style={{ minWidth: 48, minHeight: 48, alignItems: 'center', justifyContent: 'center' }} onPress={() => router.back()} className="p-2 -ml-2">
            <MaterialIcons name="close" size={28} color="#707884" />
          </TouchableOpacity>
          <View className="flex-row items-center bg-light-soft px-3 py-1 rounded-full border border-light-border">
            <MaterialIcons name="timer" size={16} color="#ba1a1a" />
            <Text className="text-light-heading font-bold ml-1 tracking-widest">
              {isPractice ? 'Untimed practice' : `${minutes.toString().padStart(2, '0')}:${seconds.toString().padStart(2, '0')}`}
            </Text>
          </View>
          <TouchableOpacity accessibilityLabel="Open scratchpad" accessibilityRole="button" style={{ minWidth: 48, minHeight: 48, alignItems: 'center', justifyContent: 'center' }} onPress={() => setShowScratchpad(true)} className="p-2 -mr-2 bg-light-track rounded-full shadow-sm">
            <MaterialIcons name="draw" size={24} color="#7A304A" />
          </TouchableOpacity>
        </View>

        {/* Progress Bar */}
        <View className="w-full h-2 bg-light-track rounded-full overflow-hidden mb-1">
          <View className="h-full bg-light-primary rounded-full transition-all duration-300" style={{ width: `${progress}%` }} />
        </View>
        <View className="flex-row flex-wrap justify-between gap-2">
          <Text className="text-xs font-bold text-light-muted tracking-widest uppercase">
            Question {currentIdx + 1} of {questions.length}
          </Text>
          <Text className="text-xs font-bold text-light-primary tracking-widest uppercase">
            Step {activeStepIdx + 1} of {steps.length}
          </Text>
        </View>
      </View>

      {/* Question Content */}
      <ScrollView keyboardShouldPersistTaps="handled" ref={scrollViewRef} className="flex-1 px-5 pt-6" contentContainerStyle={{ paddingBottom: 24 }}>
        <Text className="text-light-muted mb-4">{isPractice ? 'Practice: retry until correct. Practice answers do not add mastery evidence.' : 'Assessment: each answer is final. Review answers after completing this run. Hints and previously seen steps do not add mastery evidence.'}</Text>
        {(!isPractice && timeLeft === 0) && <View className="bg-light-card border border-light-border rounded-2xl p-4 mb-5">
          <Text className="text-lg font-bold text-light-heading">Time expired</Text>
          <Text className="text-light-muted mt-2">Your confirmed answers remain saved. Reopening this run will not restart its timer. Ask your teacher about another attempt.</Text>
        </View>}
        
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

        {/* Completed Steps */}
        {completedSteps.map((step: any, idx: number) => (
          <View key={step.id} className="mb-4 bg-light-soft/20 p-4 rounded-2xl border border-light-primary/20">
            <View className="flex-row items-start mb-2">
              <MaterialIcons name="check-circle" size={20} color="#16a34a" style={{ marginTop: 2, marginRight: 8 }} />
              <Text className="flex-1 text-light-heading font-bold opacity-80">
                {step.instruction || `Step ${idx + 1}`}
              </Text>
            </View>
            <View className="bg-light-card/60 p-3 rounded-xl ml-7 border border-light-border">
              <Text className="text-light-primary font-bold">
                {"Response saved"}
              </Text>
            </View>
          </View>
        ))}

        {/* Active Step */}
        {activeStep && (
          <View className="mb-8">
            <Text className="text-lg font-bold text-light-heading mb-3 ml-2">
              {activeStep.instruction || "What is the answer?"}
            </Text>
            
            {activeStep.step_type === 'multiple_choice' && activeStep.options && activeStep.options.length > 0 ? (
              <View className="gap-2">
                {activeStep.options.map((opt: string, i: number) => (
                  <TouchableOpacity 
                    key={i}
                    disabled={pendingValidation || isSubmitting || !!pendingAnswer.current}
                    onPress={() => setChipAnswer(opt)}
                    className={`w-full px-4 py-3 rounded-xl border transition-all ${chipAnswer === opt ? 'bg-light-primary border-light-primary' : 'bg-light-card border-light-border'}`}
                  >
                    <Text className={`font-bold ${chipAnswer === opt ? 'text-white' : 'text-light-heading'}`}>{opt}</Text>
                  </TouchableOpacity>
                ))}
              </View>
            ) : (
              <TextInput
                editable={!pendingValidation && !isSubmitting && !pendingAnswer.current}
                value={textAnswer}
                onChangeText={setTextAnswer}
                placeholder="Type your answer here..."
                className="w-full bg-light-card border-2 border-light-primary/30 p-4 rounded-2xl text-lg font-bold text-light-heading shadow-sm focus:border-light-primary focus:bg-light-soft/10"
                autoCapitalize="none"
                autoCorrect={false}
              />
            )}
            
            <TouchableOpacity disabled={offlineLoaded || (!isPractice && timeLeft === 0)} style={{ minHeight: 48 }} accessibilityRole="button" className="flex-row items-center mt-3 ml-2" onPress={handleGenerateHint}>
              <MaterialIcons name="lightbulb-outline" size={18} color="#d97706" />
              <Text className="text-amber-600 font-bold ml-1 text-sm">{offlineLoaded ? 'Connect for a new hint' : 'Need a hint? (-2 XP)'}</Text>
            </TouchableOpacity>

            {isHintLoading && (
              <View className="mt-4 p-4 bg-amber-50 rounded-xl border border-amber-200 flex-row items-center">
                <ActivityIndicator size="small" color="#d97706" />
                <Text className="text-amber-800 ml-3 font-medium">SINAG AI is thinking of a hint...</Text>
              </View>
            )}

            {hint && (
              <View className="mt-4 p-4 bg-amber-50 rounded-xl border border-amber-200">
                <View className="flex-row items-center mb-2">
                  <MaterialIcons name="auto-awesome" size={16} color="#d97706" />
                  <Text className="text-amber-800 font-bold ml-2 uppercase tracking-wider text-xs">AI Hint</Text>
                </View>
                <Text className="text-amber-900 leading-6">{latexToReadable(hint)}</Text>
              </View>
            )}
          </View>
        )}

              {attemptId && <TouchableOpacity disabled={isSubmitting} className="py-3 items-center" onPress={() => router.push({ pathname: '/quest/analytics', params: { questId, attemptId, returnToQuiz: '1' } } as any)}>
          <Text className="text-light-primary font-bold">View saved progress</Text>
        </TouchableOpacity>}
        <TouchableOpacity className="py-2 items-center" onPress={() => router.push('/offline' as any)}><Text className="text-light-muted">Offline learning and saved work</Text></TouchableOpacity>

      </ScrollView>

      {/* Footer Action */}
      <View className="px-5 py-3 bg-light-card/95 border-t border-light-border shadow-[0_-10px_20px_rgba(0,0,0,0.05)]">
        {pendingValidation && <View className="bg-light-soft p-3 rounded-xl">
          <Text className="text-light-heading">Saved on this device. No grade or XP is confirmed for this answer.</Text>
          <TouchableOpacity accessibilityRole="button" className="py-3" onPress={() => advanceStep(failedTopics)}><Text className="text-light-primary font-bold">Continue with saved answer</Text></TouchableOpacity>
        </View>}
        <TouchableOpacity 
          className={`w-full py-3 rounded-xl items-center justify-center flex-row shadow-sm transition-all
            ${currentAnswer.trim() && (isPractice || timeLeft > 0) && !pendingValidation ? 'bg-light-primary shadow-light-primary/30' : 'bg-light-track/50'}`}
          onPress={handleNextStep}
          disabled={!currentAnswer.trim() || isSubmitting || pendingValidation || (!isPractice && timeLeft === 0)}
        >
          <Text className={`font-bold text-base mr-2 ${currentAnswer.trim() && (isPractice || timeLeft > 0) && !pendingValidation ? 'text-white' : 'text-light-muted'}`}>
            {(!isPractice && timeLeft === 0) ? 'Time expired' : pendingValidation ? 'Pending validation' : isSubmitting ? 'Validating...' : isPractice ? 'Check Answer' : 'Submit Answer'}
          </Text>
          {currentAnswer.trim() ? <MaterialIcons name="arrow-forward" size={24} color="white" /> : null}
        </TouchableOpacity>
      </View>

      {/* Scratchpad Modal */}
      <ScratchpadModal visible={showScratchpad} onClose={() => setShowScratchpad(false)} />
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
