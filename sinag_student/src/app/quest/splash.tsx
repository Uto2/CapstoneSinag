import React from 'react';
import { View, Text, TouchableOpacity, ScrollView, Image } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { MaterialIcons, FontAwesome5 } from '@expo/vector-icons';
import { useRouter } from 'expo-router';

export default function QuizSplashScreen() {
  const router = useRouter();

  return (
    <SafeAreaView className="flex-1 bg-[#130F24]">
      
      {/* Header */}
      <View className="flex-row items-center justify-between px-5 pt-4 pb-4">
        <TouchableOpacity onPress={() => router.back()} className="p-2 -ml-2">
          <MaterialIcons name="close" size={28} color="#D0C4DF" />
        </TouchableOpacity>
        <Text className="text-xl font-black text-[#C5A5F3] tracking-tighter">SINAG</Text>
        <View className="w-10" />
      </View>

      <ScrollView className="flex-1 px-5 pt-10" contentContainerStyle={{ paddingBottom: 120 }} showsVerticalScrollIndicator={false}>
        
        {/* Title Section */}
        <View className="items-center mb-8">
          <Image source={require('../../../assets/images/skill-tree/1darkISLAND.png')} style={{ width: 180, height: 180, marginBottom: 16 }} resizeMode="contain" accessibilityLabel="Dark World island" />
          <Text className="text-[#E9CD83] text-xs font-bold tracking-widest mb-3">DARK WORLD</Text>
          <Text className="text-3xl font-black text-[#F2EAFD] text-center mb-2 tracking-tighter">Term 1 Final Assessment</Text>
          <Text className="text-xl font-bold text-[#C5A5F3]">Grade 8 Algebra</Text>
        </View>

        {/* Info Card */}
        <View className="bg-[#21192F] rounded-2xl p-6 border border-[#3C2D50] shadow-sm mb-8 relative overflow-hidden">
          <Text className="text-xl font-bold text-[#F2EAFD] mb-6 border-b border-[#3C2D50] pb-3">Assessment Details</Text>
          
          <View className="flex-row gap-4 mb-6">
            <View className="flex-1 bg-[#21192F] p-4 rounded-xl border border-[#3C2D50] items-center justify-center shadow-sm">
              <MaterialIcons name="format-list-numbered" size={32} color="#C5A5F3" className="mb-2" />
              <Text className="text-2xl font-black text-[#F2EAFD]">20</Text>
              <Text className="text-sm font-bold text-[#D0C4DF]">Questions</Text>
            </View>
            <View className="flex-1 bg-[#21192F] p-4 rounded-xl border border-[#3C2D50] items-center justify-center shadow-sm">
              <MaterialIcons name="timer" size={32} color="#E9CD83" className="mb-2" />
              <Text className="text-2xl font-black text-[#F2EAFD]">45</Text>
              <Text className="text-sm font-bold text-[#D0C4DF]">Minutes</Text>
            </View>
          </View>

          {/* Warning */}
          <View className="flex-row items-start gap-3 p-4 bg-[#492837]/30 rounded-xl border border-[#B64C6A]/30">
            <MaterialIcons name="warning" size={24} color="#FFA8BE" />
            <View className="flex-1">
              <Text className="font-bold text-base text-[#F2EAFD] mb-1">Strict Environment</Text>
              <Text className="text-sm text-[#D0C4DF] leading-5">No hints allowed. Exiting the app will automatically submit your current progress.</Text>
            </View>
          </View>
        </View>

        {/* Checklist */}
        <View className="px-2 mb-8">
          <Text className="font-bold text-sm text-[#D0C4DF] uppercase tracking-widest mb-4">What to expect</Text>
          
          <View className="space-y-4 gap-4">
            <View className="flex-row items-center gap-3">
              <View className="w-6 h-6 rounded-full bg-[#493062] items-center justify-center">
                <MaterialIcons name="check" size={16} color="#C5A5F3" />
              </View>
              <Text className="text-[#F2EAFD] text-base">Multiple choice and short answer formats.</Text>
            </View>
            <View className="flex-row items-center gap-3">
              <View className="w-6 h-6 rounded-full bg-[#493062] items-center justify-center">
                <MaterialIcons name="check" size={16} color="#C5A5F3" />
              </View>
              <Text className="text-[#F2EAFD] text-base">Scratchpad is available for computations.</Text>
            </View>
          </View>
        </View>

      </ScrollView>

      {/* Bottom Action */}
      <View className="absolute bottom-0 w-full px-5 py-6 bg-[#130F24] border-t border-[#3C2D50]">
        <TouchableOpacity 
          className="w-full bg-[#7844B5] py-4 rounded-full flex-row items-center justify-center shadow-lg shadow-[#7844B5]/30"
          onPress={() => router.replace('/quest/quiz')}
        >
          <Text className="text-white font-bold text-xl tracking-widest mr-2 uppercase">Begin Assessment</Text>
          <MaterialIcons name="arrow-forward" size={24} color="white" />
        </TouchableOpacity>
      </View>

    </SafeAreaView>
  );
}
