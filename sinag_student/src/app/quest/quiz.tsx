import React, { useState, useEffect } from 'react';
import { View, Text, TouchableOpacity, StyleSheet, ActivityIndicator, Alert, Modal } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { MaterialIcons, FontAwesome5 } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import api from '../../lib/api';
import ScratchpadModal from '../../components/ScratchpadModal';
import ErrorAnalysisModal from '../../components/ErrorAnalysisModal';
import AIRemedialModal from '../../components/AIRemedialModal';

export default function QuizScreen() {
  const router = useRouter();
  const [questions, setQuestions] = useState<any[]>([]);
  const [currentIdx, setCurrentIdx] = useState(0);
  const [selectedOption, setSelectedOption] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  
  // AI Remedial Flow States
  const [showAIRemedial, setShowAIRemedial] = useState(false);
  const [struggleTopic, setStruggleTopic] = useState("");
  const [showErrorAnalysis, setShowErrorAnalysis] = useState(false);
  
  // Scratchpad State
  const [showScratchpad, setShowScratchpad] = useState(false);

  // Hardcoded options for demonstration since the Problem model doesn't explicitly have choices right now
  const mockOptions = [
    { id: 'A', text: '(x + 2)(x + 3)' },
    { id: 'B', text: '(x + 1)(x + 6)' },
    { id: 'C', text: '(x - 2)(x - 3)' },
    { id: 'D', text: '(x + 5)(x + 1)' },
  ];

  useEffect(() => {
    fetchQuests();
  }, []);

  const fetchQuests = async () => {
    setIsLoading(true);
    try {
      const response = await api.get('/quests/');
      if (response.data && response.data.length > 0 && response.data[0].problems) {
        setQuestions(response.data[0].problems);
      } else {
        throw new Error("No problems found");
      }
    } catch (error) {
      console.log('Using fallback quiz data');
      setQuestions([
        { id: '1', text: 'Factor the quadratic equation: x² + 5x + 6' },
        { id: '2', text: 'Factor the quadratic equation: x² + 7x + 10' }
      ]);
    } finally {
      setIsLoading(false);
    }
  };

  const handleNext = async () => {
    if (!selectedOption) return;

    const selectedAnswer = mockOptions.find(option => option.id === selectedOption)?.text ?? '';
    let isCorrect = selectedOption === 'A';
    let needsRemedial = false;
    let returnedTopic = "";
    const currentStepId = currentQuestion?.steps?.[0]?.id;

    if (currentStepId) {
      try {
        const res = await api.post('/bkt/interaction/', {
          step_id: currentStepId,
          answer: selectedAnswer,
          used_hint: false
        });
        isCorrect = Boolean(res.data.is_correct);
        needsRemedial = Boolean(res.data.needs_remedial);
        returnedTopic = res.data.struggle_topic || "Current Topic";
        console.log("BKT Interaction:", res.data);
      } catch (e) {
        console.error("Failed to log interaction", e);
      }
    }

    if (!isCorrect) {
      if (needsRemedial) {
        setStruggleTopic(returnedTopic);
        setShowAIRemedial(true);
        setSelectedOption(null);
        return;
      } else {
        Alert.alert("Incorrect", "That's not quite right. Try again!");
        setSelectedOption(null);
        return;
      }
    }

    // Correct Answer Logic
    if (currentIdx < questions.length - 1) {
      setCurrentIdx(prev => prev + 1);
      setSelectedOption(null);
    } else {
      // Quiz complete! Transition to Victory Screen
      router.replace('/quest/victory');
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

  return (
    <SafeAreaView className="flex-1 bg-surface-bright">
      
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
      <View className="flex-1 px-5 pt-8">
        
        <View className="bg-surface-container-low p-6 rounded-3xl border border-surface-container-highest mb-8 shadow-sm">
          <Text className="text-xl font-bold text-on-surface leading-8 text-center">
            {currentQuestion?.text || "Question Text"}
          </Text>
        </View>

        <Text className="font-bold text-on-surface-variant text-sm mb-4 uppercase tracking-widest">Select your answer:</Text>
        
        {/* Options */}
        {mockOptions.map((option) => {
          const isSelected = selectedOption === option.id;
          return (
            <TouchableOpacity 
              key={option.id}
              activeOpacity={0.7}
              onPress={() => setSelectedOption(option.id)}
              className={`w-full flex-row items-center p-4 rounded-2xl mb-3 border-2 transition-colors
                ${isSelected ? 'bg-primary-container border-primary' : 'bg-white border-surface-container-highest'}
              `}
              style={isSelected ? styles.selectedShadow : styles.card}
            >
              <View className={`w-8 h-8 rounded-full items-center justify-center mr-3
                ${isSelected ? 'bg-primary' : 'bg-surface-container-highest'}
              `}>
                <Text className={`font-bold ${isSelected ? 'text-white' : 'text-on-surface-variant'}`}>{option.id}</Text>
              </View>
              <Text className={`text-lg font-bold ${isSelected ? 'text-on-primary-container' : 'text-on-surface'}`}>
                {option.text}
              </Text>
            </TouchableOpacity>
          );
        })}
      </View>

      {/* Action Footer */}
      <View className="p-5 bg-white border-t border-surface-container-highest">
        <TouchableOpacity 
          className={`py-4 rounded-full flex-row justify-center items-center shadow-sm transition-colors
            ${selectedOption ? 'bg-primary' : 'bg-surface-container-highest opacity-50'}
          `}
          onPress={handleNext}
          disabled={!selectedOption}
        >
          <Text className={`font-bold text-lg mr-2 uppercase tracking-widest ${selectedOption ? 'text-white' : 'text-on-surface-variant'}`}>
            {currentIdx === questions.length - 1 ? 'Finish Quest' : 'Check Answer'}
          </Text>
          {selectedOption && <MaterialIcons name="arrow-forward" size={24} color="#ffffff" />}
        </TouchableOpacity>
      </View>

      {/* Error Analysis Modal (Replaces old AI Intervention popup) */}
      <ErrorAnalysisModal
        visible={showErrorAnalysis}
        problemText={currentQuestion?.text || ""}
        onClose={() => setShowErrorAnalysis(false)}
        onProceed={() => {
          setShowErrorAnalysis(false);
          router.push({
            pathname: '/quest/remedial-sandbox',
            params: { problemText: currentQuestion?.text }
          });
        }}
      />

      {/* AI Remedial Modal */}
      <AIRemedialModal
        visible={showAIRemedial}
        onClose={() => setShowAIRemedial(false)}
        struggleTopic={struggleTopic}
      />

      {/* Digital Scratchpad Overlay */}
      <ScratchpadModal 
        visible={showScratchpad} 
        onClose={() => setShowScratchpad(false)} 
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  card: {
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 4,
    elevation: 2,
  },
  selectedShadow: {
    shadowColor: '#0061a5',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.2,
    shadowRadius: 8,
    elevation: 4,
  }
});
