import React from 'react';
import { View, Text, TouchableOpacity, ScrollView, StyleSheet, Dimensions } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { MaterialIcons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';

const { height } = Dimensions.get('window');

export default function SkillTreeScreen() {
  const router = useRouter();

  return (
    <SafeAreaView className="flex-1 bg-surface-bright relative">
      
      {/* Background decorations */}
      <View pointerEvents="none" className="absolute top-[-10%] left-[-10%] w-64 h-64 bg-primary-container rounded-full opacity-20 blur-3xl z-0" />
      <View pointerEvents="none" className="absolute bottom-[-10%] right-[-10%] w-72 h-72 bg-secondary rounded-full opacity-10 blur-3xl z-0" />

      {/* Header */}
      <View className="flex-row items-center justify-between px-5 pt-4 pb-4 bg-transparent z-20">
        <TouchableOpacity onPress={() => router.back()} className="p-2 rounded-full bg-surface-container-high border border-surface-variant">
          <MaterialIcons name="arrow-back" size={24} color="#0061a5" />
        </TouchableOpacity>
        <Text className="text-xl font-black text-on-surface flex-1 text-center mr-10 uppercase tracking-widest">Skill Tree</Text>
      </View>

      <ScrollView className="flex-1 z-10" contentContainerStyle={{ paddingBottom: 150, minHeight: 800 }}>
        
        {/* Nodes Container */}
        <View className="flex-1 relative items-center justify-start mt-8">
          
          {/* Path Lines (Connecting the nodes vertically) */}
          <View className="absolute top-[80px] w-1 h-[140px] bg-surface-variant" />
          <View className="absolute top-[280px] w-1 h-[140px] bg-surface-variant" />
          <View className="absolute top-[480px] w-1 h-[140px] bg-primary" />
          
          {/* Node 4 (Future - Locked) */}
          <View className="absolute top-[20px] items-center opacity-60">
            <TouchableOpacity className="w-16 h-16 rounded-full bg-surface-container-high border-4 border-surface shadow-sm items-center justify-center">
              <MaterialIcons name="lock" size={28} color="#707884" />
            </TouchableOpacity>
            <View className="mt-2 bg-white/80 px-3 py-1 rounded-md border border-surface-variant">
              <Text className="font-bold text-on-surface-variant text-xs">Quadratics</Text>
            </View>
          </View>

          {/* Node 3 (Future - Locked) */}
          <View className="absolute top-[220px] left-[15%] items-center opacity-60">
            <TouchableOpacity className="w-16 h-16 rounded-full bg-surface-container-high border-4 border-surface shadow-sm items-center justify-center">
              <MaterialIcons name="lock" size={28} color="#707884" />
            </TouchableOpacity>
            <View className="mt-2 bg-white/80 px-3 py-1 rounded-md border border-surface-variant">
              <Text className="font-bold text-on-surface-variant text-xs">Polynomials</Text>
            </View>
          </View>

          {/* Node 2 (ACTIVE NODE) */}
          <View className="absolute top-[420px] items-center z-20">
            {/* Tooltip */}
            <View className="absolute -top-16 bg-white border border-primary/20 shadow-xl shadow-primary/20 rounded-xl px-4 py-2 items-center">
              <Text className="text-primary font-black text-xs uppercase tracking-widest">80% Mastery</Text>
              <Text className="text-on-surface-variant font-bold text-sm mt-1">Systems of Equations</Text>
              <View className="absolute -bottom-2 w-4 h-4 bg-white border-b border-r border-primary/20" style={{ transform: [{ rotate: '45deg' }] }} />
            </View>
            
            <TouchableOpacity 
              className="w-20 h-20 rounded-full bg-white border-4 border-primary-container items-center justify-center shadow-xl shadow-primary"
              onPress={() => router.push('/quest/lesson')}
            >
              <MaterialIcons name="explore" size={36} color="#0061a5" />
            </TouchableOpacity>
            
            <View className="mt-4 w-24 h-2 bg-surface-container-high rounded-full overflow-hidden shadow-inner">
              <View className="h-full bg-primary w-[80%] rounded-full" />
            </View>
          </View>

          {/* Node 1 (Completed) */}
          <View className="absolute top-[620px] right-[15%] items-center">
            <TouchableOpacity className="w-16 h-16 rounded-full bg-white border-4 border-primary items-center justify-center shadow-md">
              <MaterialIcons name="check-circle" size={28} color="#0061a5" />
            </TouchableOpacity>
            <View className="mt-2 bg-white/80 px-3 py-1 rounded-md border border-surface-variant">
              <Text className="font-bold text-on-surface text-xs">Linear Eq.</Text>
            </View>
          </View>

          {/* Node 0 (Completed) */}
          <View className="absolute top-[800px] items-center pb-20">
            <TouchableOpacity className="w-16 h-16 rounded-full bg-white border-4 border-primary items-center justify-center shadow-md">
              <MaterialIcons name="check-circle" size={28} color="#0061a5" />
            </TouchableOpacity>
            <View className="mt-2 bg-white/80 px-3 py-1 rounded-md border border-surface-variant">
              <Text className="font-bold text-on-surface text-xs">Variables</Text>
            </View>
          </View>

        </View>
      </ScrollView>
    </SafeAreaView>
  );
}
