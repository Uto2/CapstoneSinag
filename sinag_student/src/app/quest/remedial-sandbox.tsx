import React, { useState, useEffect } from 'react';
import { View, Text, TouchableOpacity, ScrollView, ActivityIndicator } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { MaterialIcons, FontAwesome5 } from '@expo/vector-icons';
import { useRouter, useLocalSearchParams } from 'expo-router';
import api from '../../lib/api';

export default function RemedialSandboxScreen() {
  const router = useRouter();
  const { problemText } = useLocalSearchParams();
  const [isLoading, setIsLoading] = useState(true);
  const [lessonContent, setLessonContent] = useState<string>('');

  useEffect(() => {
    generateRemedialLesson();
  }, []);

  const generateRemedialLesson = async () => {
    try {
      // Attempt to hit the RAG endpoint
      const response = await api.post('/rag/generate-lesson/', {
        topic: problemText || "Factoring Quadratics",
        student_level: "beginner"
      });
      setLessonContent(response.data.lesson_text);
    } catch (error) {
      console.log('Using fallback remedial content');
      // Mocked AI Remedial Content if backend AI is not configured
      setLessonContent(
        "Let's break down where things might have gone wrong.\n\n" +
        "You were trying to factor x² + 5x + 6.\n\n" +
        "1. Identify the 'c' term (the number by itself): 6\n" +
        "2. Identify the 'b' term (the number with x): 5\n\n" +
        "We need two numbers that multiply to 6 and add to 5. The numbers are 2 and 3.\n\n" +
        "So the factored form is (x + 2)(x + 3)."
      );
    } finally {
      // Artificial delay to show off the "AI is thinking" state
      setTimeout(() => {
        setIsLoading(false);
      }, 1500);
    }
  };

  if (isLoading) {
    return (
      <View className="flex-1 bg-[#130F24] justify-center items-center px-10">
        <View className="w-24 h-24 bg-[#493062] rounded-full items-center justify-center mb-6">
          <MaterialIcons name="auto-awesome" size={48} color="#C5A5F3" />
        </View>
        <Text className="text-2xl font-black text-[#F2EAFD] mb-2 text-center">SINAG AI is thinking...</Text>
        <Text className="text-[#D0C4DF] text-center mb-8">
          Generating a personalized step-by-step breakdown just for you.
        </Text>
        <ActivityIndicator size="large" color="#C5A5F3" />
      </View>
    );
  }

  return (
    <SafeAreaView className="flex-1 bg-[#130F24]">
      {/* Header */}
      <View className="flex-row items-center justify-between px-5 pt-4 pb-4 bg-[#21192F] border-b border-[#3C2D50] shadow-sm z-10">
        <TouchableOpacity onPress={() => router.back()} className="p-2 rounded-full bg-[#30213F]">
          <MaterialIcons name="arrow-back" size={24} color="#C5A5F3" />
        </TouchableOpacity>
        <View className="flex-row items-center flex-1 justify-center mr-10">
          <MaterialIcons name="auto-awesome" size={20} color="#C5A5F3" className="mr-2" />
          <Text className="text-lg font-bold text-[#C5A5F3] ml-2">Remedial Sandbox</Text>
        </View>
      </View>

      <ScrollView className="flex-1 px-5 pt-6" contentContainerStyle={{ paddingBottom: 100 }}>
        
        <View className="bg-[#493062] p-5 rounded-2xl mb-8 border border-[#9F71D3]/20 flex-row items-center">
          <MaterialIcons name="lightbulb" size={32} color="#C5A5F3" className="mr-4" />
          <View className="flex-1 ml-4">
            <Text className="text-[#F2EAFD] font-bold mb-1">Let's try a different approach.</Text>
            <Text className="text-[#F2EAFD] opacity-80 text-sm">
              I've broken down the concept into simpler steps below.
            </Text>
          </View>
        </View>

        {/* Dynamic AI Content rendering block */}
        <View className="bg-[#21192F] p-6 rounded-3xl border border-[#3C2D50] shadow-sm mb-6">
          <Text className="text-base text-[#F2EAFD] leading-7">
            {lessonContent}
          </Text>
        </View>

        {/* Interactive Step-Through */}
        <View className="flex-row items-start mb-6 opacity-50">
          <View className="w-8 h-8 rounded-full bg-[#493062] items-center justify-center mr-4 mt-1">
            <MaterialIcons name="check" size={16} color="#000" />
          </View>
          <View className="flex-1 bg-[#130F24] rounded-xl p-4 border border-[#3C2D50]">
            <Text className="text-[#F2EAFD] mb-2">Identify the numerical coefficients:</Text>
            <Text className="text-center font-bold text-lg">4 and 8</Text>
          </View>
        </View>

        <View className="flex-row items-start mb-6">
          <View className="w-8 h-8 rounded-full bg-[#7844B5] items-center justify-center mr-4 mt-1 shadow-lg shadow-[#7844B5]">
            <Text className="text-white font-bold">2</Text>
          </View>
          <View className="flex-1 bg-[#21192F] rounded-xl p-5 border-2 border-primary-container shadow-sm">
            <Text className="text-[#F2EAFD] font-bold mb-4">What is the Greatest Common Factor of 4 and 8?</Text>
            <View className="flex-row items-center justify-center">
              <Text className="text-lg font-bold text-[#D0C4DF] mr-3">GCF = </Text>
              <View className="bg-surface-container w-20 h-12 rounded-lg items-center justify-center border border-[#3C2D50]">
                <Text className="text-[#C5A5F3] font-bold text-xl">?</Text>
              </View>
            </View>
          </View>
        </View>

      </ScrollView>

      {/* Action Footer */}
      <View className="absolute bottom-0 w-full p-5 bg-[#130F24] border-t border-[#3C2D50] shadow-[0_-10px_20px_rgba(0,0,0,0.05)]">
        <TouchableOpacity 
          className="bg-[#7844B5] py-4 rounded-full flex-row justify-center items-center shadow-lg"
          onPress={() => router.back()}
        >
          <Text className="text-white font-bold text-lg mr-2 uppercase tracking-widest">Return to Quiz</Text>
          <MaterialIcons name="refresh" size={24} color="#ffffff" />
        </TouchableOpacity>
      </View>
    </SafeAreaView>
  );
}
