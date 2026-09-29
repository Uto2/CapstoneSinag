import React, { useState, useEffect, useCallback } from 'react';
import { View, Text, TouchableOpacity, ActivityIndicator, Alert, ScrollView, TextInput, KeyboardAvoidingView, Platform } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { MaterialIcons } from '@expo/vector-icons';
import { useRouter, useLocalSearchParams } from 'expo-router';
import api from '../../lib/api';
import ScratchpadModal from '../../components/ScratchpadModal';
import ErrorAnalysisModal from '../../components/ErrorAnalysisModal';
import AIRemedialModal from '../../components/AIRemedialModal';
import { latexToReadable } from '../../lib/latexToReadable';

export default function QuizScreen() {
  const router = useRouter();
  const { questId, completionItemId } = useLocalSearchParams<{ questId: string; completionItemId?: string }>();
  
  const [questions, setQuestions] = useState<any[]>([]);
  const [currentIdx, setCurrentIdx] = useState(0);
  const [textAnswer, setTextAnswer] = useState('');
  const [isLoading, setIsLoading] = useState(true);
  
  // AI Remedial Flow States
  const [showAIRemedial, setShowAIRemedial] = useState(false);
  const [struggleTopic, setStruggleTopic] = useState("");
  const [showErrorAnalysis, setShowErrorAnalysis] = useState(false);
  
  // Scratchpad State
  const [showScratchpad, setShowScratchpad] = useState(false);

  // Removing mockOptions in favor of free-text input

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
        { id: '1', text: 'Factor the quadratic equation: \\( x^2 + 5x + 6 \\)' },
        { id: '2', text: 'Factor the quadratic equation: \\( x^2 + 7x + 10 \\)' }
      ]);
    } finally {
      setIsLoading(false);
    }
  }, [questId]);

  useEffect(() => {
    fetchQuest();
  }, [fetchQuest]);

  const handleNext = async () => {
    if (!textAnswer.trim()) return;

    let isCorrect = false;
    let needsRemedial = false;
    let returnedTopic = "";
    
    const currentQuestion = questions[currentIdx];
    const currentStepId = currentQuestion?.steps?.[0]?.id;

    if (currentStepId) {
      try {
        const res = await api.post('/bkt/interaction/', {
          step_id: currentStepId,
          answer: textAnswer.trim(),
          used_hint: false
        });
        if (!res.data.offline) {
          isCorrect = Boolean(res.data.is_correct);
          needsRemedial = Boolean(res.data.needs_remedial);
          returnedTopic = res.data.struggle_topic || "Current Topic";
        }
      } catch (e) {
        console.log("Offline or BKT failed", e);
      }
    }

    if (needsRemedial) {
      setStruggleTopic(returnedTopic);
      setShowErrorAnalysis(true);
      return;
    }

    if (!isCorrect) {
      Alert.alert("Incorrect", "That's not quite right. Try again!");
      return;
    }

    // Move to next question or finish
    if (currentIdx < questions.length - 1) {
      setCurrentIdx(prev => prev + 1);
      setTextAnswer('');
    } else {
      // Quiz complete!
      router.replace({
        pathname: '/quest/victory',
        params: { questId, completionItemId }
      } as any);
    }
  };

  const currentQuestion = questions[currentIdx];
  const progress = questions.length > 0 ? ((currentIdx) / questions.length) * 100 : 0;

  if (isLoading) {
    return (
      <View className="flex-1 justify-center items-center bg-surface-bright">
        <ActivityIndicator size="large" color="#0061a5" />
      </View>
    );
  }

  const questionText = latexToReadable(currentQuestion?.text || "Question Text");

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
            <Text className="text-on-error-container font-bold ml-1 tracking-widest">14:59</Text>
          </View>
          <TouchableOpacity onPress={() => setShowScratchpad(true)} className="p-2 -mr-2 bg-surface-container-highest rounded-full shadow-sm">
            <MaterialIcons name="draw" size={24} color="#0061a5" />
          </TouchableOpacity>
        </View>

        {/* Progress Bar */}
        <View className="w-full h-2 bg-surface-container-highest rounded-full overflow-hidden">
          <View className="h-full bg-primary rounded-full transition-all duration-300" style={{ width: `${progress}%` }} />
        </View>
        <Text className="text-center text-xs font-bold text-on-surface-variant mt-2 tracking-widest uppercase">
          Question {currentIdx + 1} of {questions.length}
        </Text>
      </View>

      {/* Question Content */}
      <ScrollView className="flex-1 px-5 pt-8" contentContainerStyle={{ paddingBottom: 120 }}>
        
        <View className="bg-surface-container-low p-6 rounded-3xl border border-surface-container-highest mb-8 shadow-sm">
          <Text className="text-xl font-bold text-on-surface leading-8 text-center">
            {questionText}
          </Text>
        </View>

        <View className="mb-4">
          <TextInput
            value={textAnswer}
            onChangeText={setTextAnswer}
            placeholder="Type your answer here..."
            className="w-full bg-white border-2 border-surface-variant p-4 rounded-2xl text-lg font-bold text-on-surface shadow-sm focus:border-primary focus:bg-primary-container/10"
            autoCapitalize="none"
            autoCorrect={false}
          />
        </View>

      </ScrollView>

      {/* Footer Action */}
      <View className="p-5 bg-surface-bright border-t border-surface-container-highest shadow-[0_-10px_20px_rgba(0,0,0,0.05)]">
        <TouchableOpacity 
          className={`w-full py-4 rounded-full items-center justify-center flex-row shadow-lg transition-all
            ${textAnswer.trim() ? 'bg-primary shadow-primary/30' : 'bg-surface-variant/50'}`}
          onPress={handleNext}
          disabled={!textAnswer.trim()}
        >
          <Text className={`font-bold text-lg tracking-widest uppercase mr-2 ${textAnswer.trim() ? 'text-white' : 'text-on-surface-variant'}`}>
            Check Answer
          </Text>
          {textAnswer.trim() ? <MaterialIcons name="arrow-forward" size={24} color="white" /> : null}
        </TouchableOpacity>
      </View>

      {/* Scratchpad Modal */}
      <ScratchpadModal visible={showScratchpad} onClose={() => setShowScratchpad(false)} />
      
      {/* Error Analysis Modal (First Step of Remedial) */}
      <ErrorAnalysisModal 
        visible={showErrorAnalysis}
        onAnalyze={() => {
          setShowErrorAnalysis(false);
          setShowAIRemedial(true);
        }}
        onClose={() => setShowErrorAnalysis(false)}
      />

      {/* Interactive AI Remedial Chat Modal */}
      <AIRemedialModal 
        visible={showAIRemedial}
        topic={struggleTopic}
        onComplete={() => {
          setShowAIRemedial(false);
          Alert.alert("Awesome!", "You've successfully completed the remedial lesson. You can now return to the quiz.");
        }}
        onClose={() => setShowAIRemedial(false)}
      />

      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
