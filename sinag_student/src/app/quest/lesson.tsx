import React from 'react';
import { View, Text, ScrollView, TouchableOpacity, StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { MaterialIcons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';

export default function LessonScreen() {
  const router = useRouter();

  return (
    <SafeAreaView className="flex-1 bg-surface-bright">
      {/* Header */}
      <View className="flex-row items-center justify-between px-5 pt-4 pb-4 bg-white border-b border-surface-container-highest shadow-sm z-10">
        <TouchableOpacity onPress={() => router.back()} className="p-2 rounded-full bg-surface-container-high">
          <MaterialIcons name="close" size={24} color="#0061a5" />
        </TouchableOpacity>
        <Text className="text-lg font-bold text-on-surface flex-1 text-center mr-10">Algebra Basics</Text>
      </View>

      <ScrollView className="flex-1 px-5 pt-6" contentContainerStyle={{ paddingBottom: 100 }}>
        
        <Text className="text-3xl font-black text-on-surface mb-4 tracking-tight">Factoring Quadratics</Text>
        
        <View className="bg-primary-fixed p-5 rounded-2xl mb-8 border border-primary/20">
          <Text className="text-on-surface-variant font-bold mb-2">THE GOAL</Text>
          <Text className="text-on-surface text-base">
            Break down a complex quadratic equation into two simple binomials that multiply together to make the original equation.
          </Text>
        </View>

        <Text className="text-xl font-bold text-on-surface mb-6">The Process</Text>

        {/* Step 1 */}
        <View className="flex-row mb-6">
          <View className="w-8 h-8 rounded-full bg-primary items-center justify-center mr-4 mt-1">
            <Text className="text-white font-bold">1</Text>
          </View>
          <View className="flex-1">
            <Text className="text-lg font-bold text-on-surface mb-1">Identify the terms</Text>
            <Text className="text-on-surface-variant text-base">
              In the equation <Text className="font-bold">x² + 5x + 6</Text>, you have three terms. Find two numbers that multiply to make 6 (the last term) and add up to make 5 (the middle term).
            </Text>
          </View>
        </View>

        {/* Step 2 */}
        <View className="flex-row mb-6">
          <View className="w-8 h-8 rounded-full bg-primary items-center justify-center mr-4 mt-1">
            <Text className="text-white font-bold">2</Text>
          </View>
          <View className="flex-1">
            <Text className="text-lg font-bold text-on-surface mb-1">Test the factors</Text>
            <View className="bg-surface-container-high p-4 rounded-xl mt-2">
              <Text className="text-on-surface-variant text-sm mb-1">• 1 × 6 = 6, but 1 + 6 = 7 (Incorrect)</Text>
              <Text className="text-on-surface-variant text-sm">• <Text className="font-bold text-primary">2 × 3 = 6</Text>, and <Text className="font-bold text-primary">2 + 3 = 5</Text> (Correct!)</Text>
            </View>
          </View>
        </View>

        {/* Step 3 */}
        <View className="flex-row mb-10">
          <View className="w-8 h-8 rounded-full bg-primary items-center justify-center mr-4 mt-1">
            <Text className="text-white font-bold">3</Text>
          </View>
          <View className="flex-1">
            <Text className="text-lg font-bold text-on-surface mb-1">Write the factored form</Text>
            <Text className="text-on-surface-variant text-base mb-3">The numbers are 2 and 3.</Text>
            <View className="bg-surface-container-highest p-4 rounded-xl items-center border border-surface-variant">
              <Text className="text-2xl font-mono font-bold text-on-surface">(x + 2)(x + 3)</Text>
            </View>
          </View>
        </View>

      </ScrollView>

      {/* Action Footer */}
      <View className="absolute bottom-0 w-full p-5 bg-surface-bright border-t border-surface-container-highest shadow-[0_-10px_20px_rgba(0,0,0,0.05)]">
        <TouchableOpacity 
          className="w-full bg-primary py-4 rounded-full shadow-lg items-center justify-center border-t border-primary/20"
          onPress={() => router.push('/quest/splash')}
        >
          <Text className="text-white font-bold text-lg tracking-widest uppercase">Start Quest</Text>
        </TouchableOpacity>
      </View>
    </SafeAreaView>
  );
}
