import React, { useState, useEffect, useCallback, useRef } from 'react';
import { View, Text, TouchableOpacity, ActivityIndicator, Alert, ScrollView, TextInput, KeyboardAvoidingView, Platform } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { MaterialIcons } from '@expo/vector-icons';
import { useRouter, useLocalSearchParams } from 'expo-router';
import api from '../../lib/api';
import ScratchpadModal from '../../components/ScratchpadModal';
import { latexToReadable } from '../../lib/latexToReadable';
import SinagDiagram from '../../components/SinagDiagram';

export default function QuizScreen() {
  const router = useRouter();
  const { questId, completionItemId } = useLocalSearchParams<{ questId: string; completionItemId?: string }>();
  
  const [questions, setQuestions] = useState<any[]>([]);
  const [currentIdx, setCurrentIdx] = useState(0);
  const [isLoading, setIsLoading] = useState(true);
  const [timeLeft, setTimeLeft] = useState(899); // 14:59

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
    if (!questId) return;
    setIsLoading(true);
    try {
      const { data } = await api.get(`/quests/${questId}/`);
      if (data && data.problems && data.problems.length > 0) {
        setQuestions(data.problems);
      } else {
        throw new Error("No problems found");
      }
    } catch (error) {
      console.log('Using fallback quiz data');
      setQuestions([
        { 
          id: '1', 
          text: 'Factor the quadratic equation: \\( x^2 + 5x + 6 \\)',
          diagram_type: 'none',
          steps: [
            { id: 's1', instruction: 'Find two numbers that multiply to 6 and add to 5.', step_type: 'text_input' },
            { id: 's2', instruction: 'Write the factored form.', step_type: 'text_input' }
          ]
        }
      ]);
    } finally {
      setIsLoading(false);
    }
  }, [questId]);

  useEffect(() => {
    fetchQuest();
  }, [fetchQuest]);

  useEffect(() => {
    const timer = setInterval(() => {
      setTimeLeft((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(timer);
  }, []);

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
    if (!answer) return;

    let isCorrect = false;
    let returnedTopic = "";
    
    if (activeStep?.id) {
      try {
        const res = await api.post('/bkt/interaction/', {
          step_id: activeStep.id,
          answer: answer,
          used_hint: !!hint
        });
        if (!res.data.offline) {
          isCorrect = Boolean(res.data.is_correct);
          returnedTopic = res.data.struggle_topic || currentQuestion.topic || "Current Topic";
        }
      } catch (e) {
        console.log("Offline or BKT failed", e);
        isCorrect = true; // Temporary offline fallback
      }
    }

    if (!isCorrect) {
      // Record failed topic
      let updatedFailedTopics = failedTopics;
      if (returnedTopic && !failedTopics.includes(returnedTopic)) {
        updatedFailedTopics = [...failedTopics, returnedTopic];
        setFailedTopics(updatedFailedTopics);
      }
      
      // Auto-advance after showing correct answer
      Alert.alert(
        "Incorrect",
        `The correct answer was: ${activeStep?.expected_display || "not provided"}. Don't worry, we'll review this at the end of the quest!`,
        [{ text: "Continue", onPress: () => advanceStep(updatedFailedTopics) }]
      );
      return;
    }

    advanceStep(failedTopics);
  };

  const advanceStep = (currentFailedTopics: string[]) => {
    // Move to next step or next question
    if (activeStepIdx < steps.length - 1) {
      setActiveStepIdx(prev => prev + 1);
      setTextAnswer('');
      setChipAnswer('');
    } else {
      if (currentIdx < questions.length - 1) {
        setCurrentIdx(prev => prev + 1);
        setActiveStepIdx(0);
        setTextAnswer('');
        setChipAnswer('');
        setHint(null);
      } else {
        router.replace({
          pathname: '/quest/victory',
          params: { questId, completionItemId, failedTopics: currentFailedTopics.join(',') }
        } as any);
      }
    }
  };

  const handleGenerateHint = async () => {
    if (!activeStep?.id || isHintLoading) return;
    setIsHintLoading(true);
    try {
      const res = await api.post('/rag/generate-hint/', { step_id: activeStep.id });
      setHint(res.data.hint_text);
    } catch (e: any) {
      Alert.alert("Hint Error", e.response?.data?.error || "Failed to generate hint.");
    } finally {
      setIsHintLoading(false);
    }
  };

  if (isLoading) {
    return (
      <View className="flex-1 justify-center items-center bg-surface-bright">
        <ActivityIndicator size="large" color="#0061a5" />
      </View>
    );
  }

  const questionText = latexToReadable(currentQuestion?.text || "");
  const completedSteps = steps.slice(0, activeStepIdx);
  const currentAnswer = activeStep?.step_type === 'multiple_choice' ? chipAnswer : textAnswer;
  const minutes = Math.floor(timeLeft / 60);
  const seconds = timeLeft % 60;

  return (
    <SafeAreaView className="flex-1 bg-surface-bright">
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} className="flex-1">
      
      {/* Header & Progress */}
      <View className="px-5 pt-4 pb-4 bg-white shadow-sm z-10 border-b border-surface-container-highest">
        <View className="flex-row items-center justify-between mb-4">
          <TouchableOpacity onPress={() => router.back()} className="p-2 -ml-2">
            <MaterialIcons name="close" size={28} color="#707884" />
          </TouchableOpacity>
          <View className="flex-row items-center bg-error-container px-3 py-1 rounded-full border border-error/20">
            <MaterialIcons name="timer" size={16} color="#ba1a1a" />
            <Text className="text-on-error-container font-bold ml-1 tracking-widest">
              {minutes.toString().padStart(2, '0')}:{seconds.toString().padStart(2, '0')}
            </Text>
          </View>
          <TouchableOpacity onPress={() => setShowScratchpad(true)} className="p-2 -mr-2 bg-surface-container-highest rounded-full shadow-sm">
            <MaterialIcons name="draw" size={24} color="#0061a5" />
          </TouchableOpacity>
        </View>

        {/* Progress Bar */}
        <View className="w-full h-2 bg-surface-container-highest rounded-full overflow-hidden mb-1">
          <View className="h-full bg-primary rounded-full transition-all duration-300" style={{ width: `${progress}%` }} />
        </View>
        <View className="flex-row justify-between">
          <Text className="text-xs font-bold text-on-surface-variant tracking-widest uppercase">
            Question {currentIdx + 1} of {questions.length}
          </Text>
          <Text className="text-xs font-bold text-primary tracking-widest uppercase">
            Step {activeStepIdx + 1} of {steps.length}
          </Text>
        </View>
      </View>

      {/* Question Content */}
      <ScrollView ref={scrollViewRef} className="flex-1 px-5 pt-6" contentContainerStyle={{ paddingBottom: 120 }}>
        
        {/* Render Diagram if present */}
        {currentQuestion?.diagram_type && currentQuestion.diagram_type !== 'none' && (
          <SinagDiagram 
            type={currentQuestion.diagram_type} 
            data={currentQuestion.diagram_data} 
            altText={currentQuestion.diagram_alt_text} 
          />
        )}

        <View className="bg-surface-container-low p-6 rounded-3xl border border-surface-container-highest mb-6 shadow-sm">
          <Text className="text-xl font-bold text-on-surface leading-8 text-center">
            {questionText}
          </Text>
        </View>

        {/* Completed Steps */}
        {completedSteps.map((step: any, idx: number) => (
          <View key={step.id} className="mb-4 bg-primary-container/20 p-4 rounded-2xl border border-primary/20">
            <View className="flex-row items-start mb-2">
              <MaterialIcons name="check-circle" size={20} color="#16a34a" style={{ marginTop: 2, marginRight: 8 }} />
              <Text className="flex-1 text-on-surface font-bold opacity-80">
                {step.instruction || `Step ${idx + 1}`}
              </Text>
            </View>
            <View className="bg-white/60 p-3 rounded-xl ml-7 border border-surface-container-highest">
              <Text className="text-primary font-bold">
                {step.expected_display || "Completed"}
              </Text>
            </View>
          </View>
        ))}

        {/* Active Step */}
        {activeStep && (
          <View className="mb-8">
            <Text className="text-lg font-bold text-on-surface mb-3 ml-2">
              {activeStep.instruction || "What is the answer?"}
            </Text>
            
            {activeStep.step_type === 'multiple_choice' && activeStep.options && activeStep.options.length > 0 ? (
              <View className="flex-row flex-wrap">
                {activeStep.options.map((opt: string, i: number) => (
                  <TouchableOpacity 
                    key={i}
                    onPress={() => setChipAnswer(opt)}
                    className={`px-4 py-3 rounded-xl m-1 border-2 transition-all ${chipAnswer === opt ? 'bg-primary border-primary' : 'bg-white border-surface-variant'}`}
                  >
                    <Text className={`font-bold ${chipAnswer === opt ? 'text-white' : 'text-on-surface'}`}>{opt}</Text>
                  </TouchableOpacity>
                ))}
              </View>
            ) : (
              <TextInput
                value={textAnswer}
                onChangeText={setTextAnswer}
                placeholder="Type your answer here..."
                className="w-full bg-white border-2 border-primary/30 p-4 rounded-2xl text-lg font-bold text-on-surface shadow-sm focus:border-primary focus:bg-primary-container/10"
                autoCapitalize="none"
                autoCorrect={false}
              />
            )}
            
            <TouchableOpacity className="flex-row items-center mt-3 ml-2" onPress={handleGenerateHint}>
              <MaterialIcons name="lightbulb-outline" size={18} color="#d97706" />
              <Text className="text-amber-600 font-bold ml-1 text-sm">Need a hint? (-2 XP)</Text>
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

      </ScrollView>

      {/* Footer Action */}
      <View className="p-5 bg-surface-bright border-t border-surface-container-highest shadow-[0_-10px_20px_rgba(0,0,0,0.05)]">
        <TouchableOpacity 
          className={`w-full py-4 rounded-full items-center justify-center flex-row shadow-lg transition-all
            ${currentAnswer.trim() ? 'bg-primary shadow-primary/30' : 'bg-surface-variant/50'}`}
          onPress={handleNextStep}
          disabled={!currentAnswer.trim()}
        >
          <Text className={`font-bold text-lg tracking-widest uppercase mr-2 ${currentAnswer.trim() ? 'text-white' : 'text-on-surface-variant'}`}>
            Check Answer
          </Text>
          {currentAnswer.trim() ? <MaterialIcons name="arrow-forward" size={24} color="white" /> : null}
        </TouchableOpacity>
      </View>

      {/* Scratchpad Modal */}
      <ScratchpadModal visible={showScratchpad} onClose={() => setShowScratchpad(false)} />
      
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
