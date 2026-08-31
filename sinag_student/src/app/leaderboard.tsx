import React from 'react';
import { View, Text, TouchableOpacity, ScrollView, Image } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { MaterialIcons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useAuth } from '../context/AuthContext';

export default function LeaderboardScreen() {
  const router = useRouter();
  const { user } = useAuth();

  return (
    <SafeAreaView className="flex-1 bg-surface-bright" edges={['top']}>
      
      {/* Top Header */}
      <View className="flex-row items-center justify-between px-5 pt-4 pb-4 bg-surface z-20">
        <TouchableOpacity onPress={() => router.back()} className="p-2 -ml-2">
          <MaterialIcons name="arrow-back-ios" size={24} color="#707884" />
        </TouchableOpacity>
        <Text className="text-xl font-black text-on-surface flex-1 text-center mr-6 uppercase tracking-widest">Global Rank</Text>
      </View>

      <ScrollView className="flex-1 px-5" contentContainerStyle={{ paddingBottom: 100 }} showsVerticalScrollIndicator={false}>
        
        {/* Podium Section */}
        <View className="flex-row items-end justify-center h-64 mt-10 mb-8 border-b-8 border-surface-container/50">
          
          {/* 2nd Place */}
          <View className="items-center w-[30%]">
            <View className="absolute -top-8 bg-surface-container rounded-full px-2 py-0.5">
              <Text className="text-lg">🥈</Text>
            </View>
            <View className="w-16 h-16 rounded-full border-4 border-slate-300 bg-surface items-center justify-center overflow-hidden z-10 shadow-lg shadow-slate-400/50">
              <MaterialIcons name="person" size={40} color="#94a3b8" />
            </View>
            <View className="w-full h-24 bg-slate-100 rounded-t-xl mt-3 items-center pt-3 border-t-2 border-x-2 border-slate-200">
              <Text className="font-bold text-on-surface truncate px-1">SarahL</Text>
              <Text className="font-bold text-xs text-secondary mt-1">11.2k</Text>
            </View>
          </View>

          {/* 1st Place */}
          <View className="items-center w-[35%] relative z-20 mb-4">
            <View className="absolute -top-10 bg-surface-container rounded-full px-2 py-0.5 shadow-xl animate-bounce">
              <Text className="text-3xl">👑</Text>
            </View>
            <View className="w-20 h-20 rounded-full border-4 border-yellow-400 bg-surface items-center justify-center overflow-hidden z-20 shadow-lg shadow-yellow-500/50">
              <MaterialIcons name="person" size={56} color="#eab308" />
            </View>
            <View className="w-full h-32 bg-primary-container/20 rounded-t-xl mt-3 items-center pt-4 border-t-2 border-x-2 border-primary/20 shadow-xl">
              <Text className="font-bold text-on-surface text-lg truncate px-1">MasterAris</Text>
              <Text className="font-bold text-sm text-primary mt-1">12.4k XP</Text>
            </View>
          </View>

          {/* 3rd Place */}
          <View className="items-center w-[30%]">
            <View className="absolute -top-6 bg-surface-container rounded-full px-2 py-0.5">
              <Text className="text-base">🥉</Text>
            </View>
            <View className="w-14 h-14 rounded-full border-4 border-amber-600 bg-surface items-center justify-center overflow-hidden z-10 shadow-lg shadow-amber-700/50">
              <MaterialIcons name="person" size={32} color="#d97706" />
            </View>
            <View className="w-full h-20 bg-amber-50 rounded-t-xl mt-2 items-center pt-2 border-t-2 border-x-2 border-amber-100">
              <Text className="font-bold text-on-surface truncate px-1">Alex99</Text>
              <Text className="font-bold text-xs text-secondary mt-1">10.8k</Text>
            </View>
          </View>

        </View>

        {/* List Section */}
        <View className="space-y-3 mb-6 gap-3">
          
          {/* Rank 4 */}
          <View className="flex-row items-center bg-surface-container-lowest p-3 rounded-2xl border border-surface-variant/50">
            <Text className="font-bold text-xl text-outline-variant w-8 text-center">4</Text>
            <View className="w-10 h-10 rounded-full bg-surface-container items-center justify-center mx-3">
              <MaterialIcons name="person" size={24} color="#707884" />
            </View>
            <Text className="font-bold text-on-surface flex-1">ElenaV</Text>
            <View className="bg-surface-container px-3 py-1 rounded-full">
              <Text className="font-bold text-secondary text-sm">9.4k</Text>
            </View>
          </View>

          {/* Rank 5 */}
          <View className="flex-row items-center bg-surface-container-lowest p-3 rounded-2xl border border-surface-variant/50">
            <Text className="font-bold text-xl text-outline-variant w-8 text-center">5</Text>
            <View className="w-10 h-10 rounded-full bg-surface-container items-center justify-center mx-3">
              <MaterialIcons name="person" size={24} color="#707884" />
            </View>
            <Text className="font-bold text-on-surface flex-1">MarkD</Text>
            <View className="bg-surface-container px-3 py-1 rounded-full">
              <Text className="font-bold text-secondary text-sm">8.9k</Text>
            </View>
          </View>

          {/* User's Rank Highlighted */}
          <View className="flex-row items-center bg-primary-container/20 p-3 rounded-2xl border-2 border-primary/40 mt-2 shadow-sm">
            <Text className="font-black text-xl text-primary w-8 text-center">42</Text>
            <View className="w-10 h-10 rounded-full bg-primary items-center justify-center mx-3 border border-primary-container">
              <MaterialIcons name="person" size={24} color="white" />
            </View>
            <Text className="font-black text-primary flex-1">{user?.first_name || 'You'}</Text>
            <View className="bg-primary px-3 py-1 rounded-full">
              <Text className="font-bold text-white text-sm">3.4k</Text>
            </View>
          </View>

        </View>

      </ScrollView>
    </SafeAreaView>
  );
}
