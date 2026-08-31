import React from 'react';
import { View, Text, TouchableOpacity, ScrollView } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { MaterialIcons, FontAwesome5 } from '@expo/vector-icons';
import { useRouter } from 'expo-router';

export default function QuizSplashScreen() {
  const router = useRouter();

  return (
    <SafeAreaView className="flex-1 bg-surface-bright">
      
      {/* Header */}
      <View className="flex-row items-center justify-between px-5 pt-4 pb-4">
        <TouchableOpacity onPress={() => router.back()} className="p-2 -ml-2">
          <MaterialIcons name="close" size={28} color="#707884" />
        </TouchableOpacity>
        <Text className="text-xl font-black text-primary tracking-tighter">SINAG</Text>
        <View className="w-10" />
      </View>

      <ScrollView className="flex-1 px-5 pt-10" contentContainerStyle={{ paddingBottom: 120 }} showsVerticalScrollIndicator={false}>
        
        {/* Title Section */}
        <View className="items-center mb-8">
          <View className="w-20 h-20 rounded-full bg-primary-container items-center justify-center mb-4 shadow-sm border border-primary/20">
            <MaterialIcons name="quiz" size={40} color="#0061a5" />
          </View>
          <Text className="text-3xl font-black text-on-surface text-center mb-2 tracking-tighter">Term 1 Final Assessment</Text>
          <Text className="text-xl font-bold text-primary">Grade 8 Algebra</Text>
        </View>

        {/* Info Card */}
        <View className="bg-white rounded-2xl p-6 border border-surface-variant shadow-sm mb-8 relative overflow-hidden">
          <Text className="text-xl font-bold text-on-surface mb-6 border-b border-surface-variant pb-3">Assessment Details</Text>
          
          <View className="flex-row gap-4 mb-6">
            <View className="flex-1 bg-surface-container-lowest p-4 rounded-xl border border-surface-variant items-center justify-center shadow-sm">
              <MaterialIcons name="format-list-numbered" size={32} color="#0061a5" className="mb-2" />
              <Text className="text-2xl font-black text-on-surface">20</Text>
              <Text className="text-sm font-bold text-on-surface-variant">Questions</Text>
            </View>
            <View className="flex-1 bg-surface-container-lowest p-4 rounded-xl border border-surface-variant items-center justify-center shadow-sm">
              <MaterialIcons name="timer" size={32} color="#f96800" className="mb-2" />
              <Text className="text-2xl font-black text-on-surface">45</Text>
              <Text className="text-sm font-bold text-on-surface-variant">Minutes</Text>
            </View>
          </View>

          {/* Warning */}
          <View className="flex-row items-start gap-3 p-4 bg-error-container/30 rounded-xl border border-error/30">
            <MaterialIcons name="warning" size={24} color="#ba1a1a" />
            <View className="flex-1">
              <Text className="font-bold text-base text-on-surface mb-1">Strict Environment</Text>
              <Text className="text-sm text-on-surface-variant leading-5">No hints allowed. Exiting the app will automatically submit your current progress.</Text>
            </View>
          </View>
        </View>

        {/* Checklist */}
        <View className="px-2 mb-8">
          <Text className="font-bold text-sm text-on-surface-variant uppercase tracking-widest mb-4">What to expect</Text>
          
          <View className="space-y-4 gap-4">
            <View className="flex-row items-center gap-3">
              <View className="w-6 h-6 rounded-full bg-primary-container items-center justify-center">
                <MaterialIcons name="check" size={16} color="#0061a5" />
              </View>
              <Text className="text-on-surface text-base">Multiple choice and short answer formats.</Text>
            </View>
            <View className="flex-row items-center gap-3">
              <View className="w-6 h-6 rounded-full bg-primary-container items-center justify-center">
                <MaterialIcons name="check" size={16} color="#0061a5" />
              </View>
              <Text className="text-on-surface text-base">Scratchpad is available for computations.</Text>
            </View>
          </View>
        </View>

      </ScrollView>

      {/* Bottom Action */}
      <View className="absolute bottom-0 w-full px-5 py-6 bg-surface-bright border-t border-surface-container-highest">
        <TouchableOpacity 
          className="w-full bg-primary py-4 rounded-full flex-row items-center justify-center shadow-lg shadow-primary/30"
          onPress={() => router.replace('/quest/quiz')}
        >
          <Text className="text-white font-bold text-xl tracking-widest mr-2 uppercase">Begin Assessment</Text>
          <MaterialIcons name="arrow-forward" size={24} color="white" />
        </TouchableOpacity>
      </View>

    </SafeAreaView>
  );
}
