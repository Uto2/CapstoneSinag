import React from 'react';
import { View, Text, TouchableOpacity, ScrollView, StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { MaterialIcons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';

const mistakes = [
  {
    id: 1,
    date: 'Oct 24',
    context: 'Quiz: Quadratics',
    title: 'Solve for x',
    difficulty: 'Medium',
    problem: 'x² - 5x + 6 = 0',
    userAnswer: 'x = 2, x = -3'
  },
  {
    id: 2,
    date: 'Oct 22',
    context: 'Boss Battle',
    title: 'Factor Completely',
    difficulty: 'Hard',
    problem: '2x² + 8x + 8',
    userAnswer: '(2x + 2)(x + 4)'
  }
];

export default function MistakeVaultScreen() {
  const router = useRouter();

  return (
    <SafeAreaView className="flex-1 bg-surface-bright" edges={['top']}>
      
      {/* Header */}
      <View className="flex-row items-center justify-between px-5 pt-4 pb-4">
        <TouchableOpacity onPress={() => router.back()} className="p-2 -ml-2">
          <MaterialIcons name="arrow-back-ios" size={24} color="#707884" />
        </TouchableOpacity>
        <View className="flex-row items-center gap-2 bg-surface-container-high px-3 py-1.5 rounded-full shadow-sm">
          <Text className="font-bold text-sm text-on-surface">15 Unresolved</Text>
          <MaterialIcons name="warning" size={16} color="#ba1a1a" />
        </View>
      </View>

      <ScrollView className="flex-1 px-5" contentContainerStyle={{ paddingBottom: 100 }} showsVerticalScrollIndicator={false}>
        
        {/* Title Area */}
        <View className="mb-8 mt-2">
          <View className="flex-row items-center gap-2 mb-2">
            <MaterialIcons name="history-edu" size={36} color="#ba1a1a" />
            <Text className="text-3xl font-black text-on-surface tracking-tighter">Mistake Vault</Text>
          </View>
          <Text className="text-base text-on-surface-variant max-w-sm">
            Review your past challenges to forge a stronger path forward. Mastery comes from understanding missteps.
          </Text>
        </View>

        {/* Filters */}
        <ScrollView horizontal showsHorizontalScrollIndicator={false} className="mb-6">
          <TouchableOpacity className="bg-primary px-5 py-2 rounded-full mr-2">
            <Text className="font-bold text-white">All Mistakes</Text>
          </TouchableOpacity>
          <TouchableOpacity className="bg-surface-container px-5 py-2 rounded-full mr-2">
            <Text className="font-bold text-on-surface-variant">Algebra</Text>
          </TouchableOpacity>
          <TouchableOpacity className="bg-surface-container px-5 py-2 rounded-full mr-2">
            <Text className="font-bold text-on-surface-variant">Geometry</Text>
          </TouchableOpacity>
        </ScrollView>

        {/* Vault Grid */}
        <View className="space-y-4 gap-4">
          
          {mistakes.map((mistake) => (
            <View key={mistake.id} className="bg-white rounded-3xl p-5 border border-surface-variant shadow-sm relative overflow-hidden">
              {/* Left Accent */}
              <View className="absolute top-0 left-0 bottom-0 w-1.5 bg-error opacity-80" />
              
              {/* Card Header */}
              <View className="flex-row justify-between items-start mb-4 ml-1">
                <View>
                  <View className="flex-row items-center gap-1 mb-1">
                    <MaterialIcons name="calendar-today" size={14} color="#ba1a1a" />
                    <Text className="text-error text-xs font-bold">{mistake.date} - {mistake.context}</Text>
                  </View>
                  <Text className="text-lg font-bold text-on-surface">{mistake.title}</Text>
                </View>
                <View className="bg-surface-variant px-2 py-1 rounded">
                  <Text className="text-[10px] font-bold text-on-surface-variant uppercase tracking-widest">{mistake.difficulty}</Text>
                </View>
              </View>

              {/* Problem Slate */}
              <View className="bg-surface-container-highest rounded-xl p-6 mb-4 items-center shadow-inner ml-1">
                <Text className="text-xl font-bold font-serif italic text-on-surface tracking-widest">
                  {mistake.problem}
                </Text>
              </View>

              {/* Action Area */}
              <View className="ml-1">
                <View className="flex-row items-center gap-3 bg-error-container/30 px-4 py-2.5 rounded-lg border border-error/20 mb-4">
                  <MaterialIcons name="close" size={20} color="#ba1a1a" />
                  <View>
                    <Text className="text-[10px] font-bold text-on-surface-variant uppercase">Your Answer</Text>
                    <Text className="text-sm font-bold text-error font-serif italic">{mistake.userAnswer}</Text>
                  </View>
                </View>

                <TouchableOpacity 
                  className="bg-primary flex-row items-center justify-center py-3.5 rounded-full shadow-lg shadow-primary/30"
                  onPress={() => router.push({
                    pathname: '/quest/remedial-sandbox',
                    params: { problem: mistake.problem }
                  })}
                >
                  <Text className="text-white font-bold text-base mr-2">View Correct Path</Text>
                  <MaterialIcons name="arrow-forward" size={18} color="white" />
                </TouchableOpacity>
              </View>

            </View>
          ))}

        </View>

      </ScrollView>
    </SafeAreaView>
  );
}
