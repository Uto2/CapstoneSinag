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
        struggle: "Student needs a step-by-step breakdown of this specific problem."
      });
      setLessonContent(response.data.lesson);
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
      <View className="flex-1 bg-surface-bright justify-center items-center px-10">
        <View className="w-24 h-24 bg-primary-container rounded-full items-center justify-center mb-6">
          <MaterialIcons name="auto-awesome" size={48} color="#0061a5" />
        </View>
        <Text className="text-2xl font-black text-on-surface mb-2 text-center">SINAG AI is thinking...</Text>
        <Text className="text-on-surface-variant text-center mb-8">
          Generating a personalized step-by-step breakdown just for you.
        </Text>
        <ActivityIndicator size="large" color="#0061a5" />
      </View>
    );
  }

  return (
    <SafeAreaView className="flex-1 bg-surface-bright">
      {/* Header */}
      <View className="flex-row items-center justify-between px-5 pt-4 pb-4 bg-white border-b border-surface-container-highest shadow-sm z-10">
        <TouchableOpacity onPress={() => router.back()} className="p-2 rounded-full bg-surface-container-high">
          <MaterialIcons name="arrow-back" size={24} color="#0061a5" />
        </TouchableOpacity>
        <View className="flex-row items-center flex-1 justify-center mr-10">
          <MaterialIcons name="auto-awesome" size={20} color="#0061a5" className="mr-2" />
          <Text className="text-lg font-bold text-primary ml-2">Remedial Sandbox</Text>
        </View>
      </View>

      <ScrollView className="flex-1 px-5 pt-6" contentContainerStyle={{ paddingBottom: 100 }}>
        
        <View className="bg-primary-container p-5 rounded-2xl mb-8 border border-primary/20 flex-row items-center">
          <MaterialIcons name="lightbulb" size={32} color="#0061a5" className="mr-4" />
          <View className="flex-1 ml-4">
            <Text className="text-on-primary-container font-bold mb-1">Let's try a different approach.</Text>
            <Text className="text-on-primary-container opacity-80 text-sm">
              I've broken down the concept into simpler steps below.
            </Text>
          </View>
        </View>

        {/* Dynamic AI Content rendering block */}
        <View className="bg-white p-6 rounded-3xl border border-surface-container-highest shadow-sm mb-6">
          <Text className="text-base text-on-surface leading-7">
            {lessonContent}
          </Text>
        </View>

        {/* Interactive Step-Through */}
        <View className="flex-row items-start mb-6 opacity-50">
          <View className="w-8 h-8 rounded-full bg-secondary-container items-center justify-center mr-4 mt-1">
            <MaterialIcons name="check" size={16} color="#000" />
          </View>
          <View className="flex-1 bg-surface rounded-xl p-4 border border-surface-variant">
            <Text className="text-on-surface mb-2">Identify the numerical coefficients:</Text>
            <Text className="text-center font-bold text-lg">4 and 8</Text>
          </View>
        </View>

        <View className="flex-row items-start mb-6">
          <View className="w-8 h-8 rounded-full bg-primary items-center justify-center mr-4 mt-1 shadow-lg shadow-primary">
            <Text className="text-white font-bold">2</Text>
          </View>
          <View className="flex-1 bg-white rounded-xl p-5 border-2 border-primary-container shadow-sm">
            <Text className="text-on-surface font-bold mb-4">What is the Greatest Common Factor of 4 and 8?</Text>
            <View className="flex-row items-center justify-center">
              <Text className="text-lg font-bold text-on-surface-variant mr-3">GCF = </Text>
              <View className="bg-surface-container w-20 h-12 rounded-lg items-center justify-center border border-surface-variant">
                <Text className="text-primary font-bold text-xl">?</Text>
              </View>
            </View>
          </View>
        </View>

      </ScrollView>

      {/* Action Footer */}
      <View className="absolute bottom-0 w-full p-5 bg-surface-bright border-t border-surface-container-highest shadow-[0_-10px_20px_rgba(0,0,0,0.05)]">
        <TouchableOpacity 
          className="bg-primary py-4 rounded-full flex-row justify-center items-center shadow-lg"
          onPress={() => router.back()}
        >
          <Text className="text-white font-bold text-lg mr-2 uppercase tracking-widest">Return to Quiz</Text>
          <MaterialIcons name="refresh" size={24} color="#ffffff" />
        </TouchableOpacity>
      </View>
    </SafeAreaView>
  );
}
